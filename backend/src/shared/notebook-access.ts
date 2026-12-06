import { Prisma, SharePermission } from '@prisma/client';
import { prisma } from '@/database';
import { AppError } from '@/helpers/error.helper';
import { realtimeService } from './realtime.service';

const PERMISSION_RANK: Record<SharePermission, number> = {
  VIEWER: 1,
  COMMENTER: 2,
  EDITOR: 3,
  OWNER: 4,
};

export const parseIdOrUuid = (raw: string): { id?: number; uuid?: string } => {
  if (/^\d+$/.test(raw)) {
    return { id: Number(raw) };
  }
  return { uuid: raw };
};

export const assertNotebookAccess = async (
  notebookIdOrUuid: string | number,
  userId: number,
  minPermission: SharePermission = 'VIEWER'
) => {
  const where =
    typeof notebookIdOrUuid === 'number'
      ? { id: notebookIdOrUuid }
      : parseIdOrUuid(notebookIdOrUuid);

  const notebook = await prisma.notebook.findFirst({
    where: {
      ...where,
    },
    include: {
      owner: {
        select: { id: true, name: true, email: true, avatar: true },
      },
      shares: {
        where: { userId },
        select: { permission: true },
      },
    },
  });

  if (!notebook) {
    throw AppError.notFound('Notebook not found');
  }

  let effectivePermission: SharePermission | null = null;
  if (notebook.ownerId === userId) {
    effectivePermission = 'OWNER';
  } else if (notebook.shares.length > 0) {
    effectivePermission = notebook.shares.reduce<SharePermission>(
      (best, share) =>
        PERMISSION_RANK[share.permission] > PERMISSION_RANK[best] ? share.permission : best,
      'VIEWER'
    );
  }

  if (
    !effectivePermission ||
    PERMISSION_RANK[effectivePermission] < PERMISSION_RANK[minPermission]
  ) {
    throw AppError.forbidden('You do not have permission to access this notebook');
  }

  return { notebook, permission: effectivePermission };
};

export const logActivity = async (params: {
  userId?: number;
  notebookId?: number;
  action: string;
  entityType: string;
  entityId?: string;
  metadata?: Prisma.InputJsonValue;
}): Promise<void> => {
  try {
    await prisma.activityLog.create({
      data: {
        userId: params.userId,
        notebookId: params.notebookId,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        metadata: params.metadata ?? {},
      },
    });
  } catch {
    // Non-blocking activity log
  }
};

export const notifyUser = async (params: {
  userId: number;
  type: string;
  title: string;
  message: string;
  link?: string;
  metadata?: Prisma.InputJsonValue;
}) => {
  const notification = await prisma.notification.create({
    data: {
      userId: params.userId,
      type: params.type,
      title: params.title,
      message: params.message,
      link: params.link,
      metadata: params.metadata ?? {},
    },
  });

  realtimeService.sendToUser(params.userId, {
    type: 'notification:new',
    notification,
  });

  return notification;
};
