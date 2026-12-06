import { Request, Response } from 'express';
import { catchAsync } from '@/utils/async';
import { sendSuccess } from '@/utils/response';
import { getAuthenticatedUserId } from '@/middlewares/auth.middleware';
import { HTTP_STATUS } from '@/constants';
import { researchService } from './service';

export class ResearchController {
  list = catchAsync(async (req: Request, res: Response) => {
    const query = req.query as { notebookId?: string };
    const sessions = await researchService.list(getAuthenticatedUserId(req), query.notebookId);
    return sendSuccess(res, 'Research sessions retrieved', sessions);
  });

  getById = catchAsync(async (req: Request, res: Response) => {
    const session = await researchService.getById(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Research session retrieved', session);
  });

  start = catchAsync(async (req: Request, res: Response) => {
    const session = await researchService.start(
      getAuthenticatedUserId(req),
      req.body as { query: string; notebookId?: number | null; focus: string }
    );
    return sendSuccess(res, 'Research completed', session, undefined, HTTP_STATUS.CREATED);
  });

  followUp = catchAsync(async (req: Request, res: Response) => {
    const { question } = req.body as { question: string };
    const session = await researchService.followUp(
      getAuthenticatedUserId(req),
      req.params.id,
      question
    );
    return sendSuccess(res, 'Follow-up completed', session);
  });

  remove = catchAsync(async (req: Request, res: Response) => {
    await researchService.remove(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Research session deleted');
  });
}

export const researchController = new ResearchController();
