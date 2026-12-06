import { Prisma } from '@prisma/client';
import { prisma } from '@/database';
import { AppError } from '@/helpers/error.helper';
import { assertNotebookAccess, logActivity, parseIdOrUuid } from '@/shared/notebook-access';
import { extractPlainTextFromTiptap } from '@/shared/ai-provider.service';
import { realtimeService } from '@/shared/realtime.service';
import { templatesService } from '@/modules/templates';

export class PagesService {
  private async findPageWithAccess(
    userId: number,
    pageIdOrUuid: string,
    minPermission: 'VIEWER' | 'EDITOR' = 'VIEWER'
  ) {
    const where = parseIdOrUuid(pageIdOrUuid);
    const page = await prisma.page.findFirst({ where });
    if (!page) throw AppError.notFound('Page not found');
    const access = await assertNotebookAccess(page.notebookId, userId, minPermission);
    return { page, notebook: access.notebook, permission: access.permission };
  }

  async listByNotebook(userId: number, notebookIdOrUuid: string) {
    const { notebook } = await assertNotebookAccess(notebookIdOrUuid, userId, 'VIEWER');
    return prisma.page.findMany({
      where: { notebookId: notebook.id },
      orderBy: { sortOrder: 'asc' },
    });
  }

  async create(
    userId: number,
    notebookIdOrUuid: string,
    data: {
      title?: string;
      templateId?: string;
      paperBackground?: string;
      pageSize?: string;
      orientation?: string;
      richTextContent?: Record<string, unknown>;
      insertAfterPageId?: number;
    }
  ) {
    const { notebook } = await assertNotebookAccess(notebookIdOrUuid, userId, 'EDITOR');
    await templatesService.ensureSystemTemplates();

    const templateSlug = data.templateId ?? notebook.defaultTemplateId;
    const template = await prisma.pageTemplate.findFirst({
      where: { OR: [{ slug: templateSlug }, { uuid: templateSlug }] },
    });

    const existingPages = await prisma.page.findMany({
      where: { notebookId: notebook.id },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, sortOrder: true },
    });

    let insertIndex = existingPages.length;
    if (data.insertAfterPageId) {
      const idx = existingPages.findIndex((p) => p.id === data.insertAfterPageId);
      if (idx !== -1) insertIndex = idx + 1;
    }

    const richText = data.richTextContent ??
      (template?.defaultContent as Record<string, unknown> | undefined) ?? {
        type: 'doc',
        content: [{ type: 'paragraph' }],
      };

    const page = await prisma.$transaction(async (tx) => {
      // Shift subsequent pages if inserted in the middle
      if (insertIndex < existingPages.length) {
        const toShift = existingPages.slice(insertIndex);
        for (const p of toShift) {
          await tx.page.update({
            where: { id: p.id },
            data: { sortOrder: p.sortOrder + 1, pageNumber: p.sortOrder + 2 },
          });
        }
      }

      const created = await tx.page.create({
        data: {
          notebookId: notebook.id,
          title: data.title ?? `Page ${insertIndex + 1}`,
          pageNumber: insertIndex + 1,
          sortOrder: insertIndex,
          templateId: template?.slug ?? templateSlug,
          paperBackground: data.paperBackground ?? template?.paperBg ?? notebook.defaultPaperBg,
          pageSize: data.pageSize ?? notebook.pageSize,
          orientation: data.orientation ?? 'PORTRAIT',
          richTextContent: richText as Prisma.InputJsonValue,
          plainText: extractPlainTextFromTiptap(richText),
        },
      });

      await tx.notebook.update({
        where: { id: notebook.id },
        data: { lastEditedAt: new Date() },
      });

      return created;
    });

    realtimeService.broadcastToNotebook(
      notebook.id,
      { type: 'page:created', notebookId: notebook.id, page },
      userId
    );

