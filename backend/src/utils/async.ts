import { NextFunction, Request, RequestHandler, Response } from 'express';

export type AsyncRequestHandler = (
  req: Request,
  res: Response,
  next: NextFunction
) => Promise<unknown>;

export const catchAsync =
  (handler: AsyncRequestHandler): RequestHandler =>
  (req, res, next): void => {
    void handler(req, res, next).catch(next);
  };
