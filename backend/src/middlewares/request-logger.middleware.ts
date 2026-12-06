import { NextFunction, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { logger } from '@/logger';

const validRequestId = /^[A-Za-z0-9_-]{1,100}$/;

export const requestIdMiddleware = (req: Request, res: Response, next: NextFunction): void => {
  const suppliedId = req.headers['x-request-id'];
  const requestId =
    typeof suppliedId === 'string' && validRequestId.test(suppliedId) ? suppliedId : uuidv4();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
};

export const requestLoggerMiddleware = (req: Request, res: Response, next: NextFunction): void => {
  const startedAt = process.hrtime.bigint();

  res.once('finish', () => {
    const responseTimeMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    logger.info({
      requestId: req.requestId,
      method: req.method,
      url: req.originalUrl,
      statusCode: res.statusCode,
      responseTimeMs: Number(responseTimeMs.toFixed(2)),
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
  });

  next();
};
