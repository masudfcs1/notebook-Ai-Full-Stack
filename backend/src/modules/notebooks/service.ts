import { Prisma } from '@prisma/client';
import { prisma } from '@/database';
import { AppError } from '@/helpers/error.helper';
import { assertNotebookAccess, logActivity } from '@/shared/notebook-access';
import { templatesService } from '@/modules/templates';
import { calculateMeta } from '@/utils/pagination';
import { removeUploadByUrl } from '@/utils/file';
import { cacheService } from '@/shared/cache.service';

export class NotebooksService {
  async getDashboard(userId: number) {
    const cacheKey = `dashboard:${userId}`;
    const cached = cacheService.get<Record<string, unknown>>(cacheKey);
    if (cached) return cached;

    const [
      recentNotebooks,
      favoriteNotebooks,
      sharedShares,
      recentDocuments,
      recentAiConversations,
      recentResearch,
      upcomingAutomations,
      upcomingTasks,
      totalNotebooks,
      totalPages,
    ] = await Promise.all([
      prisma.notebook.findMany({
        where: { ownerId: userId, isTrashed: false, isArchived: false },
        orderBy: { lastEditedAt: 'desc' },
        take: 6,
        include: {
          owner: { select: { id: true, name: true, email: true, avatar: true } },
          _count: { select: { pages: true, shares: true } },
        },
      }),
      prisma.notebook.findMany({
        where: { ownerId: userId, isTrashed: false, isFavorite: true },
        orderBy: { lastEditedAt: 'desc' },
        take: 6,
        include: {
          owner: { select: { id: true, name: true, email: true, avatar: true } },
          _count: { select: { pages: true, shares: true } },
        },
      }),
      prisma.notebookShare.findMany({
        where: { userId, notebook: { isTrashed: false } },
        orderBy: { updatedAt: 'desc' },
        take: 6,
        include: {
          notebook: {
            include: {
              owner: { select: { id: true, name: true, email: true, avatar: true } },
              _count: { select: { pages: true, shares: true } },
            },
          },
        },
      }),
      prisma.document.findMany({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
        take: 5,
        select: {
          id: true,
          uuid: true,
          title: true,
          mimeType: true,
          pageCount: true,
          status: true,
          fileUrl: true,
          notebookId: true,
          updatedAt: true,
        },
      }),
      prisma.aiConversation.findMany({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
        take: 4,
        select: {
          id: true,
          uuid: true,
          title: true,
          notebookId: true,
          updatedAt: true,
          _count: { select: { messages: true } },
        },
      }),
      prisma.researchSession.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 4,
        select: { id: true, uuid: true, query: true, status: true, createdAt: true },
      }),
      prisma.automation.findMany({
        where: { userId, status: 'ACTIVE' },
        orderBy: { nextRunAt: 'asc' },
        take: 5,
        select: {
          id: true,
          uuid: true,
          name: true,
          frequency: true,
          timeOfDay: true,
          status: true,
          nextRunAt: true,
        },
      }),
      prisma.task.findMany({
        where: { userId, status: { not: 'DONE' } },
        orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
        take: 6,
        select: {
          id: true,
          uuid: true,
          title: true,
          priority: true,
          status: true,
          dueDate: true,
        },
      }),
      prisma.notebook.count({ where: { ownerId: userId, isTrashed: false } }),
      prisma.page.count({ where: { notebook: { ownerId: userId, isTrashed: false } } }),
    ]);

    const result = {
      stats: {
        totalNotebooks,
        totalPages,
        sharedCount: sharedShares.length,
        activeAutomations: upcomingAutomations.length,
        pendingTasks: upcomingTasks.length,
      },
      recentNotebooks,
      favoriteNotebooks,
      sharedNotebooks: sharedShares.map((s) => ({
        ...s.notebook,
        sharedPermission: s.permission,
      })),
      recentDocuments,
      recentAiConversations,
      recentResearch,
      upcomingAutomations,
      upcomingTasks,
    };

    return cacheService.set(cacheKey, result, 15_000);
  }

  async list(
    userId: number,
    query: {
      view: 'all' | 'recent' | 'favorites' | 'shared' | 'archived' | 'trashed';
      folderId?: string;
      search?: string;
      sortBy: 'lastEditedAt' | 'createdAt' | 'title' | 'sortOrder';
      sortOrder: 'asc' | 'desc';
      page: number;
      limit: number;
    }
  ) {
    const skip = (query.page - 1) * query.limit;

    if (query.view === 'shared') {
      const where: Prisma.NotebookShareWhereInput = {
        userId,
        notebook: {
          isTrashed: false,
          ...(query.search
            ? {
                OR: [
                  { title: { contains: query.search, mode: 'insensitive' } },
                  { description: { contains: query.search, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
      };

      const [shares, total] = await Promise.all([
        prisma.notebookShare.findMany({
          where,
          skip,
          take: query.limit,
          orderBy: { updatedAt: 'desc' },
          include: {
            notebook: {
              include: {
                owner: { select: { id: true, name: true, email: true, avatar: true } },
                folder: true,
                _count: { select: { pages: true, shares: true } },
              },
            },
          },
        }),
        prisma.notebookShare.count({ where }),
      ]);

      return {
        data: shares.map((s) => ({
          ...s.notebook,
          sharedPermission: s.permission,
        })),
        meta: calculateMeta(query.page, query.limit, total),
      };
    }

    const where: Prisma.NotebookWhereInput = {
      ownerId: userId,
      ...(query.view === 'trashed'
        ? { isTrashed: true }
        : query.view === 'archived'
          ? { isTrashed: false, isArchived: true }
          : query.view === 'favorites'
            ? { isTrashed: false, isFavorite: true }
            : { isTrashed: false, isArchived: false }),
      ...(query.folderId ? { folderId: Number(query.folderId) } : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' } },
              { description: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const orderBy: Prisma.NotebookOrderByWithRelationInput =
      query.view === 'recent' ? { lastEditedAt: 'desc' } : { [query.sortBy]: query.sortOrder };

    const [notebooks, total] = await Promise.all([
      prisma.notebook.findMany({
        where,
        skip,
        take: query.limit,
        orderBy,
        include: {
          owner: { select: { id: true, name: true, email: true, avatar: true } },
          folder: true,
          _count: { select: { pages: true, shares: true } },
        },
      }),
      prisma.notebook.count({ where }),
    ]);

    return {
      data: notebooks,
      meta: calculateMeta(query.page, query.limit, total),
    };
  }

  async create(
    userId: number,
    data: {
      title: string;
      description?: string;
      folderId?: number | null;
      coverImage?: string | null;
      coverColor?: string;
      icon?: string;
      pageSize?: string;
      defaultTemplateId?: string;
      defaultPaperBg?: string;
      theme?: string;
    }
  ) {
    if (data.folderId) {
      const folder = await prisma.folder.findFirst({ where: { id: data.folderId, userId } });
      if (!folder) throw AppError.notFound('Folder not found');
    }

    await templatesService.ensureSystemTemplates();
    const templateSlug = data.defaultTemplateId ?? 'blank';
    const template = await prisma.pageTemplate.findFirst({
      where: {
        OR: [{ slug: templateSlug }, { uuid: templateSlug }],
      },
    });

    const notebook = await prisma.notebook.create({
      data: {
        ownerId: userId,
        folderId: data.folderId ?? null,
        title: data.title,
        description: data.description,
        coverImage: data.coverImage ?? null,
        coverColor: data.coverColor ?? '#2B4C7E',
        icon: data.icon ?? 'book-open',
        pageSize: data.pageSize ?? 'A4',
        defaultTemplateId: template?.slug ?? templateSlug,
        defaultPaperBg: data.defaultPaperBg ?? template?.paperBg ?? '#FAF8F4',
        theme: data.theme ?? 'classic',
        pages: {
          create: {
            title: 'Page 1',
            pageNumber: 1,
            sortOrder: 0,
            templateId: template?.slug ?? templateSlug,
            paperBackground: data.defaultPaperBg ?? template?.paperBg ?? '#FAF8F4',
            pageSize: data.pageSize ?? 'A4',
            richTextContent: (template?.defaultContent ?? {
              type: 'doc',
              content: [{ type: 'paragraph' }],
            }) as Prisma.InputJsonValue,
          },
        },
      },
      include: {
        owner: { select: { id: true, name: true, email: true, avatar: true } },
        folder: true,
        pages: { orderBy: { sortOrder: 'asc' } },
        _count: { select: { pages: true, shares: true } },
      },
    });

    await logActivity({
      userId,
      notebookId: notebook.id,
      action: 'notebook.created',
      entityType: 'notebook',
      entityId: String(notebook.id),
      metadata: { title: notebook.title },
    });

    cacheService.del(`dashboard:${userId}`);
    return notebook;
  }

  async getById(userId: number, idOrUuid: string) {
    const { notebook, permission } = await assertNotebookAccess(idOrUuid, userId, 'VIEWER');

    const full = await prisma.notebook.findUnique({
      where: { id: notebook.id },
      include: {
        owner: { select: { id: true, name: true, email: true, avatar: true } },
        folder: true,
        pages: { orderBy: { sortOrder: 'asc' } },
        shares: {
          include: {
            user: { select: { id: true, name: true, email: true, avatar: true } },
          },
        },
        _count: { select: { pages: true, shares: true, comments: true } },
      },
    });

    return { ...full, permission };
  }

  async update(userId: number, idOrUuid: string, data: Record<string, unknown>) {
    const { notebook } = await assertNotebookAccess(idOrUuid, userId, 'EDITOR');
    if (data.folderId && typeof data.folderId === 'number') {
      const folder = await prisma.folder.findFirst({ where: { id: data.folderId, userId } });
      if (!folder) throw AppError.notFound('Folder not found');
    }

    const updated = await prisma.notebook.update({
      where: { id: notebook.id },
      data: {
        ...(data as Prisma.NotebookUpdateInput),
        lastEditedAt: new Date(),
      },
      include: {
        owner: { select: { id: true, name: true, email: true, avatar: true } },
        folder: true,
        _count: { select: { pages: true, shares: true } },
      },
    });

    cacheService.del(`dashboard:${userId}`);
    return updated;
  }

  async updateCover(userId: number, idOrUuid: string, coverUrl: string) {
    const { notebook } = await assertNotebookAccess(idOrUuid, userId, 'EDITOR');
    const previousCover = notebook.coverImage;
    const updated = await prisma.notebook.update({
      where: { id: notebook.id },
      data: { coverImage: coverUrl, lastEditedAt: new Date() },
    });
    if (previousCover && previousCover.startsWith('/uploads/')) {
      await removeUploadByUrl(previousCover);
    }
    return updated;
  }

  async duplicate(userId: number, idOrUuid: string) {
    const { notebook } = await assertNotebookAccess(idOrUuid, userId, 'VIEWER');
    const pages = await prisma.page.findMany({
      where: { notebookId: notebook.id },
      orderBy: { sortOrder: 'asc' },
    });

    const copy = await prisma.notebook.create({
      data: {
        ownerId: userId,
        folderId: notebook.ownerId === userId ? notebook.folderId : null,
        title: `${notebook.title} (Copy)`,
        description: notebook.description,
        coverImage: notebook.coverImage,
        coverColor: notebook.coverColor,
        icon: notebook.icon,
        pageSize: notebook.pageSize,
        defaultTemplateId: notebook.defaultTemplateId,
        defaultPaperBg: notebook.defaultPaperBg,
        theme: notebook.theme,
        pages: {
          create: pages.map((page) => ({
            title: page.title,
            pageNumber: page.pageNumber,
            sortOrder: page.sortOrder,
            templateId: page.templateId,
            paperBackground: page.paperBackground,
            pageSize: page.pageSize,
            orientation: page.orientation,
            richTextContent: page.richTextContent as Prisma.InputJsonValue,
            plainText: page.plainText,
            drawingData: page.drawingData as Prisma.InputJsonValue,
            stickyNotes: page.stickyNotes as Prisma.InputJsonValue,
            layers: page.layers as Prisma.InputJsonValue,
          })),
        },
      },
      include: {
        owner: { select: { id: true, name: true, email: true, avatar: true } },
        _count: { select: { pages: true, shares: true } },
      },
    });

    return copy;
  }

  async trash(userId: number, idOrUuid: string) {
    const { notebook } = await assertNotebookAccess(idOrUuid, userId, 'OWNER');
    cacheService.del(`dashboard:${userId}`);
    return prisma.notebook.update({
      where: { id: notebook.id },
      data: { isTrashed: true, trashedAt: new Date() },
    });
  }

  async restore(userId: number, idOrUuid: string) {
    const { notebook } = await assertNotebookAccess(idOrUuid, userId, 'OWNER');
    cacheService.del(`dashboard:${userId}`);
    return prisma.notebook.update({
      where: { id: notebook.id },
      data: { isTrashed: false, trashedAt: null },
    });
  }

  async permanentDelete(userId: number, idOrUuid: string) {
    const { notebook } = await assertNotebookAccess(idOrUuid, userId, 'OWNER');
    if (notebook.coverImage?.startsWith('/uploads/')) {
      await removeUploadByUrl(notebook.coverImage);
    }
    cacheService.del(`dashboard:${userId}`);
    await prisma.notebook.delete({ where: { id: notebook.id } });
  }

  async reorder(
    userId: number,
    items: Array<{ id: number; sortOrder: number; folderId?: number | null }>
  ) {
    await prisma.$transaction(
      items.map((item) =>
        prisma.notebook.updateMany({
          where: { id: item.id, ownerId: userId },
          data: {
            sortOrder: item.sortOrder,
            ...(item.folderId !== undefined ? { folderId: item.folderId } : {}),
          },
        })
      )
    );
  }
}

export const notebooksService = new NotebooksService();
