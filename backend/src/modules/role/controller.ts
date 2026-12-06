import { NextFunction, Request, Response } from 'express';
import { roleService } from './service';
import { sendSuccess } from '@/utils/response';

export class RoleController {
  getAll = (_req: Request, res: Response, _next: NextFunction): Response => {
    return sendSuccess(res, 'Roles retrieved successfully', roleService.getAllRoles());
  };
}

export const roleController = new RoleController();
