import { Request, Response } from 'express';
import {
  accessTokenCookieOptions,
  refreshTokenCookieOptions,
  sessionCookieOptions,
} from '@/config/cookie';
import { getTokenExpiration } from './jwt';

const tokenMaxAge = (token: string): number | undefined => {
  const expiresAt = getTokenExpiration(token);
  return expiresAt ? Math.max(0, expiresAt.getTime() - Date.now()) : undefined;
};

export const setAccessTokenCookie = (res: Response, token: string): void => {
  res.cookie('accessToken', token, {
    ...accessTokenCookieOptions,
    maxAge: tokenMaxAge(token),
  });
};

export const setRefreshTokenCookie = (res: Response, token: string): void => {
  res.cookie('refreshToken', token, {
    ...refreshTokenCookieOptions,
    maxAge: tokenMaxAge(token),
  });
};

export const clearAccessTokenCookie = (res: Response): void => {
  res.clearCookie('accessToken', sessionCookieOptions);
};

export const clearRefreshTokenCookie = (res: Response): void => {
  res.clearCookie('refreshToken', refreshTokenCookieOptions);
};

export const getAccessTokenFromCookie = (req: Request): string | undefined => {
  const token = (req.signedCookies as Record<string, unknown> | undefined)?.accessToken;
  return typeof token === 'string' ? token : undefined;
};

export const getRefreshTokenFromCookie = (req: Request): string | undefined => {
  const token = (req.signedCookies as Record<string, unknown> | undefined)?.refreshToken;
  return typeof token === 'string' ? token : undefined;
};
