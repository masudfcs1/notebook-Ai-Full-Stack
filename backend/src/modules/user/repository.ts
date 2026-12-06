import { prisma } from '@/database';
import { IPaginatedResult } from '@/interfaces';
import { Role, User, UserStatus } from '@prisma/client';
import { UserSortField } from './validation';

interface FindAllOptions {
  page: number;
  limit: number;
  search?: string;
  role?: Role;
  allowedRoles: Role[];
  status?: UserStatus;
  sortBy: UserSortField;
  sortOrder: 'asc' | 'desc';
}

export class UserRepository {
  async findAll(options: FindAllOptions): Promise<IPaginatedResult<User>> {
    const { page, limit, search, role, allowedRoles, status, sortBy, sortOrder } = options;
    const where = {
      deletedAt: null,
      role: role ?? { in: allowedRoles },
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' as const } },
          { email: { contains: search, mode: 'insensitive' as const } },
          { username: { contains: search, mode: 'insensitive' as const } },
        ],
      }),
      ...(status && { status }),
    };

    const [data, total] = await prisma.$transaction([
      prisma.user.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
      prisma.user.count({ where }),
    ]);
    const totalPages = Math.ceil(total / limit);

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
    };
  }

  async findById(id: number): Promise<User | null> {
    return prisma.user.findUnique({ where: { id } });
  }

  async findByUuid(uuid: string): Promise<User | null> {
    return prisma.user.findUnique({ where: { uuid } });
  }

  async checkConflict(
    email?: string,
    username?: string,
    excludeId?: number
  ): Promise<{ emailConflict: boolean; usernameConflict: boolean }> {
    if (!email && !username) return { emailConflict: false, usernameConflict: false };

    const conflicts = await prisma.user.findMany({
      where: {
        ...(excludeId && { id: { not: excludeId } }),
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
    role: Role;
    status: UserStatus;
  }): Promise<User> {
    return prisma.user.create({ data: { ...data, isVerified: true } });
  }

  async update(id: number, data: Partial<User>): Promise<User> {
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

  async updateStatus(id: number, status: UserStatus): Promise<User> {
    return prisma.user.update({
      where: { id, deletedAt: null },
      data: { status, ...(status === 'ACTIVE' && { isVerified: true }) },
    });
  }

  async updateRole(id: number, role: Role): Promise<User> {
    return prisma.user.update({ where: { id, deletedAt: null }, data: { role } });
  }
}

export const userRepository = new UserRepository();
