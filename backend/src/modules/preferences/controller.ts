import { Request, Response } from 'express';
import { catchAsync } from '@/utils/async';
import { sendSuccess } from '@/utils/response';
import { getAuthenticatedUserId } from '@/middlewares/auth.middleware';
import { preferencesService } from './service';
import { UpdatePreferencesInput } from './validation';

export class PreferencesController {
  get = catchAsync(async (req: Request, res: Response) => {
    const result = await preferencesService.getOrCreate(getAuthenticatedUserId(req));
    return sendSuccess(res, 'Preferences retrieved', result);
  });

  update = catchAsync(async (req: Request, res: Response) => {
    const body = req.body as UpdatePreferencesInput;
    const result = await preferencesService.update(getAuthenticatedUserId(req), body);
    return sendSuccess(res, 'Preferences updated', result);
  });

  revokeSession = catchAsync(async (req: Request, res: Response) => {
    await preferencesService.revokeSession(getAuthenticatedUserId(req), Number(req.params.id));
    return sendSuccess(res, 'Session revoked');
  });

  exportData = catchAsync(async (req: Request, res: Response) => {
    const data = await preferencesService.exportUserData(getAuthenticatedUserId(req));
    return sendSuccess(res, 'Account data exported', data);
  });
}

export const preferencesController = new PreferencesController();
