import { prisma } from '@/database';
import {
  LoginHistory,
  OneTimeToken,
  OneTimeTokenType,
  Provider,
  RefreshToken,
  Role,
  User,
  UserStatus,
} from '@prisma/client';

export class AuthRepository {
  async findByEmail(email: string): Promise<User | null> {
    return prisma.user.findUnique({ where: { email } });
  }

  async findByUsername(username: string): Promise<User | null> {
    return prisma.user.findUnique({ where: { username } });
  }

  async findByUuid(uuid: string): Promise<User | null> {
    return prisma.user.findUnique({ where: { uuid } });
  }

  async findById(id: number): Promise<User | null> {
    return prisma.user.findUnique({ where: { id } });
  }

  async checkConflict(
    email?: string,
    username?: string
  ): Promise<{ emailConflict: boolean; usernameConflict: boolean }> {
    if (!email && !username) return { emailConflict: false, usernameConflict: false };

    const conflicts = await prisma.user.findMany({
      where: {
        OR: [...(email ? [{ email }] : []), ...(username ? [{ username }] : [])],
      },
      select: { email: true, username: true },
      take: 2,
    });

    return {
      emailConflict: Boolean(email && conflicts.some((user) => user.email === email)),
      usernameConflict: Boolean(username && conflicts.some((user) => user.username === username)),
    };
  }

  async create(data: {
    name?: string;
    username?: string;
    email: string;
    password: string;
    phone?: string;
    role?: Role;
    status?: UserStatus;
    provider?: Provider;
    isVerified?: boolean;
  }): Promise<User> {
    return prisma.user.create({
      data: {
        ...data,
        role: data.role ?? 'USER',
        status: data.status ?? 'PENDING',
        provider: data.provider ?? 'LOCAL',
        isVerified: data.isVerified ?? false,
      },
    });
  }

  async updateLastLogin(id: number): Promise<User> {
    return prisma.user.update({
      where: { id },
      data: { lastLogin: new Date(), loginCount: { increment: 1 } },
    });
  }

  async createRefreshToken(data: {
    token: string;
    userId: number;
    expiresAt: Date;
    userAgent?: string;
    ipAddress?: string;
  }): Promise<RefreshToken> {
    return prisma.$transaction(async (transaction) => {
      await transaction.refreshToken.deleteMany({
        where: { userId: data.userId, expiresAt: { lte: new Date() } },
      });
      return transaction.refreshToken.create({ data });
    });
  }

  async findRefreshToken(tokenHash: string): Promise<RefreshToken | null> {
    return prisma.refreshToken.findUnique({ where: { token: tokenHash } });
  }

  async rotateRefreshToken(data: {
    oldTokenHash: string;
    userId: number;
    newTokenHash: string;
    expiresAt: Date;
    userAgent?: string;
    ipAddress?: string;
  }): Promise<boolean> {
    return prisma.$transaction(async (transaction) => {
      const revoked = await transaction.refreshToken.updateMany({
        where: {
          token: data.oldTokenHash,
          userId: data.userId,
          revoked: false,
          expiresAt: { gt: new Date() },
        },
        data: { revoked: true },
      });

      if (revoked.count !== 1) return false;

      await transaction.refreshToken.create({
        data: {
          token: data.newTokenHash,
          userId: data.userId,
          expiresAt: data.expiresAt,
          userAgent: data.userAgent,
          ipAddress: data.ipAddress,
        },
      });

      return true;
    });
  }

  async revokeRefreshToken(tokenHash: string, userId?: number): Promise<{ count: number }> {
    return prisma.refreshToken.updateMany({
      where: { token: tokenHash, ...(userId && { userId }), revoked: false },
      data: { revoked: true },
    });
  }

  async revokeAllUserTokens(userId: number): Promise<{ count: number }> {
    return prisma.refreshToken.updateMany({
      where: { userId, revoked: false },
      data: { revoked: true },
    });
  }

  async createOneTimeToken(data: {
    tokenHash: string;
    type: OneTimeTokenType;
    userId: number;
    expiresAt: Date;
  }): Promise<OneTimeToken> {
    return prisma.$transaction(async (transaction) => {
      await transaction.oneTimeToken.deleteMany({
        where: { userId: data.userId, expiresAt: { lte: new Date() } },
      });
      await transaction.oneTimeToken.updateMany({
        where: { userId: data.userId, type: data.type, consumedAt: null },
        data: { consumedAt: new Date() },
      });

      return transaction.oneTimeToken.create({ data });
    });
  }

  async findActiveOneTimeToken(
    tokenHash: string,
    type: OneTimeTokenType
  ): Promise<OneTimeToken | null> {
    return prisma.oneTimeToken.findFirst({
      where: { tokenHash, type, consumedAt: null, expiresAt: { gt: new Date() } },
    });
  }

