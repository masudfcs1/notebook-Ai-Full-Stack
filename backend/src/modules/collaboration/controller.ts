import { Request, Response } from 'express';
import { SharePermission } from '@prisma/client';
import { catchAsync } from '@/utils/async';
import { sendSuccess } from '@/utils/response';
import { getAuthenticatedUserId } from '@/middlewares/auth.middleware';
import { HTTP_STATUS } from '@/constants';
import { collaborationService } from './service';

export class CollaborationController {
  listShares = catchAsync(async (req: Request, res: Response) => {
    const shares = await collaborationService.listShares(
      getAuthenticatedUserId(req),
      req.params.notebookId
    );
    return sendSuccess(res, 'Shares retrieved', shares);
  });

  createShare = catchAsync(async (req: Request, res: Response) => {
    const share = await collaborationService.createShare(
      getAuthenticatedUserId(req),
      req.params.notebookId,
      req.body as { email?: string; permission: SharePermission; isPublicLink: boolean }
    );
    return sendSuccess(res, 'Notebook shared', share, undefined, HTTP_STATUS.CREATED);
  });

  updateShare = catchAsync(async (req: Request, res: Response) => {
    const { permission } = req.body as { permission: SharePermission };
    const share = await collaborationService.updateShare(
      getAuthenticatedUserId(req),
      Number(req.params.shareId),
      permission
    );
    return sendSuccess(res, 'Share permission updated', share);
  });

  removeShare = catchAsync(async (req: Request, res: Response) => {
    await collaborationService.removeShare(getAuthenticatedUserId(req), Number(req.params.shareId));
    return sendSuccess(res, 'Access revoked');
  });

  resolveToken = catchAsync(async (req: Request, res: Response) => {
    const data = await collaborationService.resolveShareToken(req.userId, req.params.token);
    return sendSuccess(res, 'Shared notebook retrieved', data);
  });

  listComments = catchAsync(async (req: Request, res: Response) => {
    const comments = await collaborationService.listComments(
      getAuthenticatedUserId(req),
      req.params.notebookId
    );
    return sendSuccess(res, 'Comments retrieved', comments);
  });

  createComment = catchAsync(async (req: Request, res: Response) => {
    const comment = await collaborationService.createComment(
      getAuthenticatedUserId(req),
      req.params.notebookId,
      req.body as {
        pageId?: number;
        content: string;
        mentions: string[];
        position: Record<string, unknown>;
      }
    );
    return sendSuccess(res, 'Comment added', comment, undefined, HTTP_STATUS.CREATED);
  });

  updateComment = catchAsync(async (req: Request, res: Response) => {
    const comment = await collaborationService.updateComment(
      getAuthenticatedUserId(req),
      Number(req.params.commentId),
      req.body as { content?: string; resolved?: boolean }
    );
    return sendSuccess(res, 'Comment updated', comment);
  });

  deleteComment = catchAsync(async (req: Request, res: Response) => {
    await collaborationService.deleteComment(
      getAuthenticatedUserId(req),
      Number(req.params.commentId)
    );
    return sendSuccess(res, 'Comment deleted');
  });

  listActivity = catchAsync(async (req: Request, res: Response) => {
    const activity = await collaborationService.listActivity(
      getAuthenticatedUserId(req),
      req.params.notebookId
    );
    return sendSuccess(res, 'Activity retrieved', activity);
  });
}

export const collaborationController = new CollaborationController();
