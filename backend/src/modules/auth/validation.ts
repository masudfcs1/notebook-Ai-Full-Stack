import { z } from 'zod';

const emailSchema = z.string().trim().email('Invalid email address').max(254).toLowerCase();
const usernameSchema = z
  .string()
  .trim()
  .min(3, 'Username must be at least 3 characters')
  .max(50)
  .regex(/^[a-zA-Z0-9_]+$/, 'Username may contain only letters, numbers, and underscores')
  .transform((value) => value.toLowerCase());
const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+[1-9]\d{7,14}$/, 'Phone must use E.164 format, for example +8801XXXXXXXXX');
const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number')
  .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character');
const opaqueTokenSchema = z.string().trim().length(64, 'Invalid token');

export const RegisterSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(2).max(100).optional(),
      username: usernameSchema.optional(),
      email: emailSchema,
      password: passwordSchema,
      confirmPassword: z.string(),
      phone: phoneSchema.optional(),
    })
    .strict()
    .refine((data) => data.password === data.confirmPassword, {
      message: 'Passwords do not match',
      path: ['confirmPassword'],
    }),
});

export const LoginSchema = z.object({
  body: z
    .object({
      email: emailSchema,
      password: z.string().min(1, 'Password is required').max(72),
      rememberMe: z.boolean().optional().default(false),
    })
    .strict(),
});

export const RefreshTokenSchema = z.object({
  body: z
    .object({ refreshToken: z.string().min(1).optional() })
    .strict()
    .default({}),
});

export const LogoutSchema = RefreshTokenSchema;

export const ChangePasswordSchema = z.object({
  body: z
    .object({
      currentPassword: z.string().min(1).max(72),
      newPassword: passwordSchema,
      confirmPassword: z.string(),
    })
    .strict()
    .refine((data) => data.newPassword === data.confirmPassword, {
      message: 'Passwords do not match',
      path: ['confirmPassword'],
    }),
});

export const ForgotPasswordSchema = z.object({
  body: z.object({ email: emailSchema }).strict(),
});

export const ResetPasswordSchema = z.object({
  body: z
    .object({
      token: opaqueTokenSchema,
      password: passwordSchema,
      confirmPassword: z.string(),
    })
    .strict()
    .refine((data) => data.password === data.confirmPassword, {
      message: 'Passwords do not match',
      path: ['confirmPassword'],
    }),
});

export const VerifyEmailSchema = z.object({
  body: z.object({ token: opaqueTokenSchema }).strict(),
});

export const ResendVerificationSchema = z.object({
  body: z.object({ email: emailSchema }).strict(),
});

export const SendOTPSchema = z.object({
  body: z.object({ email: emailSchema }).strict(),
});

export const VerifyOTPSchema = z.object({
  body: z.object({ email: emailSchema, otp: z.string().regex(/^\d{6}$/, 'Invalid OTP') }).strict(),
});

export const UpdateProfileSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(2).max(100).optional(),
      username: usernameSchema.optional(),
      phone: phoneSchema.optional(),
    })
    .strict()
    .refine((body) => Object.keys(body).length > 0, 'At least one field is required'),
});

export const DeleteAccountSchema = z.object({
  body: z.object({ password: z.string().min(1).max(72) }).strict(),
});

export const LoginHistorySchema = z.object({
  query: z
    .object({
      page: z.coerce.number().int().positive().default(1),
      limit: z.coerce.number().int().positive().max(100).default(20),
    })
    .strict(),
});

export type RegisterInput = z.infer<typeof RegisterSchema>['body'];
export type LoginInput = z.infer<typeof LoginSchema>['body'];
export type ChangePasswordInput = z.infer<typeof ChangePasswordSchema>['body'];
export type UpdateProfileInput = z.infer<typeof UpdateProfileSchema>['body'];
export type RefreshTokenInput = z.infer<typeof RefreshTokenSchema>['body'];
export type EmailInput = z.infer<typeof ForgotPasswordSchema>['body'];
export type ResetPasswordInput = z.infer<typeof ResetPasswordSchema>['body'];
export type VerifyEmailInput = z.infer<typeof VerifyEmailSchema>['body'];
export type VerifyOTPInput = z.infer<typeof VerifyOTPSchema>['body'];
export type DeleteAccountInput = z.infer<typeof DeleteAccountSchema>['body'];
