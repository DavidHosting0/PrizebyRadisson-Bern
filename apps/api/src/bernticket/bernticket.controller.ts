import {
  ArgumentsHost,
  BadRequestException,
  Body,
  Catch,
  Controller,
  ExceptionFilter,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseFilters,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { PermissionCode, UserRole } from '@prisma/client';
import type { Response } from 'express';
import {
  BERN_TICKET_REMAINING_IDS_HEADER,
  type BernTicketConnectionStatus,
} from '@housekeeping/shared';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { SettingsService } from '../settings/settings.service';
import { UpdateBernTicketPumaDto } from '../settings/dto/update-bernticket-puma.dto';
import {
  BernTicketImportDto,
  BernTicketPdfDto,
  Complete2faDto,
  CreateBernTicketDto,
  ListBernTicketsQuery,
  UpdateBernTicketDto,
} from './dto/bernticket.dto';
import { BernTicketSyncService } from './bernticket-sync.service';
import { BernTicketService, type BernTicketActor } from './bernticket.service';
import { BERN_TICKET_2FA_REQUIRED, BtApiError } from './bernticket.types';
import { PumaClientService } from './puma-client.service';

/** 5 MB, as in the former gateway. */
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

/** BtApiError → JSON with `code`, so web and panel can open the 2FA dialog. */
@Catch(BtApiError)
class BtApiErrorFilter implements ExceptionFilter {
  catch(e: BtApiError, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const status = e.status >= 400 && e.status < 600 ? e.status : HttpStatus.BAD_GATEWAY;
    res.status(status).json({ statusCode: status, message: e.message, code: e.code ?? 'PROXY_ERROR' });
  }
}

function actorOf(user: AuthenticatedUser): BernTicketActor {
  return { id: user.id, name: user.name, email: user.email };
}

/**
 * BernTicket (Puma) for the reception: list, create, edit, cancel, ticket PDF,
 * Excel import, 2FA code. Admin → BernTicket: Puma access, status, sync now.
 */
@Controller('bernticket')
@UseFilters(BtApiErrorFilter)
export class BernTicketController {
  constructor(
    private readonly tickets: BernTicketService,
    private readonly puma: PumaClientService,
    private readonly sync: BernTicketSyncService,
    private readonly settings: SettingsService,
  ) {}

  // ---------------------------------------------------------------- tickets

  @Get('tickets')
  @RequirePermissions(PermissionCode.BERNTICKET_ACCESS)
  list(@Query() q: ListBernTicketsQuery) {
    return this.tickets.list(q);
  }

  @Get('stats')
  @RequirePermissions(PermissionCode.BERNTICKET_ACCESS)
  stats() {
    return this.tickets.stats();
  }

  @Get('tickets/export.csv')
  @RequirePermissions(PermissionCode.BERNTICKET_ACCESS)
  async exportCsv(@Res() res: Response) {
    const { csv } = await this.tickets.exportCsv();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename=bernticket-tickets.csv');
    res.send(csv);
  }

  @Get('tickets/:id')
  @RequirePermissions(PermissionCode.BERNTICKET_ACCESS)
  get(@Param('id') id: string) {
    return this.tickets.get(id);
  }

  @Post('tickets')
  @RequirePermissions(PermissionCode.BERNTICKET_WRITE)
  create(@Body() body: CreateBernTicketDto, @CurrentUser() user: AuthenticatedUser) {
    return this.tickets.create(body, actorOf(user));
  }

  @Put('tickets/:id')
  @RequirePermissions(PermissionCode.BERNTICKET_WRITE)
  update(@Param('id') id: string, @Body() body: UpdateBernTicketDto) {
    return this.tickets.update(id, body);
  }

  @Post('tickets/:id/invalidate')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.BERNTICKET_WRITE)
  invalidate(@Param('id') id: string) {
    return this.tickets.invalidate(id);
  }

  /** Ticket PDF (adds missing guest tickets on Puma first). */
  @Post('tickets/:id/pdf')
  @RequirePermissions(PermissionCode.BERNTICKET_ACCESS)
  async pdf(@Param('id') id: string, @Body() body: BernTicketPdfDto, @Res() res: Response) {
    const out = await this.tickets.pdf(id, body);
    res.setHeader('Access-Control-Expose-Headers', `${BERN_TICKET_REMAINING_IDS_HEADER}, Content-Disposition`);
    if (out.remainingIds.length > 0) {
      res.setHeader(BERN_TICKET_REMAINING_IDS_HEADER, out.remainingIds.join(','));
    }
    res.setHeader('Content-Type', out.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${out.filename}"`);
    res.send(out.pdf);
  }

  // ---------------------------------------------------------------- imports

  @Get('imports')
  @RequirePermissions(PermissionCode.BERNTICKET_ACCESS)
  imports() {
    return this.tickets.listImports();
  }

  @Get('imports/:id')
  @RequirePermissions(PermissionCode.BERNTICKET_ACCESS)
  importDetail(@Param('id') id: string) {
    return this.tickets.getImport(id);
  }

  /** CSV as Puma would get it; creates nothing. */
  @Post('imports/preview-csv')
  @RequirePermissions(PermissionCode.BERNTICKET_WRITE)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMPORT_BYTES, files: 1 } }))
  previewCsv(
    @UploadedFile() file: { buffer?: Buffer } | undefined,
    @Body() body: BernTicketImportDto,
    @Res() res: Response,
  ) {
    if (!file?.buffer) throw new BadRequestException('Keine Datei hochgeladen');
    const csv = this.tickets.previewCsv(file.buffer, body.ticketType ?? '');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="bern-ticket-import.csv"');
    res.send(csv);
  }

  @Post('imports')
  @RequirePermissions(PermissionCode.BERNTICKET_WRITE)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMPORT_BYTES, files: 1 } }))
  importExcel(
    @UploadedFile() file: { buffer?: Buffer; originalname?: string } | undefined,
    @Body() body: BernTicketImportDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    if (!file?.buffer) throw new BadRequestException('Keine Datei hochgeladen');
    return this.tickets.importExcel(
      { buffer: file.buffer, originalname: file.originalname },
      body.ticketType ?? '',
      actorOf(user),
    );
  }

  /** Send a stored import that did not reach Puma yet (own imports only). */
  @Post('imports/:id/execute')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.BERNTICKET_WRITE)
  executeImport(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.tickets.executeImport(id, actorOf(user));
  }

  // -------------------------------------------------------------------- 2FA

  @Get('2fa-status')
  @RequirePermissions(PermissionCode.BERNTICKET_ACCESS)
  async twoFactorStatus() {
    return { requires2FA: await this.puma.is2FARequired() };
  }

  /** Log in to Puma ahead of time, so a 2FA request shows up right away. */
  @Post('pre-auth')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.BERNTICKET_ACCESS)
  async preAuth() {
    if (this.puma.hasValidToken()) return { authenticated: true };
    try {
      await this.puma.getAccessToken();
      return { authenticated: true };
    } catch (e) {
      if (e instanceof BtApiError && e.code === BERN_TICKET_2FA_REQUIRED) {
        return { authenticated: false, requires2FA: true };
      }
      return { authenticated: false, error: (e as Error).message };
    }
  }

  /** Any user with BernTicket access may enter the code Puma sent. */
  @Post('complete-2fa')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.BERNTICKET_ACCESS)
  async complete2fa(@Body() body: Complete2faDto) {
    await this.puma.completeLoginWith2FA(body.code);
    return { success: true, message: 'Bern-Ticket-Anmeldung mit 2FA abgeschlossen.' };
  }

  // ------------------------------------------------------------------ admin

  @Get('admin/status')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async adminStatus(): Promise<BernTicketConnectionStatus> {
    return { ...(await this.puma.status()), lastSync: this.sync.lastSync() };
  }

  @Get('admin/puma')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  pumaMeta() {
    return this.settings.getBernTicketPumaMeta();
  }

  @Patch('admin/puma')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  async patchPuma(@Body() dto: UpdateBernTicketPumaDto) {
    const meta = await this.settings.updateBernTicketPuma(dto);
    await this.puma.resetAfterConfigChange();
    return meta;
  }

  @Post('admin/sync')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  syncNow() {
    return this.sync.run();
  }
}
