import { prisma } from '@/database';
import { AppError } from '@/helpers/error.helper';

export class FoldersService {
  async list(userId: number) {
    return prisma.folder.findMany({
      where: { userId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      include: {
        _count: { select: { notebooks: true } },
      },
    });
  }

  async create(
    userId: number,
    data: { name: string; color?: string; icon?: string; parentId?: number | null }
  ) {
    if (data.parentId) {
      const parent = await prisma.folder.findFirst({
        where: { id: data.parentId, userId },
      });
      if (!parent) throw AppError.notFound('Parent folder not found');
    }

    return prisma.folder.create({
      data: {
        userId,
        name: data.name,
        color: data.color ?? '#6366F1',
        icon: data.icon ?? 'folder',
        parentId: data.parentId ?? null,
      },
      include: { _count: { select: { notebooks: true } } },
    });
  }

  async update(
    userId: number,
    folderId: number,
    data: {
      name?: string;
      color?: string;
      icon?: string;
      parentId?: number | null;
      sortOrder?: number;
    }
  ) {
    const folder = await prisma.folder.findFirst({ where: { id: folderId, userId } });
    if (!folder) throw AppError.notFound('Folder not found');
    if (data.parentId === folderId) {
      throw AppError.badRequest('A folder cannot be its own parent');
    }

    return prisma.folder.update({
      where: { id: folderId },
      data,
      include: { _count: { select: { notebooks: true } } },
    });
  }

  async remove(userId: number, folderId: number) {
    const folder = await prisma.folder.findFirst({ where: { id: folderId, userId } });
    if (!folder) throw AppError.notFound('Folder not found');
    await prisma.folder.delete({ where: { id: folderId } });
  }
}

export const foldersService = new FoldersService();
