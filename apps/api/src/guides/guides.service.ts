import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PermissionCode, Prisma, UserRole } from '@prisma/client';
import type { AuthenticatedUser } from '../common/types/authenticated-user';
import { userPublicSelect } from '../common/user-public.select';
import { PrismaService } from '../prisma/prisma.service';
import { CreateGuideDto } from './dto/create-guide.dto';
import { ReorderGuidesDto } from './dto/reorder-guides.dto';
import { UpdateGuideDto } from './dto/update-guide.dto';
import { GuideDocumentStore, guideRootCandidates, type GuideDocumentEntry } from './guide-documents';
import { guideLanguageFor, type GuideDocumentAccessDto, type GuideDocumentDto } from '@housekeeping/shared';
import {
  canSeeGuide,
  defaultGuideAccess,
  isAdminGuide,
  normalizeGuideAccess,
  sameGuideAccess,
  type GuideAccessRule,
  type GuideAccessViewer,
} from './guide-access';
import type { SetGuideDocumentAccessDto } from './dto/set-guide-document-access.dto';

const guideListSelect = {
  id: true,
  title: true,
  slug: true,
  summary: true,
  category: true,
  sortOrder: true,
  published: true,
  updatedAt: true,
} satisfies Prisma.GuideSelect;

const guideDetailInclude = {
  createdBy: { select: userPublicSelect },
  updatedBy: { select: userPublicSelect },
} satisfies Prisma.GuideInclude;

function slugify(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80) || 'guide';
}

