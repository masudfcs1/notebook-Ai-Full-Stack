import { Request, Response } from 'express';
import { catchAsync } from '@/utils/async';
import { sendSuccess } from '@/utils/response';
import { getAuthenticatedUserId } from '@/middlewares/auth.middleware';
import { HTTP_STATUS } from '@/constants';
import { templatesService } from './service';

export class TemplatesController {
  list = catchAsync(async (req: Request, res: Response) => {
    const query = req.query as { category?: string; search?: string };
    const templates = await templatesService.list(req.userId, query);
    return sendSuccess(res, 'Templates retrieved', templates);
  });

  create = catchAsync(async (req: Request, res: Response) => {
    const template = await templatesService.create(
      getAuthenticatedUserId(req),
      req.body as {
        name: string;
        category: string;
        description: string;
        paperBg: string;
        patternType: string;
        previewConfig: Record<string, unknown>;
        defaultContent?: Record<string, unknown>;
      }
    );
    return sendSuccess(res, 'Custom template saved', template, undefined, HTTP_STATUS.CREATED);
  });

  remove = catchAsync(async (req: Request, res: Response) => {
    await templatesService.remove(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Template deleted');
  });
}

export const templatesController = new TemplatesController();
