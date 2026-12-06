import rateLimit from 'express-rate-limit';
import { env } from '@/config';
import { HTTP_STATUS, MESSAGES } from '@/constants';

const limiter = (options: {
  windowMs: number;
  max: number;
  message: string;
  skipSuccessfulRequests?: boolean;
}) =>
  rateLimit({
    ...options,
    message: { success: false, message: options.message },
    statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
  });

export const rateLimiter = limiter({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.RATE_LIMIT_MAX,
  message: MESSAGES.RATE_LIMIT_EXCEEDED,
});

export const authRateLimiter = limiter({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.AUTH_RATE_LIMIT_MAX,
  message: MESSAGES.RATE_LIMIT_EXCEEDED,
});

export const loginRateLimiter = limiter({
  windowMs: env.LOGIN_RATE_LIMIT_WINDOW_MS,
  max: env.LOGIN_RATE_LIMIT_MAX,
  message: 'Too many login attempts, please try again later',
  skipSuccessfulRequests: true,
});

export const passwordResetRateLimiter = limiter({
  windowMs: env.PASSWORD_RESET_RATE_LIMIT_WINDOW_MS,
  max: env.PASSWORD_RESET_RATE_LIMIT_MAX,
  message: 'Too many password reset requests, please try again later',
});

export const otpRateLimiter = limiter({
  windowMs: env.OTP_RATE_LIMIT_WINDOW_MS,
  max: env.OTP_RATE_LIMIT_MAX,
  message: 'Too many OTP requests, please try again later',
});
