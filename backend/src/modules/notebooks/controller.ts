import { Request, Response } from 'express';
import { catchAsync } from '@/utils/async';
import { sendSuccess } from '@/utils/response';
import { getAuthenticatedUserId } from '@/middlewares/auth.middleware';
import { HTTP_STATUS } from '@/constants';
import { notebooksService } from './service';

export class NotebooksController {
  dashboard = catchAsync(async (req: Request, res: Response) => {
    const data = await notebooksService.getDashboard(getAuthenticatedUserId(req));
    return sendSuccess(res, 'Dashboard retrieved', data);
  });

  list = catchAsync(async (req: Request, res: Response) => {
    const result = await notebooksService.list(
      getAuthenticatedUserId(req),
      req.query as unknown as Parameters<typeof notebooksService.list>[1]
    );
    return sendSuccess(res, 'Notebooks retrieved', result.data, result.meta);
  });

  create = catchAsync(async (req: Request, res: Response) => {
    const notebook = await notebooksService.create(
      getAuthenticatedUserId(req),
      req.body as Parameters<typeof notebooksService.create>[1]
    );
    return sendSuccess(res, 'Notebook created', notebook, undefined, HTTP_STATUS.CREATED);
  });

  getById = catchAsync(async (req: Request, res: Response) => {
    const notebook = await notebooksService.getById(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Notebook retrieved', notebook);
  });

  update = catchAsync(async (req: Request, res: Response) => {
    const notebook = await notebooksService.update(
      getAuthenticatedUserId(req),
      req.params.id,
      req.body as Record<string, unknown>
    );
    return sendSuccess(res, 'Notebook updated', notebook);
  });

  uploadCover = catchAsync(async (req: Request, res: Response) => {
    if (!req.file) {
      return res.status(HTTP_STATUS.BAD_REQUEST).json({
        success: false,
        message: 'No cover image uploaded',
      });
    }
    const coverUrl = `/uploads/image/${req.file.filename}`;
    const notebook = await notebooksService.updateCover(
      getAuthenticatedUserId(req),
      req.params.id,
      coverUrl
    );
    return sendSuccess(res, 'Notebook cover updated', notebook);
  });

  duplicate = catchAsync(async (req: Request, res: Response) => {
    const notebook = await notebooksService.duplicate(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Notebook duplicated', notebook, undefined, HTTP_STATUS.CREATED);
  });

  trash = catchAsync(async (req: Request, res: Response) => {
    const notebook = await notebooksService.trash(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Notebook moved to trash', notebook);
  });

  restore = catchAsync(async (req: Request, res: Response) => {
    const notebook = await notebooksService.restore(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Notebook restored', notebook);
  });

  remove = catchAsync(async (req: Request, res: Response) => {
    await notebooksService.permanentDelete(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Notebook permanently deleted');
  });

  reorder = catchAsync(async (req: Request, res: Response) => {
    const body = req.body as {
      items: Array<{ id: number; sortOrder: number; folderId?: number | null }>;
    };
    await notebooksService.reorder(getAuthenticatedUserId(req), body.items);
    return sendSuccess(res, 'Notebooks reordered');
  });
}

export const notebooksController = new NotebooksController();