@Injectable()
export class GuidesService {
  private readonly documents = new GuideDocumentStore(
    guideRootCandidates(__dirname, process.cwd(), process.env.GUIDES_DIR),
  );

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Printed guides this user may see, without file paths. `locale` is the app language the
   * page is shown in (the user's saved language when missing): English readers get the
   * English version where one exists.
   */
  async listDocuments(user: AuthenticatedUser, locale?: string): Promise<GuideDocumentDto[]> {
    const rules = await this.accessRules();
    const viewer = this.viewer(user);
    return this.documents
      .list(guideLanguageFor(locale ?? user.preferredLocale))
      .filter((doc) => canSeeGuide(rules.get(doc.code) ?? defaultGuideAccess(doc), viewer))
      .map(({ pdfPath: _pdfPath, ...doc }) => doc);
  }

  /** One printed guide, or null when it does not exist or the user may not see it. Language as in listDocuments. */
  async findDocument(code: string, user: AuthenticatedUser, locale?: string): Promise<GuideDocumentEntry | null> {
    const doc = this.documents.find(code, guideLanguageFor(locale ?? user.preferredLocale));
    if (!doc) return null;
    const rules = await this.accessRules(doc.code);
    return canSeeGuide(rules.get(doc.code) ?? defaultGuideAccess(doc), this.viewer(user)) ? doc : null;
  }

  /** Admin view: every printed guide with the roles that see it. */
  async documentAccess(): Promise<GuideDocumentAccessDto> {
    const [roles, rules] = await Promise.all([
      this.prisma.role.findMany({
        orderBy: [{ position: 'desc' }, { name: 'asc' }],
        select: { id: true, name: true, color: true, _count: { select: { members: true } } },
      }),
      this.accessRules(),
    ]);
    const roleIds = new Set(roles.map((r) => r.id));
    return {
      roles: roles.map((r) => ({ id: r.id, name: r.name, color: r.color, memberCount: r._count.members })),
      guides: this.documents.list().map((doc) => {
        const custom = rules.get(doc.code);
        const rule = custom ?? defaultGuideAccess(doc);
        return {
          code: doc.code,
          title: doc.title,
          topic: doc.topic,
          topicName: doc.topicName,
          color: doc.color,
          topicOrder: doc.topicOrder,
          audience: doc.audience,
          everyone: rule.everyone,
          roleIds: rule.roleIds.filter((id) => roleIds.has(id)),
          adminGuide: isAdminGuide(doc),
          isDefault: !custom,
        };
      }),
    };
  }

  /** Saves who sees the given guides. A guide set back to its default loses its row. */
  async setDocumentAccess(dto: SetGuideDocumentAccessDto, user: AuthenticatedUser): Promise<GuideDocumentAccessDto> {
    const docs = new Map(this.documents.list().map((doc) => [doc.code, doc]));
    const unknown = dto.items.map((i) => i.code).filter((code) => !docs.has(code));
    if (unknown.length) throw new BadRequestException(`Unbekannte Anleitung: ${unknown.join(', ')}`);
    const existingRoles = new Set(
      (await this.prisma.role.findMany({ select: { id: true } })).map((r) => r.id),
    );
    const items = new Map(dto.items.map((i) => [i.code, i]));
    await this.prisma.$transaction(async (tx) => {
      for (const item of items.values()) {
        const rule = normalizeGuideAccess({
          everyone: item.everyone,
          roleIds: item.roleIds.filter((id) => existingRoles.has(id)),
        });
        if (sameGuideAccess(rule, defaultGuideAccess(docs.get(item.code)!))) {
          await tx.guideDocumentAccess.deleteMany({ where: { code: item.code } });
          continue;
        }
        const roles = rule.roleIds.map((roleId) => ({ roleId }));
        await tx.guideDocumentAccess.upsert({
          where: { code: item.code },
          create: { code: item.code, everyone: rule.everyone, updatedByUserId: user.id, roles: { create: roles } },
          update: { everyone: rule.everyone, updatedByUserId: user.id, roles: { deleteMany: {}, create: roles } },
        });
      }
    });
    return this.documentAccess();
  }

  private viewer(user: AuthenticatedUser): GuideAccessViewer {
    return { isAdmin: user.role === UserRole.ADMIN, roleIds: user.roleAssignments.map((a) => a.role.id) };
  }

  /** Rules admins have changed, by guide code. */
  private async accessRules(code?: string): Promise<Map<string, GuideAccessRule>> {
    const rows = await this.prisma.guideDocumentAccess.findMany({
      where: code ? { code } : undefined,
      select: { code: true, everyone: true, roles: { select: { roleId: true } } },
    });
    return new Map(rows.map((r) => [r.code, { everyone: r.everyone, roleIds: r.roles.map((x) => x.roleId) }]));
  }

  private canWrite(user: AuthenticatedUser): boolean {
    return user.effectivePermissions.includes(PermissionCode.GUIDE_WRITE);
  }

  private async uniqueSlug(base: string, excludeId?: string): Promise<string> {
    let slug = slugify(base);
    let suffix = 0;
    while (true) {
      const candidate = suffix === 0 ? slug : `${slug}-${suffix}`;
      const existing = await this.prisma.guide.findUnique({
        where: { slug: candidate },
        select: { id: true },
      });
      if (!existing || existing.id === excludeId) return candidate;
      suffix += 1;
    }
  }

  private toListItem(row: Prisma.GuideGetPayload<{ select: typeof guideListSelect }>) {
    return {
      ...row,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private toDetail(row: Prisma.GuideGetPayload<{ include: typeof guideDetailInclude }>) {
    return {
      id: row.id,
      title: row.title,
      slug: row.slug,
      summary: row.summary,
      category: row.category,
      sortOrder: row.sortOrder,
      published: row.published,
      body: row.body,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      createdBy: row.createdBy,
      updatedBy: row.updatedBy,
    };
  }

  async list(user: AuthenticatedUser, all?: boolean) {
    const where: Prisma.GuideWhereInput = {};
    if (!all || !this.canWrite(user)) {
      where.published = true;
    }
    const rows = await this.prisma.guide.findMany({
      where,
      select: guideListSelect,
      orderBy: [{ sortOrder: 'asc' }, { title: 'asc' }],
    });
    return rows.map((row) => this.toListItem(row));
  }

  async getById(id: string, user: AuthenticatedUser) {
    const row = await this.prisma.guide.findUnique({
      where: { id },
      include: guideDetailInclude,
    });
    if (!row) throw new NotFoundException('Guide not found');
    if (!row.published && !this.canWrite(user)) {
      throw new NotFoundException('Guide not found');
    }
    return this.toDetail(row);
  }

  async create(dto: CreateGuideDto, user: AuthenticatedUser) {
    const slug = await this.uniqueSlug(dto.title);
    const row = await this.prisma.guide.create({
      data: {
        title: dto.title.trim(),
        slug,
        summary: dto.summary?.trim() || null,
        body: dto.body,
        category: dto.category?.trim() || null,
        sortOrder: dto.sortOrder ?? 0,
        published: dto.published ?? false,
        createdByUserId: user.id,
        updatedByUserId: user.id,
      },
      include: guideDetailInclude,
    });
    return this.toDetail(row);
  }

  async update(id: string, dto: UpdateGuideDto, user: AuthenticatedUser) {
    const existing = await this.prisma.guide.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Guide not found');

    const data: Prisma.GuideUpdateInput = {
      updatedBy: { connect: { id: user.id } },
    };
    if (dto.title !== undefined) {
      data.title = dto.title.trim();
      data.slug = await this.uniqueSlug(dto.title, id);
    }
    if (dto.summary !== undefined) data.summary = dto.summary?.trim() || null;
    if (dto.body !== undefined) data.body = dto.body;
    if (dto.category !== undefined) data.category = dto.category?.trim() || null;
    if (dto.sortOrder !== undefined) data.sortOrder = dto.sortOrder;
    if (dto.published !== undefined) data.published = dto.published;

    const row = await this.prisma.guide.update({
      where: { id },
      data,
      include: guideDetailInclude,
    });
    return this.toDetail(row);
  }

  async remove(id: string) {
    const existing = await this.prisma.guide.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Guide not found');
    await this.prisma.guide.delete({ where: { id } });
    return { ok: true };
  }

  async reorder(dto: ReorderGuidesDto, user: AuthenticatedUser) {
    if (!this.canWrite(user)) throw new ForbiddenException();
    await this.prisma.$transaction(
      dto.items.map((item) =>
        this.prisma.guide.update({
          where: { id: item.id },
          data: { sortOrder: item.sortOrder, updatedByUserId: user.id },
        }),
      ),
    );
    return this.list(user, true);
  }
}
