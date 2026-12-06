import { Request, Response } from 'express';
import { catchAsync } from '@/utils/async';
import { sendSuccess } from '@/utils/response';
import { getAuthenticatedUserId } from '@/middlewares/auth.middleware';
import { HTTP_STATUS } from '@/constants';
import { pagesService } from './service';

export class PagesController {
  listByNotebook = catchAsync(async (req: Request, res: Response) => {
    const pages = await pagesService.listByNotebook(
      getAuthenticatedUserId(req),
      req.params.notebookId
    );
    return sendSuccess(res, 'Pages retrieved', pages);
  });

  create = catchAsync(async (req: Request, res: Response) => {
    const page = await pagesService.create(
      getAuthenticatedUserId(req),
      req.params.notebookId,
      req.body as Parameters<typeof pagesService.create>[2]
    );
    return sendSuccess(res, 'Page created', page, undefined, HTTP_STATUS.CREATED);
  });

  getById = catchAsync(async (req: Request, res: Response) => {
    const page = await pagesService.getById(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Page retrieved', page);
  });

  update = catchAsync(async (req: Request, res: Response) => {
    const page = await pagesService.update(
      getAuthenticatedUserId(req),
      req.params.id,
      req.body as Parameters<typeof pagesService.update>[2]
    );
    return sendSuccess(res, 'Page saved', page);
  });

  duplicate = catchAsync(async (req: Request, res: Response) => {
    const page = await pagesService.duplicate(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Page duplicated', page, undefined, HTTP_STATUS.CREATED);
  });

  reorder = catchAsync(async (req: Request, res: Response) => {
    const { pageIds } = req.body as { pageIds: number[] };
    const pages = await pagesService.reorder(
      getAuthenticatedUserId(req),
      req.params.notebookId,
      pageIds
    );
    return sendSuccess(res, 'Pages reordered', pages);
  });

  remove = catchAsync(async (req: Request, res: Response) => {
    await pagesService.remove(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Page deleted');
  });

  uploadAsset = catchAsync(async (req: Request, res: Response) => {
    if (!req.file) {
      return res.status(HTTP_STATUS.BAD_REQUEST).json({
        success: false,
        message: 'No image uploaded',
      });
    }
    return await Promise.resolve(
      sendSuccess(
        res,
        'Image uploaded',
        { url: `/uploads/image/${req.file.filename}` },
        undefined,
        HTTP_STATUS.CREATED
      )
    );
  });
}

export const pagesController = new PagesController();
