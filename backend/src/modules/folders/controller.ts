import { Request, Response } from 'express';
import { catchAsync } from '@/utils/async';
import { sendSuccess } from '@/utils/response';
import { getAuthenticatedUserId } from '@/middlewares/auth.middleware';
import { HTTP_STATUS } from '@/constants';
import { foldersService } from './service';

export class FoldersController {
  list = catchAsync(async (req: Request, res: Response) => {
    const folders = await foldersService.list(getAuthenticatedUserId(req));
    return sendSuccess(res, 'Folders retrieved', folders);
  });

  create = catchAsync(async (req: Request, res: Response) => {
    const folder = await foldersService.create(
      getAuthenticatedUserId(req),
      req.body as { name: string; color?: string; icon?: string; parentId?: number | null }
    );
    return sendSuccess(res, 'Folder created', folder, undefined, HTTP_STATUS.CREATED);
  });

  update = catchAsync(async (req: Request, res: Response) => {
    const folder = await foldersService.update(
      getAuthenticatedUserId(req),
      Number(req.params.id),
      req.body as {
        name?: string;
        color?: string;
        icon?: string;
        parentId?: number | null;
        sortOrder?: number;
      }
    );
    return sendSuccess(res, 'Folder updated', folder);
  });

  remove = catchAsync(async (req: Request, res: Response) => {
    await foldersService.remove(getAuthenticatedUserId(req), Number(req.params.id));
    return sendSuccess(res, 'Folder deleted');
  });
}

export const foldersController = new FoldersController();
