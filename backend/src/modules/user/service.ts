import { Prisma, Role, User, UserStatus } from '@prisma/client';
import { userRepository } from './repository';
import { hashPassword } from '@/utils/password';
import { generateUUID } from '@/utils/generators';
import { MESSAGES } from '@/constants';
import { AppError } from '@/helpers/error.helper';
import { logger } from '@/logger';
import { toUserListResponse, toUserResponse } from './dto';
import { GetUsersQuery } from './validation';
import {
  assertCanAssignRole,
  assertCanCreateRole,
  assertCanManageUser,
  assertCanReadUser,
  rolesVisibleTo,
} from './policy';

type Actor = Pick<User, 'id' | 'role'>;

const normalizeEmail = (email: string): string => email.trim().toLowerCase();
const normalizeUsername = (username?: string): string | undefined => username?.trim().toLowerCase();

export class UserService {
  async findAll(options: GetUsersQuery, actor: Actor) {
    const allowedRoles = rolesVisibleTo(actor.role);
    if (options.role && !allowedRoles.includes(options.role)) throw AppError.forbidden();

    const result = await userRepository.findAll({ ...options, allowedRoles });
    return { data: toUserListResponse(result.data), meta: result.meta };
  }

  async findById(id: number, actor: Actor) {
    const user = await userRepository.findById(id);
    if (!user || user.deletedAt) throw AppError.notFound(MESSAGES.USER_NOT_FOUND);
    assertCanReadUser(actor, user);
    return toUserResponse(user);
  }

  async findByUuid(uuid: string, actor: Actor) {
    const user = await userRepository.findByUuid(uuid);
    if (!user || user.deletedAt) throw AppError.notFound(MESSAGES.USER_NOT_FOUND);
    assertCanReadUser(actor, user);
    return toUserResponse(user);
  }

  async create(
    data: {
      name?: string;
      username?: string;
      email: string;
      password: string;
      phone?: string;
      role: Role;
      status: UserStatus;
    },
    actor: Actor
  ) {
    assertCanCreateRole(actor, data.role);
    const email = normalizeEmail(data.email);
    const username = normalizeUsername(data.username);
    const conflicts = await userRepository.checkConflict(email, username);
    if (conflicts.emailConflict) throw AppError.conflict(MESSAGES.EMAIL_ALREADY_EXISTS);
    if (conflicts.usernameConflict) {
      throw AppError.conflict(MESSAGES.USERNAME_ALREADY_EXISTS);
    }

    try {
      const user = await userRepository.create({
        ...data,
        email,
        username: username ?? `user_${generateUUID().split('-')[0]}`,
        password: await hashPassword(data.password),
      });
      logger.info({ actorId: actor.id, userId: user.id }, 'User provisioned');
      return toUserResponse(user);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw AppError.conflict('Email or username already exists');
      }
      throw error;
    }
  }

  async update(
    id: number,
    data: { name?: string; username?: string; email?: string; phone?: string },
    actor: Actor
  ) {
    const target = await userRepository.findById(id);
    if (!target || target.deletedAt) throw AppError.notFound(MESSAGES.USER_NOT_FOUND);
    assertCanManageUser(actor, target);

    const email = data.email ? normalizeEmail(data.email) : undefined;
    const username = normalizeUsername(data.username);
    if (email || username) {
      const conflicts = await userRepository.checkConflict(email, username, id);
      if (conflicts.emailConflict) throw AppError.conflict(MESSAGES.EMAIL_ALREADY_EXISTS);
      if (conflicts.usernameConflict) {
        throw AppError.conflict(MESSAGES.USERNAME_ALREADY_EXISTS);
      }
    }

    try {
      const user = await userRepository.update(id, { ...data, email, username });
      logger.info({ actorId: actor.id, userId: id }, 'User updated');
      return toUserResponse(user);
    } catch (error) {
      this.handleWriteError(error);
    }
  }

  async delete(id: number, actor: Actor) {
    const target = await userRepository.findById(id);
    if (!target || target.deletedAt) throw AppError.notFound(MESSAGES.USER_NOT_FOUND);
    assertCanManageUser(actor, target);

    try {
      await userRepository.softDelete(id);
      logger.info({ actorId: actor.id, userId: id }, 'User deleted');
      return { message: MESSAGES.USER_DELETED, previousAvatar: target.avatar };
    } catch (error) {
      this.handleWriteError(error);
    }
  }

  async updateStatus(userId: number, status: UserStatus, actor: Actor) {
    const target = await userRepository.findById(userId);
    if (!target || target.deletedAt) throw AppError.notFound(MESSAGES.USER_NOT_FOUND);
    assertCanManageUser(actor, target);

    try {
      const user = await userRepository.updateStatus(userId, status);
      logger.info({ actorId: actor.id, userId, status }, 'User status updated');
      return toUserResponse(user);
    } catch (error) {
      this.handleWriteError(error);
    }
  }

  async updateRole(userId: number, role: Role, actor: Actor) {
    const target = await userRepository.findById(userId);
    if (!target || target.deletedAt) throw AppError.notFound(MESSAGES.USER_NOT_FOUND);
    assertCanAssignRole(actor, target, role);

    try {
      const user = await userRepository.updateRole(userId, role);
      logger.info({ actorId: actor.id, userId, role }, 'User role updated');
      return toUserResponse(user);
    } catch (error) {
      this.handleWriteError(error);
    }
  }

  private handleWriteError(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2025') throw AppError.notFound(MESSAGES.USER_NOT_FOUND);
      if (error.code === 'P2002') throw AppError.conflict('Email or username already exists');
    }
    throw error;
  }
}

export const userService = new UserService();