    return page;
  }

  async getById(userId: number, pageIdOrUuid: string) {
    const { page, permission } = await this.findPageWithAccess(userId, pageIdOrUuid, 'VIEWER');
    return { ...page, permission };
  }

  async update(
    userId: number,
    pageIdOrUuid: string,
    data: {
      title?: string;
      templateId?: string;
      paperBackground?: string;
      pageSize?: string;
      orientation?: string;
      richTextContent?: Record<string, unknown>;
      plainText?: string;
      drawingData?: Record<string, unknown>;
      stickyNotes?: Array<Record<string, unknown>>;
      layers?: Array<Record<string, unknown>>;
      thumbnailUrl?: string | null;
    }
  ) {
    const { page, notebook } = await this.findPageWithAccess(userId, pageIdOrUuid, 'EDITOR');

    const computedPlainText =
      data.plainText !== undefined
        ? data.plainText
        : data.richTextContent !== undefined
          ? extractPlainTextFromTiptap(data.richTextContent)
          : undefined;

    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.page.update({
        where: { id: page.id },
        data: {
          ...(data.title !== undefined && { title: data.title }),
          ...(data.templateId !== undefined && { templateId: data.templateId }),
          ...(data.paperBackground !== undefined && { paperBackground: data.paperBackground }),
          ...(data.pageSize !== undefined && { pageSize: data.pageSize }),
          ...(data.orientation !== undefined && { orientation: data.orientation }),
          ...(data.richTextContent !== undefined && {
            richTextContent: data.richTextContent as Prisma.InputJsonValue,
          }),
          ...(computedPlainText !== undefined && { plainText: computedPlainText }),
          ...(data.drawingData !== undefined && {
            drawingData: data.drawingData as Prisma.InputJsonValue,
          }),
          ...(data.stickyNotes !== undefined && {
            stickyNotes: data.stickyNotes as Prisma.InputJsonValue,
          }),
          ...(data.layers !== undefined && { layers: data.layers as Prisma.InputJsonValue }),
          ...(data.thumbnailUrl !== undefined && { thumbnailUrl: data.thumbnailUrl }),
        },
      });

      await tx.notebook.update({
        where: { id: notebook.id },
        data: { lastEditedAt: new Date() },
      });

      return next;
    });

    realtimeService.broadcastToNotebook(
      notebook.id,
      { type: 'page:updated', notebookId: notebook.id, pageId: updated.id, page: updated },
      userId
    );

    return updated;
  }

  async duplicate(userId: number, pageIdOrUuid: string) {
    const { page, notebook } = await this.findPageWithAccess(userId, pageIdOrUuid, 'EDITOR');
    const allPages = await prisma.page.findMany({
      where: { notebookId: notebook.id },
      orderBy: { sortOrder: 'asc' },
    });

    const insertSortOrder = page.sortOrder + 1;

    const created = await prisma.$transaction(async (tx) => {
      for (const p of allPages.filter((item) => item.sortOrder >= insertSortOrder)) {
        await tx.page.update({
          where: { id: p.id },
          data: { sortOrder: p.sortOrder + 1, pageNumber: p.sortOrder + 2 },
        });
      }

      const dup = await tx.page.create({
        data: {
          notebookId: notebook.id,
          title: `${page.title} (Copy)`,
          pageNumber: insertSortOrder + 1,
          sortOrder: insertSortOrder,
          templateId: page.templateId,
          paperBackground: page.paperBackground,
          pageSize: page.pageSize,
          orientation: page.orientation,
          richTextContent: page.richTextContent as Prisma.InputJsonValue,
          plainText: page.plainText,
          drawingData: page.drawingData as Prisma.InputJsonValue,
          stickyNotes: page.stickyNotes as Prisma.InputJsonValue,
          layers: page.layers as Prisma.InputJsonValue,
        },
      });

      await tx.notebook.update({
        where: { id: notebook.id },
        data: { lastEditedAt: new Date() },
      });

      return dup;
    });

    return created;
  }

  async reorder(userId: number, notebookIdOrUuid: string, pageIds: number[]) {
    const { notebook } = await assertNotebookAccess(notebookIdOrUuid, userId, 'EDITOR');
    const existing = await prisma.page.findMany({
      where: { notebookId: notebook.id },
      select: { id: true },
    });
    const validIds = new Set(existing.map((p) => p.id));
    if (pageIds.some((id) => !validIds.has(id))) {
      throw AppError.badRequest('One or more pages do not belong to this notebook');
    }

    await prisma.$transaction(
      pageIds.map((id, idx) =>
        prisma.page.update({
          where: { id },
          data: { sortOrder: idx, pageNumber: idx + 1 },
        })
      )
    );

    const updated = await prisma.page.findMany({
      where: { notebookId: notebook.id },
      orderBy: { sortOrder: 'asc' },
    });

    realtimeService.broadcastToNotebook(
      notebook.id,
      { type: 'pages:reordered', notebookId: notebook.id, pageIds },
      userId
    );

    return updated;
  }

  async remove(userId: number, pageIdOrUuid: string) {
    const { page, notebook } = await this.findPageWithAccess(userId, pageIdOrUuid, 'EDITOR');
    const count = await prisma.page.count({ where: { notebookId: notebook.id } });
    if (count <= 1) {
      throw AppError.badRequest('A notebook must have at least one page');
    }

    await prisma.$transaction(async (tx) => {
      await tx.page.delete({ where: { id: page.id } });
      const remaining = await tx.page.findMany({
        where: { notebookId: notebook.id },
        orderBy: { sortOrder: 'asc' },
      });
      for (let i = 0; i < remaining.length; i += 1) {
        await tx.page.update({
          where: { id: remaining[i].id },
          data: { sortOrder: i, pageNumber: i + 1 },
        });
      }
      await tx.notebook.update({
        where: { id: notebook.id },
        data: { lastEditedAt: new Date() },
      });
    });

    await logActivity({
      userId,
      notebookId: notebook.id,
      action: 'page.deleted',
      entityType: 'page',
      entityId: String(page.id),
      metadata: { title: page.title },
    });

    realtimeService.broadcastToNotebook(
      notebook.id,
      { type: 'page:deleted', notebookId: notebook.id, pageId: page.id },
      userId
    );
  }
}

export const pagesService = new PagesService();
