import path from 'path';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import { corsConfig, env } from '@/config';
import { prisma } from '@/database';
import {
  errorHandler,
  notFoundHandler,
  rateLimiter,
  requestIdMiddleware,
  requestLoggerMiddleware,
  sanitizeInput,
} from '@/middlewares';
import routes from '@/routes';
import { HTTP_STATUS } from '@/constants';
import { catchAsync } from '@/utils/async';

const app = express();

const trustProxy = /^\d+$/.test(env.TRUST_PROXY) ? Number(env.TRUST_PROXY) : false;

app.disable('x-powered-by');
app.set('trust proxy', trustProxy);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors(corsConfig));
app.use(compression());
app.use(express.json({ limit: env.REQUEST_BODY_LIMIT }));
app.use(express.urlencoded({ extended: true, limit: env.REQUEST_BODY_LIMIT }));
app.use(cookieParser(env.COOKIE_SECRET));
app.use(requestIdMiddleware);
app.use(requestLoggerMiddleware);
app.use(sanitizeInput);

const staticUploadOptions = {
  dotfiles: 'deny' as const,
  fallthrough: true,
  immutable: true,
  maxAge: '1y',
  setHeaders: (res: express.Response) => res.setHeader('X-Content-Type-Options', 'nosniff'),
};

app.use(
  '/uploads/image',
  express.static(path.resolve(process.cwd(), env.UPLOAD_PATH, 'image'), staticUploadOptions)
);
app.use(
  '/uploads/document',
  express.static(path.resolve(process.cwd(), env.UPLOAD_PATH, 'document'), staticUploadOptions)
);
app.use(
  '/uploads/audio',
  express.static(path.resolve(process.cwd(), env.UPLOAD_PATH, 'audio'), staticUploadOptions)
);
app.use(
  '/uploads/exports',
  express.static(path.resolve(process.cwd(), env.UPLOAD_PATH, 'exports'), staticUploadOptions)
);

app.get('/health', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, status: 'ok', timestamp: new Date().toISOString() });
});

app.get(
  '/ready',
  catchAsync(async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ success: true, status: 'ready', timestamp: new Date().toISOString() });
    } catch {
      res.status(HTTP_STATUS.SERVICE_UNAVAILABLE).json({
        success: false,
        status: 'not_ready',
        timestamp: new Date().toISOString(),
      });
    }
  })
);

app.use('/api', rateLimiter);
app.use('/api/v1', routes);
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
