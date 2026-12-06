import { z } from 'zod';

const roles = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'EMPLOYEE', 'USER'] as const;
const statuses = ['ACTIVE', 'INACTIVE', 'SUSPENDED', 'PENDING'] as const;
const emailSchema = z.string().trim().email().max(254).toLowerCase();
const usernameSchema = z
  .string()
  .trim()
  .min(3)
  .max(50)
  .regex(/^[a-zA-Z0-9_]+$/, 'Username may contain only letters, numbers, and underscores')
  .transform((value) => value.toLowerCase());
const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+[1-9]\d{7,14}$/, 'Phone must use E.164 format');
const passwordSchema = z
  .string()
  .min(8)
  .max(72)
  .regex(/[A-Z]/, 'Password must contain an uppercase letter')
  .regex(/[a-z]/, 'Password must contain a lowercase letter')
  .regex(/[0-9]/, 'Password must contain a number')
  .regex(/[^A-Za-z0-9]/, 'Password must contain a special character');
const idParams = z
  .object({ id: z.string().regex(/^[1-9]\d*$/, 'ID must be a positive integer') })
  .strict();

export const GetUsersQuerySchema = z.object({
  query: z
    .object({
      page: z.coerce.number().int().positive().default(1),
      limit: z.coerce.number().int().positive().max(100).default(10),
      search: z.string().trim().min(1).max(100).optional(),
      role: z.enum(roles).optional(),
      status: z.enum(statuses).optional(),
      sortBy: z
        .enum(['name', 'email', 'role', 'status', 'createdAt', 'updatedAt'])
        .default('createdAt'),
      sortOrder: z.enum(['asc', 'desc']).default('desc'),
    })
    .strict(),
});

export const GetUserParamsSchema = z.object({ params: idParams });

export const CreateUserSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(2).max(100).optional(),
      username: usernameSchema.optional(),
      email: emailSchema,
      password: passwordSchema,
      phone: phoneSchema.optional(),
      role: z.enum(roles).default('USER'),
      status: z.enum(statuses).default('ACTIVE'),
    })
    .strict(),
});

export const UpdateUserSchema = z.object({
  params: idParams,
  body: z
    .object({
      name: z.string().trim().min(2).max(100).optional(),
      username: usernameSchema.optional(),
      email: emailSchema.optional(),
      phone: phoneSchema.optional(),
    })
    .strict()
    .refine((body) => Object.keys(body).length > 0, 'At least one field is required'),
});

export const UpdateUserStatusSchema = z.object({
  body: z.object({ userId: z.coerce.number().int().positive(), status: z.enum(statuses) }).strict(),
});

export const UpdateUserRoleSchema = z.object({
  body: z.object({ userId: z.coerce.number().int().positive(), role: z.enum(roles) }).strict(),
});

export const DeleteUserParamsSchema = z.object({ params: idParams });

export type GetUsersQuery = z.infer<typeof GetUsersQuerySchema>['query'];
export type CreateUserInput = z.infer<typeof CreateUserSchema>['body'];
export type UpdateUserInput = z.infer<typeof UpdateUserSchema>['body'];
export type UserSortField = GetUsersQuery['sortBy'];
export type UpdateUserStatusInput = z.infer<typeof UpdateUserStatusSchema>['body'];
export type UpdateUserRoleInput = z.infer<typeof UpdateUserRoleSchema>['body'];
