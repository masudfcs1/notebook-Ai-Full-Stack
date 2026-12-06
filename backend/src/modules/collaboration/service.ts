import { Prisma, SharePermission } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { prisma } from '@/database';
import { AppError } from '@/helpers/error.helper';
import { assertNotebookAccess, logActivity, notifyUser } from '@/shared/notebook-access';
import { realtimeService } from '@/shared/realtime.service';

export class CollaborationService {
  async listShares(userId: number, notebookIdOrUuid: string) {
    const { notebook } = await assertNotebookAccess(notebookIdOrUuid, userId, 'VIEWER');
    return prisma.notebookShare.findMany({
      where: { notebookId: notebook.id },
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, name: true, email: true, avatar: true } },
        createdBy: { select: { id: true, name: true, email: true } },
      },
    });
  }

  async createShare(
    userId: number,
    notebookIdOrUuid: string,
    data: { email?: string; permission: SharePermission; isPublicLink: boolean }
  ) {
    const { notebook } = await assertNotebookAccess(notebookIdOrUuid, userId, 'OWNER');

    if (!data.email && !data.isPublicLink) {
      throw AppError.badRequest('Provide an email address or enable shareable link');
    }

    let targetUserId: number | null = null;
    if (data.email) {
      const normalized = data.email.trim().toLowerCase();
      const targetUser = await prisma.user.findUnique({
        where: { email: normalized },
        select: { id: true, email: true, name: true },
      });

      if (targetUser) {
        if (targetUser.id === notebook.ownerId) {
          throw AppError.badRequest('Owner already has full access to this notebook');
        }
        targetUserId = targetUser.id;
        const existing = await prisma.notebookShare.findFirst({
          where: { notebookId: notebook.id, userId: targetUser.id },
        });
        if (existing) {
          return prisma.notebookShare.update({
            where: { id: existing.id },
            data: { permission: data.permission },
            include: { user: { select: { id: true, name: true, email: true, avatar: true } } },
          });
        }
      }
    }

    const shareToken = data.isPublicLink || !targetUserId ? uuidv4().replace(/-/g, '') : null;

    const share = await prisma.notebookShare.create({
      data: {
        notebookId: notebook.id,
        userId: targetUserId,
        invitedEmail: data.email?.trim().toLowerCase() ?? null,
        permission: data.permission,
        shareToken,
        isPublicLink: data.isPublicLink,
        createdById: userId,
      },
      include: {
        user: { select: { id: true, name: true, email: true, avatar: true } },
      },
    });

    if (targetUserId) {
      await notifyUser({
        userId: targetUserId,
        type: 'collaboration.invite',
        title: `Shared notebook: ${notebook.title}`,
        message: `You were invited as ${data.permission.toLowerCase()} on "${notebook.title}".`,
        link: `/notebooks/${notebook.id}`,
        metadata: { notebookId: notebook.id, permission: data.permission },
      });
    }

    await logActivity({
      userId,
      notebookId: notebook.id,
      action: 'collaboration.shared',
      entityType: 'notebook_share',
      entityId: String(share.id),
      metadata: { email: data.email ?? null, permission: data.permission },
    });

    return share;
  }

  async updateShare(userId: number, shareId: number, permission: SharePermission) {
    const share = await prisma.notebookShare.findUnique({ where: { id: shareId } });
    if (!share) throw AppError.notFound('Share entry not found');
    await assertNotebookAccess(share.notebookId, userId, 'OWNER');

    return prisma.notebookShare.update({
      where: { id: shareId },
      data: { permission },
      include: { user: { select: { id: true, name: true, email: true, avatar: true } } },
    });
  }

  async removeShare(userId: number, shareId: number) {
    const share = await prisma.notebookShare.findUnique({ where: { id: shareId } });
    if (!share) throw AppError.notFound('Share entry not found');
    await assertNotebookAccess(share.notebookId, userId, 'OWNER');

    await prisma.notebookShare.delete({ where: { id: shareId } });
  }

  async resolveShareToken(userId: number | undefined, token: string) {
    const share = await prisma.notebookShare.findUnique({
      where: { shareToken: token },
      include: {
        notebook: {
          include: {
            owner: { select: { id: true, name: true, email: true, avatar: true } },
            pages: { orderBy: { sortOrder: 'asc' } },
          },
        },
      },
    });

    if (!share) throw AppError.notFound('Share link is invalid or has been revoked');
    if (!share.isPublicLink && !userId) {
      throw AppError.unauthorized('Sign in to access this shared notebook');
    }

    // If an authenticated user opens an email/invite token, bind share to their account
    if (userId && !share.userId && share.notebook.ownerId !== userId && !share.isPublicLink) {
      await prisma.notebookShare.update({
        where: { id: share.id },
        data: { userId },
      });
    }

    return {
      notebook: share.notebook,
      permission: share.permission,
      isPublicLink: share.isPublicLink,
    };
  }

  async listComments(userId: number, notebookIdOrUuid: string) {
    const { notebook } = await assertNotebookAccess(notebookIdOrUuid, userId, 'VIEWER');
    return prisma.notebookComment.findMany({
      where: { notebookId: notebook.id },
      orderBy: { createdAt: 'desc' },
      include: {
        author: { select: { id: true, name: true, email: true, avatar: true } },
        resolvedBy: { select: { id: true, name: true, email: true } },
      },
    });
  }

  async createComment(
    userId: number,
    notebookIdOrUuid: string,
    data: {
      pageId?: number;
      content: string;
      mentions: string[];
      position: Record<string, unknown>;
    }
  ) {
    const { notebook } = await assertNotebookAccess(notebookIdOrUuid, userId, 'COMMENTER');

    const comment = await prisma.notebookComment.create({
      data: {
        notebookId: notebook.id,
        pageId: data.pageId ?? null,
        authorId: userId,
        content: data.content,
        mentions: data.mentions as Prisma.InputJsonValue,
        position: data.position as Prisma.InputJsonValue,
      },
      include: {
        author: { select: { id: true, name: true, email: true, avatar: true } },
      },
    });

    // Notify notebook owner if commenter isn't the owner
    if (notebook.ownerId !== userId) {
      await notifyUser({
        userId: notebook.ownerId,
        type: 'collaboration.comment',
        title: `New comment on ${notebook.title}`,
        message: data.content.slice(0, 140),
        link: `/notebooks/${notebook.id}`,
        metadata: { notebookId: notebook.id, commentId: comment.id },
      });
    }

    // Notify mentioned users by email or username
    if (data.mentions.length > 0) {
      const mentionedUsers = await prisma.user.findMany({
        where: {
          OR: [{ email: { in: data.mentions } }, { username: { in: data.mentions } }],
        },
        select: { id: true },
      });
      for (const mu of mentionedUsers) {
        if (mu.id !== userId) {
          await notifyUser({
            userId: mu.id,
            type: 'collaboration.mention',
            title: `Mentioned in ${notebook.title}`,
            message: data.content.slice(0, 140),
            link: `/notebooks/${notebook.id}`,
          });
        }
      }
    }

    await logActivity({
      userId,
      notebookId: notebook.id,
      action: 'comment.created',
      entityType: 'comment',
      entityId: String(comment.id),
    });

    realtimeService.broadcastToNotebook(notebook.id, {
      type: 'comment:created',
      notebookId: notebook.id,
      comment,
    });

    return comment;
  }

  async updateComment(
    userId: number,
    commentId: number,
    data: { content?: string; resolved?: boolean }
  ) {
    const comment = await prisma.notebookComment.findUnique({ where: { id: commentId } });
    if (!comment) throw AppError.notFound('Comment not found');
    await assertNotebookAccess(comment.notebookId, userId, 'COMMENTER');

    const updated = await prisma.notebookComment.update({
      where: { id: commentId },
      data: {
        ...(data.content !== undefined && comment.authorId === userId
          ? { content: data.content }
          : {}),
        ...(data.resolved !== undefined
          ? {
              resolved: data.resolved,
              resolvedById: data.resolved ? userId : null,
              resolvedAt: data.resolved ? new Date() : null,
            }
          : {}),
      },
      include: {
        author: { select: { id: true, name: true, email: true, avatar: true } },
        resolvedBy: { select: { id: true, name: true, email: true } },
      },
    });

    realtimeService.broadcastToNotebook(comment.notebookId, {
      type: 'comment:updated',
      notebookId: comment.notebookId,
      comment: updated,
    });

    return updated;
  }

  async deleteComment(userId: number, commentId: number) {
    const comment = await prisma.notebookComment.findUnique({ where: { id: commentId } });
    if (!comment) throw AppError.notFound('Comment not found');
    const { permission } = await assertNotebookAccess(comment.notebookId, userId, 'VIEWER');
    if (comment.authorId !== userId && permission !== 'OWNER') {
      throw AppError.forbidden('You can only delete your own comments');
    }
    await prisma.notebookComment.delete({ where: { id: commentId } });
  }

  async listActivity(userId: number, notebookIdOrUuid: string) {
    const { notebook } = await assertNotebookAccess(notebookIdOrUuid, userId, 'VIEWER');
    return prisma.activityLog.findMany({
      where: { notebookId: notebook.id },
      orderBy: { createdAt: 'desc' },
      take: 40,
      include: {
        user: { select: { id: true, name: true, email: true, avatar: true } },
      },
    });
  }
}

export const collaborationService = new CollaborationService();
