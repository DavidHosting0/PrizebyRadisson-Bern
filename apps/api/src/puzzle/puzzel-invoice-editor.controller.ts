import { BadRequestException, Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { PermissionCode } from '@prisma/client';
import type { Response } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import type { Known } from '../invoice-pdf/invoice-recipient';
import { MAX_ATTACHMENT_BYTES } from './puzzel-attachments';
import { PuzzelInvoiceEditorService } from './puzzel-invoice-editor.service';
import { PuzzleService } from './puzzle.service';

type Upload = { originalname?: string; size?: number; buffer?: Buffer } | undefined;
type Fields = Record<string, unknown> | undefined;

/** The PDF comes as multipart field "file", what to do with it in text fields. */
const PdfFile = () => UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_ATTACHMENT_BYTES, files: 1, fields: 6, fieldSize: 20_000 } }));

const short = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 200) : null);
const known = (fields: Fields): Known => ({ holder: short(fields?.holder), invoiceNumber: short(fields?.invoiceNumber) });

function json(value: unknown): unknown {
  try {
    return JSON.parse(String(value));
  } catch {
    throw new BadRequestException('Die Angaben sind unvollständig. Bitte die Seite neu laden.');
  }
}

function sendFile(res: Response, file: { fileName: string; mimeType: string; data: Buffer }) {
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(file.fileName)}`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.send(file.data);
}

/** The invoice editor of a ticket. Reads from EMMA, changes only the PDF, never anything in EMMA or Puzzel. */
@Controller('puzzle')
export class PuzzelInvoiceEditorController {
  constructor(
    private readonly puzzle: PuzzleService,
    private readonly editor: PuzzelInvoiceEditorService,
  ) {}

  /** The invoices of the confirmed reservations (EMMA) and the PDFs on the prepared reply. */
  @Get('tickets/:id/invoices')
  @RequirePermissions(PermissionCode.PUZZEL_TICKETS_READ, PermissionCode.PUZZEL_TICKETS_WRITE)
  async sources(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    await this.puzzle.assertTicketAccess(id, user);
    return this.editor.sources(id, user.effectivePermissions.includes(PermissionCode.RESERVATIONS_READ));
  }

  /** One invoice from EMMA as PDF. */
  @Get('tickets/:id/invoices/:reservationId/:invoiceNumber/file')
  @RequirePermissions(PermissionCode.PUZZEL_TICKETS_READ, PermissionCode.PUZZEL_TICKETS_WRITE, PermissionCode.RESERVATIONS_READ)
  async original(
    @Param('id') id: string,
    @Param('reservationId') reservationId: string,
    @Param('invoiceNumber') invoiceNumber: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res() res: Response,
  ) {
    await this.puzzle.assertTicketAccess(id, user);
    const { fileName, pdf } = await this.editor.original(id, reservationId, invoiceNumber);
    sendFile(res, { fileName, mimeType: 'application/pdf', data: pdf });
  }

  /** A file of a reply, to look at it before sending. */
  @Get('attachments/:id/file')
  @RequirePermissions(PermissionCode.PUZZEL_TICKETS_READ)
  async attachment(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser, @Res() res: Response) {
    await this.puzzle.assertAttachmentAccess(id, user);
    sendFile(res, await this.editor.attachment(id));
  }

  /** What is on this invoice, and what the mail asks for. Stores nothing. */
  @Post('tickets/:id/invoice-editor/read')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.PUZZEL_TICKETS_READ, PermissionCode.PUZZEL_TICKETS_WRITE)
  @PdfFile()
  async read(@Param('id') id: string, @UploadedFile() file: Upload, @Body() fields: Fields, @CurrentUser() user: AuthenticatedUser) {
    await this.puzzle.assertTicketAccess(id, user);
    return this.editor.read(id, file, known(fields));
  }

  /** The invoice with another recipient, as PDF. Stores nothing. */
  @Post('tickets/:id/invoice-editor/change')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionCode.PUZZEL_TICKETS_READ, PermissionCode.PUZZEL_TICKETS_WRITE)
  @PdfFile()
  async change(@Param('id') id: string, @UploadedFile() file: Upload, @Body() fields: Fields, @CurrentUser() user: AuthenticatedUser, @Res() res: Response) {
    await this.puzzle.assertTicketAccess(id, user);
    const pdf = await this.editor.change(file, { lineIds: json(fields?.lineIds), lines: json(fields?.lines) }, known(fields));
    sendFile(res, { fileName: 'Rechnung.pdf', mimeType: 'application/pdf', data: pdf });
  }

  /** Attach the finished invoice to the prepared reply; it replaces the file with the same name. */
  @Post('tickets/:id/invoice-editor/attach')
  @RequirePermissions(PermissionCode.PUZZEL_TICKETS_READ, PermissionCode.PUZZEL_TICKETS_WRITE)
  @PdfFile()
  async attach(@Param('id') id: string, @UploadedFile() file: Upload, @Body() fields: Fields, @CurrentUser() user: AuthenticatedUser) {
    await this.puzzle.assertTicketAccess(id, user);
    return this.editor.attach(id, user, file, short(fields?.reservationId));
  }
}
