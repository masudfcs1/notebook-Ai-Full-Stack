import { NextFunction, Request, Response } from 'express';
import { userService } from './service';
import {
  CreateUserInput,
  GetUsersQuery,
  UpdateUserInput,
  UpdateUserRoleInput,
  UpdateUserStatusInput,
} from './validation';
import { catchAsync } from '@/utils/async';
import { removeUploadByUrl } from '@/utils/file';
import { sendSuccess } from '@/utils/response';
import { getAuthenticatedUser } from '@/middlewares/auth.middleware';
import { HTTP_STATUS, MESSAGES } from '@/constants';

export class UserController {
  getAll = catchAsync(async (req: Request, res: Response, _next: NextFunction) => {
    const result = await userService.findAll(
      req.query as unknown as GetUsersQuery,
      getAuthenticatedUser(req)
    );
    return sendSuccess(res, 'Users retrieved successfully', result.data, result.meta);
  });

  getById = catchAsync(async (req: Request, res: Response, _next: NextFunction) => {
    const user = await userService.findById(Number(req.params.id), getAuthenticatedUser(req));
    return sendSuccess(res, 'User retrieved successfully', user);
  });

  create = catchAsync(async (req: Request, res: Response, _next: NextFunction) => {
    const body = req.body as unknown as CreateUserInput;
    const user = await userService.create(body, getAuthenticatedUser(req));
    return sendSuccess(res, MESSAGES.USER_CREATED, user, undefined, HTTP_STATUS.CREATED);
  });

  update = catchAsync(async (req: Request, res: Response, _next: NextFunction) => {
    const body = req.body as unknown as UpdateUserInput;
    const user = await userService.update(Number(req.params.id), body, getAuthenticatedUser(req));
    return sendSuccess(res, MESSAGES.USER_UPDATED, user);
  });

  delete = catchAsync(async (req: Request, res: Response, _next: NextFunction) => {
    const result = await userService.delete(Number(req.params.id), getAuthenticatedUser(req));
    await removeUploadByUrl(result.previousAvatar);
    return sendSuccess(res, result.message);
  });

  updateStatus = catchAsync(async (req: Request, res: Response, _next: NextFunction) => {
    const { userId, status } = req.body as unknown as UpdateUserStatusInput;
    const user = await userService.updateStatus(userId, status, getAuthenticatedUser(req));
    return sendSuccess(res, MESSAGES.STATUS_UPDATED, user);
  });

  updateRole = catchAsync(async (req: Request, res: Response, _next: NextFunction) => {
    const { userId, role } = req.body as unknown as UpdateUserRoleInput;
    const user = await userService.updateRole(userId, role, getAuthenticatedUser(req));
    return sendSuccess(res, MESSAGES.ROLE_UPDATED, user);
  });
}

export const userController = new UserController();