  async findLatestActiveOneTimeToken(
    userId: number,
    type: OneTimeTokenType
  ): Promise<OneTimeToken | null> {
    return prisma.oneTimeToken.findFirst({
      where: { userId, type, consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async recordFailedTokenAttempt(tokenId: number, maxAttempts: number): Promise<void> {
    await prisma.$transaction(async (transaction) => {
      const incremented = await transaction.oneTimeToken.updateMany({
        where: { id: tokenId, consumedAt: null, attempts: { lt: maxAttempts } },
        data: { attempts: { increment: 1 } },
      });
      if (incremented.count !== 1) return;

      await transaction.oneTimeToken.updateMany({
        where: { id: tokenId, consumedAt: null, attempts: { gte: maxAttempts } },
        data: { consumedAt: new Date() },
      });
    });
  }

  async completeOtpVerification(tokenId: number, userId: number): Promise<boolean> {
    return prisma.$transaction(async (transaction) => {
      const consumed = await transaction.oneTimeToken.updateMany({
        where: {
          id: tokenId,
          userId,
          type: OneTimeTokenType.OTP,
          consumedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { consumedAt: new Date() },
      });
      if (consumed.count !== 1) return false;

      const user = await transaction.user.findUnique({ where: { id: userId } });
      if (!user || user.deletedAt) return false;
      await transaction.user.update({
        where: { id: userId },
        data: {
          isVerified: true,
          ...(user.status === 'PENDING' && { status: 'ACTIVE' }),
        },
      });
      return true;
    });
  }

  async completePasswordReset(tokenId: number, userId: number, password: string): Promise<boolean> {
    return prisma.$transaction(async (transaction) => {
      const consumed = await transaction.oneTimeToken.updateMany({
        where: {
          id: tokenId,
          userId,
          type: OneTimeTokenType.PASSWORD_RESET,
          consumedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { consumedAt: new Date() },
      });
      if (consumed.count !== 1) return false;

      const updated = await transaction.user.updateMany({
        where: { id: userId, deletedAt: null },
        data: { password },
      });
      if (updated.count !== 1) return false;

      await transaction.refreshToken.updateMany({
        where: { userId, revoked: false },
        data: { revoked: true },
      });
      return true;
    });
  }

  async completeEmailVerification(tokenId: number, userId: number): Promise<boolean> {
    return prisma.$transaction(async (transaction) => {
      const consumed = await transaction.oneTimeToken.updateMany({
        where: {
          id: tokenId,
          userId,
          type: OneTimeTokenType.EMAIL_VERIFICATION,
          consumedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { consumedAt: new Date() },
      });
      if (consumed.count !== 1) return false;

      const user = await transaction.user.findUnique({ where: { id: userId } });
      if (!user || user.deletedAt) return false;

      await transaction.user.update({
        where: { id: userId },
        data: {
          isVerified: true,
          ...(user.status === 'PENDING' && { status: 'ACTIVE' }),
        },
      });
      return true;
    });
  }

  async updatePasswordAndRevokeSessions(id: number, password: string): Promise<void> {
    await prisma.$transaction([
      prisma.user.update({ where: { id }, data: { password } }),
      prisma.refreshToken.updateMany({
        where: { userId: id, revoked: false },
        data: { revoked: true },
      }),
      prisma.oneTimeToken.updateMany({
        where: { userId: id, consumedAt: null },
        data: { consumedAt: new Date() },
      }),
    ]);
  }

  async createLoginHistory(data: {
    userId: number;
    ipAddress?: string;
    userAgent?: string;
    device?: string;
    browser?: string;
    os?: string;
    successful: boolean;
    message?: string;
  }): Promise<LoginHistory> {
    return prisma.loginHistory.create({ data });
  }

  async getLoginHistory(
    userId: number,
    options?: { take?: number; skip?: number }
  ): Promise<LoginHistory[]> {
    return prisma.loginHistory.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: options?.take ?? 10,
      skip: options?.skip ?? 0,
    });
  }

  async updateProfile(
    id: number,
    data: { name?: string; username?: string; phone?: string; avatar?: string | null }
  ): Promise<User> {
    return prisma.user.update({ where: { id, deletedAt: null }, data });
  }

  async softDelete(id: number): Promise<User> {
    return prisma.$transaction(async (transaction) => {
      const user = await transaction.user.update({
        where: { id, deletedAt: null },
        data: {
          name: null,
          username: null,
          email: `deleted-${id}-${Date.now()}@deleted.invalid`,
          phone: null,
          password: null,
          avatar: null,
          isVerified: false,
          status: 'DELETED',
          deletedAt: new Date(),
        },
      });

      await transaction.refreshToken.updateMany({
        where: { userId: id, revoked: false },
        data: { revoked: true },
      });
      await transaction.oneTimeToken.updateMany({
        where: { userId: id, consumedAt: null },
        data: { consumedAt: new Date() },
      });
      return user;
    });
  }
}

export const authRepository = new AuthRepository();
