import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { PermissionCode } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { PuzzelSessionService } from './puzzel-session.service';
import { PuzzelSyncService } from './puzzel-sync.service';
import { safeErrorText } from './puzzel-sync-logic';
import { PuzzleService, type PuzzelTicketBucket } from './puzzle.service';

const BUCKETS: PuzzelTicketBucket[] = ['active', 'closed', 'other', 'all'];

@Controller('puzzle')
export class PuzzleController {
  constructor(
    private readonly puzzle: PuzzleService,
    private readonly sync: PuzzelSyncService,
    private readonly session: PuzzelSessionService,
  ) {}

  @Get('overview')
  @RequirePermissions(PermissionCode.SETTINGS_READ)
  overview() {
    return this.puzzle.overview();
  }

  @Get('tickets')
  @RequirePermissions(PermissionCode.SETTINGS_READ)
  tickets(
    @Query('bucket') bucket?: string,
    @Query('teamId') teamId?: string,
    @Query('category') category?: string,
    @Query('q') q?: string,
  ) {
    const b = BUCKETS.includes(bucket as PuzzelTicketBucket) ? (bucket as PuzzelTicketBucket) : 'active';
    return this.puzzle.listTickets({ bucket: b, teamId: teamId || undefined, category, q: q?.slice(0, 200) });
  }

  @Get('tickets/:id')
  @RequirePermissions(PermissionCode.SETTINGS_READ)
  ticket(@Param('id') id: string) {
    return this.puzzle.getTicket(id);
  }

  /** Reload this ticket's emails from Puzzel (read-only). */
  @Post('tickets/:id/refresh')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.SETTINGS_READ)
  refresh(@Param('id') id: string) {
    return this.puzzle.refreshTicket(id);
  }

  @Post('tickets/:id/analysis')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.SETTINGS_READ)
  analyze(@Param('id') id: string) {
    return this.puzzle.analyzeTicket(id);
  }

  @Get('messages/:id/html')
  @RequirePermissions(PermissionCode.SETTINGS_READ)
  messageHtml(@Param('id') id: string) {
    return this.puzzle.messageHtml(id);
  }

  @Post('sync')
  @HttpCode(HttpStatus.ACCEPTED)
  @RequirePermissions(PermissionCode.SETTINGS_WRITE)
  startSync(@CurrentUser() user: AuthenticatedUser) {
    return this.sync.startSync('manual', user?.id);
  }

  @Get('sync-runs')
  @RequirePermissions(PermissionCode.SETTINGS_READ)
  syncRuns() {
    return this.puzzle.listRuns();
  }

  @Patch('teams/:id')
  @RequirePermissions(PermissionCode.SETTINGS_WRITE)
  setTeam(@Param('id') id: string, @Body() body: { syncEnabled?: unknown }) {
    if (typeof body?.syncEnabled !== 'boolean') throw new BadRequestException('syncEnabled (true/false) fehlt');
    return this.puzzle.setTeamSync(id, body.syncEnabled);
  }

  /** Log in with the stored credentials now, also during a pause after failed logins. */
  @Post('connection/test')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.SETTINGS_WRITE)
  async testConnection() {
    try {
      return { ok: true, session: await this.session.testConnection() };
    } catch (e) {
      return { ok: false, error: safeErrorText(e), session: await this.session.getState() };
    }
  }
}
