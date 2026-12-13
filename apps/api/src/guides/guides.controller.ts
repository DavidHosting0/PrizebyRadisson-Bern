import { Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { PermissionCode } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { CreateGuideDto } from './dto/create-guide.dto';
import { ReorderGuidesDto } from './dto/reorder-guides.dto';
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

  /** The printed guides (PDF) from docs/guides. Declared before ':id' so it is not read as an id. */
  @Get('documents')
  @RequirePermissions(PermissionCode.GUIDE_READ)
  documents() {
    return this.guides.listDocuments();
  }

  @Get('documents/:code/pdf')
  @RequirePermissions(PermissionCode.GUIDE_READ)
  documentPdf(@Param('code') code: string, @Res() res: Response) {
    const doc = this.guides.findDocument(code);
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
