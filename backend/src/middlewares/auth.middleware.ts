import { NextFunction, Request, Response } from 'express';
import { Role } from '@prisma/client';
import { MESSAGES } from '@/constants';
import { verifyAccessToken } from '@/utils/jwt';
import { AppError } from '@/helpers/error.helper';
import { prisma } from '@/database';
import { getAccessTokenFromCookie } from '@/utils/cookie';
import { cacheService } from '@/shared/cache.service';

const getBearerToken = (req: Request): string | undefined => {
  const authorization = req.headers.authorization;
  if (authorization?.startsWith('Bearer ')) return authorization.slice(7).trim();
  return getAccessTokenFromCookie(req);
};

export const invalidateUserAuthCache = (userId: number): void => {
  cacheService.del(`auth:user:${userId}`);
};

const getAuthUser = async (userId: number) => {
  const cacheKey = `auth:user:${userId}`;
  const cached = cacheService.get<Awaited<ReturnType<typeof queryAuthUser>>>(cacheKey);
  if (cached) return cached;

  const user = await queryAuthUser(userId);
  if (user) {
    cacheService.set(cacheKey, user, 30_000);
  }
  return user;
};

const queryAuthUser = (userId: number) =>
  prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      uuid: true,
      email: true,
      name: true,
      username: true,
      role: true,
      status: true,
      isVerified: true,
      avatar: true,
      phone: true,
      provider: true,
      lastLogin: true,
      loginCount: true,
      createdAt: true,
      updatedAt: true,
      deletedAt: true,
    },
  });

const assertActiveUser = (user: NonNullable<Awaited<ReturnType<typeof getAuthUser>>>): void => {
  if (user.deletedAt || user.status === 'DELETED') {
    throw AppError.unauthorized(MESSAGES.ACCOUNT_UNAVAILABLE);
  }
  if (user.status === 'SUSPENDED') throw AppError.forbidden(MESSAGES.ACCOUNT_SUSPENDED);
  if (user.status === 'INACTIVE') throw AppError.forbidden(MESSAGES.ACCOUNT_INACTIVE);
  if (user.status === 'PENDING' || !user.isVerified) {
    throw AppError.forbidden(MESSAGES.EMAIL_NOT_VERIFIED);
  }
};

const hydrateAuthenticatedRequest = async (req: Request): Promise<void> => {
  const token = getBearerToken(req);
  if (!token) throw AppError.unauthorized(MESSAGES.UNAUTHORIZED);

  const decoded = verifyAccessToken(token);
  const user = await getAuthUser(decoded.userId);
  if (!user) throw AppError.unauthorized(MESSAGES.USER_NOT_FOUND);
  assertActiveUser(user);

  req.user = user;
  req.userId = user.id;
};

export const authenticate = (req: Request, _res: Response, next: NextFunction): void => {
  void hydrateAuthenticatedRequest(req).then(
    () => next(),
    (error: unknown) =>
      next(error instanceof AppError ? error : AppError.unauthorized(MESSAGES.TOKEN_INVALID))
  );
};

export const authorize =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(AppError.unauthorized());
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(AppError.forbidden());
      return;
    }
    next();
  };

export const optionalAuth = (req: Request, _res: Response, next: NextFunction): void => {
  const hydrateOptionalUser = async (): Promise<void> => {
    const token = getBearerToken(req);
    if (token) {
      const user = await getAuthUser(verifyAccessToken(token).userId);
      if (user) {
        assertActiveUser(user);
        req.user = user;
        req.userId = user.id;
      }
    }
  };

  void hydrateOptionalUser().then(
    () => next(),
    () => next()
  );
};

export const checkOwnership = (req: Request, _res: Response, next: NextFunction): void => {
  const isAdmin = req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'ADMIN';
  if (isAdmin || req.params.id === req.user?.id.toString()) {
    next();
    return;
  }
  next(AppError.forbidden());
};

export const getAuthenticatedUser = (req: Request): NonNullable<Request['user']> => {
  if (!req.user) throw AppError.unauthorized();
  return req.user;
};

export const getAuthenticatedUserId = (req: Request): number => getAuthenticatedUser(req).id;
