import { CookieOptions } from 'express';
import { env } from './env';

const secure = env.NODE_ENV === 'production';

export const sessionCookieOptions: CookieOptions = {
  httpOnly: true,
  signed: true,
  secure,
  sameSite: env.COOKIE_SAME_SITE,
  path: '/',
  ...(env.COOKIE_DOMAIN && { domain: env.COOKIE_DOMAIN }),
};

export const accessTokenCookieOptions: CookieOptions = {
  ...sessionCookieOptions,
};

export const refreshTokenCookieOptions: CookieOptions = {
  ...sessionCookieOptions,
  path: '/api/v1/auth',
};
