import { Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Put, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { PermissionCode, UserRole } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { CreateGuideDto } from './dto/create-guide.dto';
import { ReorderGuidesDto } from './dto/reorder-guides.dto';
import { SetGuideDocumentAccessDto } from './dto/set-guide-document-access.dto';
import { UpdateGuideDto } from './dto/update-guide.dto';
import { guidePdfDisposition } from './guide-documents';
import { GuidesService } from './guides.service';

@Controller('guides')
export class GuidesController {
  constructor(private readonly guides: GuidesService) {}

  @Get()
  @RequirePermissions(PermissionCode.GUIDE_READ)
  list(@CurrentUser() user: AuthenticatedUser, @Query('all') all?: string) {
    return this.guides.list(user, all === 'true');
  }

  /**
   * The printed guides (PDF) from docs/guides this user may see. Declared before ':id' so it is not read as an id.
   * `lang` is the app language of the page (de, en, …); without it the user's saved language counts.
   */
  @Get('documents')
  @RequirePermissions(PermissionCode.GUIDE_READ)
  documents(@CurrentUser() user: AuthenticatedUser, @Query('lang') lang?: string) {
    return this.guides.listDocuments(user, lang);
  }

  /** Admin: which roles see which printed guide. */
  @Get('documents/access')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  documentAccess() {
    return this.guides.documentAccess();
  }

  @Put('documents/access')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  setDocumentAccess(@Body() dto: SetGuideDocumentAccessDto, @CurrentUser() user: AuthenticatedUser) {
    return this.guides.setDocumentAccess(dto, user);
  }

  @Get('documents/:code/pdf')
  @RequirePermissions(PermissionCode.GUIDE_READ)
  async documentPdf(
    @Param('code') code: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res() res: Response,
    @Query('lang') lang?: string,
  ) {
    const doc = await this.guides.findDocument(code, user, lang);
    if (!doc) throw new NotFoundException('Anleitung nicht gefunden.');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', guidePdfDisposition(doc.code, doc.title));
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.sendFile(doc.pdfPath);
  }

  @Patch('reorder')
  @RequirePermissions(PermissionCode.GUIDE_WRITE)
  reorder(@Body() dto: ReorderGuidesDto, @CurrentUser() user: AuthenticatedUser) {
    return this.guides.reorder(dto, user);
  }

  @Get(':id')
  @RequirePermissions(PermissionCode.GUIDE_READ)
  getById(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.guides.getById(id, user);
  }

  @Post()
  @RequirePermissions(PermissionCode.GUIDE_WRITE)
  create(@Body() dto: CreateGuideDto, @CurrentUser() user: AuthenticatedUser) {
    return this.guides.create(dto, user);
  }

  @Patch(':id')
  @RequirePermissions(PermissionCode.GUIDE_WRITE)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateGuideDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.guides.update(id, dto, user);
  }

  @Delete(':id')
  @RequirePermissions(PermissionCode.GUIDE_WRITE)
  remove(@Param('id') id: string) {
    return this.guides.remove(id);
  }
}
