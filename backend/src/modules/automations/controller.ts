import { Request, Response } from 'express';
import { catchAsync } from '@/utils/async';
import { sendSuccess } from '@/utils/response';
import { getAuthenticatedUserId } from '@/middlewares/auth.middleware';
import { HTTP_STATUS } from '@/constants';
import { automationsService } from './service';

export class AutomationsController {
  list = catchAsync(async (req: Request, res: Response) => {
    const items = await automationsService.list(getAuthenticatedUserId(req));
    return sendSuccess(res, 'Automations retrieved', items);
  });

  getById = catchAsync(async (req: Request, res: Response) => {
    const item = await automationsService.getById(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Automation retrieved', item);
  });

  create = catchAsync(async (req: Request, res: Response) => {
    const item = await automationsService.create(
      getAuthenticatedUserId(req),
      req.body as Parameters<typeof automationsService.create>[1]
    );
    return sendSuccess(res, 'Automation created', item, undefined, HTTP_STATUS.CREATED);
  });

  update = catchAsync(async (req: Request, res: Response) => {
    const item = await automationsService.update(
      getAuthenticatedUserId(req),
      req.params.id,
      req.body as Record<string, unknown>
    );
    return sendSuccess(res, 'Automation updated', item);
  });

  toggle = catchAsync(async (req: Request, res: Response) => {
    const item = await automationsService.toggle(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Automation status toggled', item);
  });

  duplicate = catchAsync(async (req: Request, res: Response) => {
    const item = await automationsService.duplicate(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Automation duplicated', item, undefined, HTTP_STATUS.CREATED);
  });

  runNow = catchAsync(async (req: Request, res: Response) => {
    const run = await automationsService.runNow(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Automation run completed', run);
  });

  listRuns = catchAsync(async (req: Request, res: Response) => {
    const runs = await automationsService.listRuns(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Automation runs retrieved', runs);
  });

  remove = catchAsync(async (req: Request, res: Response) => {
    await automationsService.remove(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Automation deleted');
  });
}

export const automationsController = new AutomationsController();
