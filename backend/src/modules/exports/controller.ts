import { Request, Response } from 'express';
import { ExportFormat } from '@prisma/client';
import { catchAsync } from '@/utils/async';
import { sendSuccess } from '@/utils/response';
import { getAuthenticatedUserId } from '@/middlewares/auth.middleware';
import { HTTP_STATUS } from '@/constants';
import { exportsService } from './service';

export class ExportsController {
  list = catchAsync(async (req: Request, res: Response) => {
    const jobs = await exportsService.list(getAuthenticatedUserId(req));
    return sendSuccess(res, 'Exports retrieved', jobs);
  });

  getById = catchAsync(async (req: Request, res: Response) => {
    const job = await exportsService.getById(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Export retrieved', job);
  });

  create = catchAsync(async (req: Request, res: Response) => {
    const job = await exportsService.createExport(
      getAuthenticatedUserId(req),
      req.params.notebookId,
      req.body as {
        format: ExportFormat;
        pageSize: string;
        orientation: string;
        quality: string;
        pageIds?: number[];
        includeAnnotations: boolean;
        includeBackgrounds: boolean;
        includeImages: boolean;
        renderedImages?: Array<{ pageId: number; dataUrl: string }>;
      }
    );
    return sendSuccess(res, 'Export completed', job, undefined, HTTP_STATUS.CREATED);
  });
}

export const exportsController = new ExportsController();
