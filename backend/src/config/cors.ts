import { CorsOptions } from 'cors';
import { env } from './env';

const allowedOrigins = new Set(
  (env.CORS_ORIGINS ?? env.FRONTEND_URL)
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
);

export const corsConfig: CorsOptions = {
  origin: (origin, callback) => {
    // Requests without Origin are server-to-server, CLI, or same-origin requests.
    callback(null, !origin || allowedOrigins.has(origin));
  },
  credentials: env.AUTH_TOKEN_TRANSPORT !== 'body',
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Request-Id'],
  exposedHeaders: ['X-Request-Id', 'RateLimit', 'RateLimit-Policy'],
  maxAge: 86_400,
};
