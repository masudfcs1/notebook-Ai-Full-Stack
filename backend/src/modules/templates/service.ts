import { Prisma } from '@prisma/client';
import { prisma } from '@/database';
import { AppError } from '@/helpers/error.helper';
import { SYSTEM_TEMPLATES } from './seed-data';
import { parseIdOrUuid } from '@/shared/notebook-access';
import { cacheService } from '@/shared/cache.service';

let seededSystemTemplates = false;

export class TemplatesService {
  async ensureSystemTemplates(): Promise<void> {
    if (seededSystemTemplates) return;
    const count = await prisma.pageTemplate.count({ where: { isSystem: true } });
    if (count < SYSTEM_TEMPLATES.length) {
      await prisma.pageTemplate.createMany({
        data: SYSTEM_TEMPLATES.map((tpl) => ({
          slug: tpl.slug,
          name: tpl.name,
          category: tpl.category,
          description: tpl.description,
          isSystem: true,
          paperBg: tpl.paperBg,
          patternType: tpl.patternType,
          previewConfig: tpl.previewConfig as Prisma.InputJsonValue,
          defaultContent: tpl.defaultContent as Prisma.InputJsonValue,
        })),
        skipDuplicates: true,
      });
    }
    seededSystemTemplates = true;
  }

  async list(userId: number | undefined, query: { category?: string; search?: string }) {
    const cacheKey = `templates:${userId ?? 'guest'}:${query.category ?? 'all'}:${query.search ?? ''}`;
    const cached =
      cacheService.get<Awaited<ReturnType<typeof prisma.pageTemplate.findMany>>>(cacheKey);
    if (cached) return cached;

    await this.ensureSystemTemplates();

    const rows = await prisma.pageTemplate.findMany({
      where: {
        ...(userId ? { OR: [{ isSystem: true }, { userId }] } : { isSystem: true }),
        ...(query.category && query.category !== 'All' ? { category: query.category } : {}),
        ...(query.search
          ? {
              AND: [
                {
                  OR: [
                    { name: { contains: query.search, mode: 'insensitive' } },
                    { description: { contains: query.search, mode: 'insensitive' } },
                    { category: { contains: query.search, mode: 'insensitive' } },
                  ],
                },
              ],
            }
          : {}),
      },
      orderBy: [{ isSystem: 'asc' }, { category: 'asc' }, { id: 'asc' }],
    });

    return cacheService.set(cacheKey, rows, userId ? 60_000 : 300_000);
  }

  async create(
    userId: number,
    data: {
      name: string;
      category: string;
      description: string;
      paperBg: string;
      patternType: string;
      previewConfig: Record<string, unknown>;
      defaultContent?: Record<string, unknown>;
    }
  ) {
    const slug = `custom-${userId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const created = await prisma.pageTemplate.create({
      data: {
        slug,
        userId,
        name: data.name,
        category: data.category || 'Custom',
        description: data.description,
        isSystem: false,
        paperBg: data.paperBg,
        patternType: data.patternType,
        previewConfig: data.previewConfig as Prisma.InputJsonValue,
        defaultContent: (data.defaultContent ?? {
          type: 'doc',
          content: [{ type: 'paragraph' }],
        }) as Prisma.InputJsonValue,
      },
    });
    cacheService.delPrefix(`templates:${userId}:`);
    return created;
  }

  async remove(userId: number, idOrSlug: string) {
    const parsed = parseIdOrUuid(idOrSlug);
    const tpl = await prisma.pageTemplate.findFirst({
      where: {
        ...(parsed.id ? { id: parsed.id } : { OR: [{ uuid: idOrSlug }, { slug: idOrSlug }] }),
      },
    });
    if (!tpl) throw AppError.notFound('Template not found');
    if (tpl.isSystem || tpl.userId !== userId) {
      throw AppError.forbidden('You can only delete your own custom templates');
    }
    await prisma.pageTemplate.delete({ where: { id: tpl.id } });
    cacheService.delPrefix(`templates:${userId}:`);
  }
}

export const templatesService = new TemplatesService();
