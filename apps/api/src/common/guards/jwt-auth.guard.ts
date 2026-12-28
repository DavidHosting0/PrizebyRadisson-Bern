import { ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import type { Request } from 'express';
import { PushTokens } from '../../push/push-tokens';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import type { AuthenticatedUser } from '../types/authenticated-user';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(
    private reflector: Reflector,
    private readonly pushTokens: PushTokens,
  ) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    const req = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const pushToken = /^Push (\S+)$/.exec(req.headers.authorization ?? '')?.[1];
    if (pushToken) return this.fromPush(req, pushToken);
    return super.canActivate(context);
  }

  /** A button or a picture in a push message; the permissions of the person are checked as always. */
  private async fromPush(req: Request & { user?: AuthenticatedUser }, token: string): Promise<boolean> {
    const path = req.originalUrl.replace(/^\/api\/v1/, '');
    req.user = await this.pushTokens.userFor(token, `${req.method} ${path}`);
    return true;
  }
}
