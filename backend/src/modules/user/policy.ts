import { Role, User } from '@prisma/client';
import { AppError } from '@/helpers/error.helper';

type Actor = Pick<User, 'id' | 'role'>;
type Target = Pick<User, 'id' | 'role'>;

const roleLevel: Record<Role, number> = {
  SUPER_ADMIN: 100,
  ADMIN: 80,
  MANAGER: 60,
  EMPLOYEE: 40,
  USER: 20,
};

export const rolesVisibleTo = (role: Role): Role[] =>
  (Object.keys(roleLevel) as Role[]).filter((candidate) => roleLevel[candidate] <= roleLevel[role]);

export const assertCanReadUser = (actor: Actor, target: Target): void => {
  if (roleLevel[target.role] > roleLevel[actor.role]) throw AppError.forbidden();
};

export const assertCanCreateRole = (actor: Actor, role: Role): void => {
  if (role === 'SUPER_ADMIN' || roleLevel[role] >= roleLevel[actor.role]) {
    throw AppError.forbidden('You cannot create a user with this role');
  }
};

export const assertCanManageUser = (actor: Actor, target: Target): void => {
  if (actor.id === target.id) {
    throw AppError.badRequest('Use the profile endpoints to manage your own account');
  }
  if (target.role === 'SUPER_ADMIN' || roleLevel[target.role] >= roleLevel[actor.role]) {
    throw AppError.forbidden('You cannot manage this user');
  }
};

export const assertCanAssignRole = (actor: Actor, target: Target, newRole: Role): void => {
  assertCanManageUser(actor, target);
  if (newRole === 'SUPER_ADMIN' || roleLevel[newRole] >= roleLevel[actor.role]) {
    throw AppError.forbidden('You cannot assign this role');
  }
};
