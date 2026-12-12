import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { PATH_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { ActivityLogKind } from '@prisma/client';
import { Observable, catchError, from, switchMap, tap, throwError } from 'rxjs';
import type { Request, Response } from 'express';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { ACTIVITY_EVENTS, ActivityEvent, routeKey, unknownEvent } from './activity-events';
import { ActivityActor, ActivityLogService } from './activity-log.service';
import { ActivityTargetResolver, ResolvedTarget } from './activity-targets';
import { activityTextFor, fillActivityText, pickBody } from './activity-text';
import { requestClient } from './request-client';
import { SKIP_ACTIVITY_LOG_KEY } from './skip-activity-log.decorator';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

type Outcome = {
  success: boolean;
  statusCode: number;
  errorMessage?: string;
  /** Extra reason from the error, e.g. "falsches Passwort". */
  note?: string;
  responseBody?: unknown;
};

type Who = { actor?: ActivityActor; sessionId?: string | null };

/**
 * Writes one activity log entry per request listed in ACTIVITY_EVENTS:
 * every write request, plus opening sensitive guest data (GET routes in the catalogue).
 */
@Injectable()
export class ActivityLogInterceptor implements NestInterceptor {
  private readonly log = new Logger(ActivityLogInterceptor.name);
  private readonly warnedUnknown = new Set<string>();

  constructor(
    private readonly activityLog: ActivityLogService,
    private readonly targets: ActivityTargetResolver,
    private readonly reflector: Reflector,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();

    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_ACTIVITY_LOG_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skip) return next.handle();

    const http = context.switchToHttp();
    const req = http.getRequest<Request & { user?: AuthenticatedUser }>();
    const res = http.getResponse<Response>();
    const method = req.method.toUpperCase();

    const key = routeKey(
      method,
      Reflect.getMetadata(PATH_METADATA, context.getClass()) as string | string[] | undefined,
      Reflect.getMetadata(PATH_METADATA, context.getHandler()) as string | string[] | undefined,
    );
    if (key.startsWith(`${method} /activity-log`)) return next.handle();

    let event = ACTIVITY_EVENTS[key];
    if (!event) {
      if (!MUTATING_METHODS.has(method)) return next.handle();
      this.warnUnknown(key);
      event = unknownEvent(key);
    }
    if (event.importance === 'SKIP') return next.handle();

    return event.kind === ActivityLogKind.VIEW
      ? this.handleView(event, req, res, next)
      : this.handleChange(event, req, res, next);
  }

  /** Opening sensitive data: logged only when it worked, once per 30 minutes per person and object. */
  private handleView(
    event: ActivityEvent,
    req: Request & { user?: AuthenticatedUser },
    res: Response,
    next: CallHandler,
  ): Observable<unknown> {
    const started = Date.now();
    return next.handle().pipe(
      tap(() => {
        if (res.statusCode >= 400) return;
        const firstSpec = Object.values(event.targets ?? {})[0];
        const rawId = firstSpec?.from === 'param' ? this.params(req)[firstSpec.key] : undefined;
        void (async () => {
          if (!(await this.activityLog.shouldRecordView(req.user?.id, event.action, rawId))) return;
          const targets = await this.targets.resolveAll(event, { params: this.params(req), body: req.body });
          await this.write(event, req, { success: true, statusCode: res.statusCode }, targets, this.who(req), started);
        })().catch(() => undefined);
      }),
    );
  }

  private handleChange(
    event: ActivityEvent,
    req: Request & { user?: AuthenticatedUser },
    res: Response,
    next: CallHandler,
  ): Observable<unknown> {
    const started = Date.now();
    const body: unknown = req.body;

    // Names are looked up while the request runs; for deletes (and logout, which deletes
    // the token that tells us who it is) they must be read before the request changes them.
    const before = Promise.all([
      this.targets.resolveAll(event, { params: this.params(req), body }),
      event.action === 'auth.logout'
        ? this.targets.actorForRefreshToken((body as { refreshToken?: unknown } | undefined)?.refreshToken)
        : Promise.resolve(undefined),
    ]);

    const record = (outcome: Outcome) => {
      void before
        .then(async ([targets, logout]) => {
          const who: Who = req.user
            ? this.who(req)
            : logout
              ? { actor: logout.actor, sessionId: logout.sessionId }
              : await this.loginWho(event, outcome, body);
          return this.write(event, req, outcome, targets, who, started);
        })
        .catch(() => undefined);
    };

    const run = () =>
      next.handle().pipe(
        tap((responseBody) =>
          record({ success: res.statusCode < 400, statusCode: res.statusCode, responseBody }),
        ),
        catchError((err: { status?: number; message?: string | string[]; activityNote?: unknown }) => {
          const statusCode = typeof err?.status === 'number' ? err.status : 500;
          const errorMessage = Array.isArray(err?.message)
            ? err.message.join(', ')
            : typeof err?.message === 'string'
              ? err.message
              : 'Request failed';
          const note = typeof err?.activityNote === 'string' ? err.activityNote : undefined;
          record({ success: false, statusCode, errorMessage, note });
          return throwError(() => err);
        }),
      );

    if (req.method.toUpperCase() === 'DELETE' || event.action === 'auth.logout') {
      return from(before.catch(() => undefined)).pipe(switchMap(run));
    }
    return run();
  }

  private async write(
    event: ActivityEvent,
    req: Request,
    outcome: Outcome,
    targets: Record<string, ResolvedTarget>,
    who: Who,
    started: number,
  ): Promise<void> {
    if (event.importance === 'SKIP') return;
    const labels: Record<string, string | undefined> = {};
    const types: Record<string, ResolvedTarget['type']> = {};
    for (const [name, t] of Object.entries(targets)) {
      labels[name] = t.label;
      types[name] = t.type;
    }

    let summary = fillActivityText(activityTextFor(event, req.body), labels, types);
    if (!outcome.success) {
      const base = event.failText ?? `${summary} (fehlgeschlagen)`;
      summary = outcome.note
        ? event.failText
          ? `${base} (${outcome.note})`
          : `${summary} (fehlgeschlagen: ${outcome.note})`
        : base;
    }

    const keptBody = pickBody(req.body, event.keep);
    const client = requestClient(req);

    await this.activityLog.record({
      action: event.action,
      area: event.area,
      importance: event.importance,
      kind: event.kind,
      summary,
      ...this.targets.primary(targets),
      actor: who.actor,
      sessionId: who.sessionId ?? undefined,
      method: req.method,
      path: req.originalUrl ?? req.url,
      statusCode: outcome.statusCode,
      success: outcome.success,
      errorMessage: outcome.errorMessage,
      details: {
        body: keptBody,
        params: event.action === 'unknown' ? this.params(req) : undefined,
      },
      ipAddress: client.ipAddress,
      userAgent: client.userAgent,
      device: client.device,
      durationMs: Date.now() - started,
    });
  }

  private who(req: Request & { user?: AuthenticatedUser }): Who {
    return { actor: req.user, sessionId: req.user?.sessionId };
  }

  /**
   * Login: the person and new session are in the response. A failed login names the
   * account when the typed e-mail belongs to one (so it shows in that person's history),
   * otherwise only the typed e-mail.
   */
  private async loginWho(event: ActivityEvent, outcome: Outcome, body: unknown): Promise<Who> {
    if (event.action !== 'auth.login') return {};
    const response = outcome.responseBody as
      | { user?: { id: string; email: string; name: string }; sessionId?: string }
      | undefined;
    if (response?.user?.id) return { actor: response.user, sessionId: response.sessionId };
    const email = (body as { email?: unknown } | undefined)?.email;
    if (typeof email === 'string' && email.trim()) {
      const normalized = email.trim().toLowerCase();
      const account = await this.targets.userByEmail(normalized);
      if (account) return { actor: account };
      return { actor: { id: null, email: normalized, name: normalized } };
    }
    return {};
  }

  private warnUnknown(key: string) {
    if (this.warnedUnknown.has(key)) return;
    this.warnedUnknown.add(key);
    this.log.warn(`Route ${key} is missing in ACTIVITY_EVENTS (activity-events.ts); logged as technical.`);
  }

  private params(req: Request): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(req.params ?? {})) out[k] = Array.isArray(v) ? v.join('/') : String(v);
    return out;
  }

}
