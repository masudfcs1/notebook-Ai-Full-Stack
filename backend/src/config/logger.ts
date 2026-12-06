import { env } from './env';

export const loggerConfig = {
  level: env.LOG_LEVEL ?? (env.NODE_ENV === 'production' ? 'info' : 'debug'),
  prettyPrint: env.NODE_ENV !== 'production',
  redact: [
    'req.headers.authorization',
    'req.headers.cookie',
    'req.body.password',
    'req.body.confirmPassword',
    'req.body.currentPassword',
    'req.body.newPassword',
    'req.body.token',
    'req.body.refreshToken',
    'req.body.otp',
    '*.token',
    '*.refreshToken',
    '*.otp',
  ],
  serializers: {
    req: (req: {
      method?: string;
      url?: string;
      headers?: Record<string, string>;
      body?: unknown;
    }) => ({
      method: req.method,
      url: req.url,
      headers: {
        'content-type': req.headers?.['content-type'],
        'user-agent': req.headers?.['user-agent'],
        'x-request-id': req.headers?.['x-request-id'],
      },
    }),
    res: (res: { statusCode: number }) => ({
      statusCode: res.statusCode,
    }),
  },
};
