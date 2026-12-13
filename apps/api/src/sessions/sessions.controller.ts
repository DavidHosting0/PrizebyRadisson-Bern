import { Controller, Get, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { PermissionCode, UserSessionEndReason } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { SessionsService } from './sessions.service';

function dateOr(raw: string | undefined, fallback: Date): Date {
  if (!raw) return fallback;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? fallback : d;
}

/** Who is signed in, on which device, and failed login attempts — for admins. */
@Controller('sessions')
export class SessionsController {
  constructor(private readonly sessions: SessionsService) {}

  /** People signed in between from and to (default: the last 24 hours), optionally one person. */
  @Get()
  @RequirePermissions(PermissionCode.ACTIVITY_LOG_READ)
  overview(@Query('from') from?: string, @Query('to') to?: string, @Query('userId') userId?: string) {
    const now = new Date();
    return this.sessions.overview(
      dateOr(from, new Date(now.getTime() - 86400_000)),
      dateOr(to, now),
      now,
      userId || undefined,
    );
  }

  /** Everyone with an account: name, picture, last active. */
  @Get('people')
  @RequirePermissions(PermissionCode.ACTIVITY_LOG_READ)
  people() {
    return this.sessions.people();
  }

  /**
   * Failed logins per e-mail since `from` (or the last `hours`, default 24),
   * never further back than 7 days.
   */
  @Get('login-alerts')
  @RequirePermissions(PermissionCode.ACTIVITY_LOG_READ)
  loginAlerts(@Query('from') from?: string, @Query('hours') hours?: string) {
    const now = Date.now();
    const h = Math.min(Math.max(parseInt(hours ?? '24', 10) || 24, 1), 168);
    const earliest = new Date(now - 168 * 3600_000);
    let since = dateOr(from, new Date(now - h * 3600_000));
    if (since < earliest) since = earliest;
    return this.sessions.loginAlerts(since);
  }

  /** Signs a device out: its tokens are removed and requests stop within a minute. */
  @Post(':id/end')
  @RequirePermissions(PermissionCode.USERS_WRITE)
  async end(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    const ended = await this.sessions.end(id, UserSessionEndReason.ENDED_BY_ADMIN, user.id);
    if (!ended) throw new NotFoundException('Session not found or already ended');
    return { ok: true };
  }
}
