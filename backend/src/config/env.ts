import { config } from 'dotenv';
import { z } from 'zod';

config();

const booleanValue = z.enum(['true', 'false']).transform((value) => value === 'true');

const envSchema = z
  .object({
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    HOST: z.string().min(1).default('0.0.0.0'),
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
    AUTH_TOKEN_SECRET: z.string().min(32).optional(),
    JWT_ACCESS_EXPIRES: z.string().min(2).default('15m'),
    JWT_REFRESH_EXPIRES: z.string().min(2).default('7d'),
    JWT_REFRESH_REMEMBER_EXPIRES: z.string().min(2).default('30d'),
    JWT_ISSUER: z.string().min(1).default('enterprise-backend'),
    JWT_AUDIENCE: z.string().min(1).default('enterprise-api'),
    AUTH_TOKEN_TRANSPORT: z.enum(['cookie', 'body', 'both']).default('cookie'),

    COOKIE_SECRET: z.string().min(32, 'COOKIE_SECRET must be at least 32 characters'),
    COOKIE_DOMAIN: z.string().min(1).optional(),
    COOKIE_SAME_SITE: z.enum(['strict', 'lax']).default('lax'),

    FRONTEND_URL: z.string().url().default('http://localhost:5173'),
    CORS_ORIGINS: z.string().optional(),
    TRUST_PROXY: z
      .string()
      .regex(/^(false|[1-9]\d*)$/)
      .default('false'),
    REQUEST_BODY_LIMIT: z
      .string()
      .regex(/^\d+(kb|mb)$/i)
      .default('1mb'),
    UPLOAD_PATH: z.string().min(1).default('uploads'),

    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900_000),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
    LOGIN_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(300_000),
    LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(5),
    PASSWORD_RESET_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(3_600_000),
    PASSWORD_RESET_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(3),
    OTP_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(300_000),
    OTP_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(3),
    BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(14).default(12),
    SHUTDOWN_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),
    SLOW_QUERY_THRESHOLD_MS: z.coerce.number().int().positive().default(1_000),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).optional(),

    AUTH_TOKEN_DELIVERY: z.enum(['development', 'webhook']).default('development'),
    AUTH_DELIVERY_WEBHOOK_URL: z.string().url().optional(),
    AUTH_DELIVERY_WEBHOOK_SECRET: z.string().min(16).optional(),
    EMAIL_VERIFICATION_TTL_MINUTES: z.coerce.number().int().positive().default(1_440),
    PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().positive().default(30),
    OTP_TTL_MINUTES: z.coerce.number().int().positive().default(10),
    OTP_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(5),

    AUTO_SEED_SUPER_ADMIN: booleanValue.default('false'),
    SUPER_ADMIN_NAME: z.string().min(2).default('Super Admin'),
    SUPER_ADMIN_EMAIL: z.string().email().optional(),
    SUPER_ADMIN_PASSWORD: z.string().min(12).optional(),

    // Optional AI / Research / Speech-to-Text provider keys
    OPENAI_API_KEY: z.string().min(1).optional(),
    OPENAI_BASE_URL: z.string().url().optional(),
    OPENAI_MODEL: z.string().min(1).default('gpt-4o-mini'),
    GEMINI_API_KEY: z.string().min(1).optional(),
    GEMINI_MODEL: z.string().min(1).default('gemini-2.0-flash'),
    FISH_AUDIO_API_KEY: z.string().min(1).optional(),
    TAVILY_API_KEY: z.string().min(1).optional(),
  })
  .superRefine((value, context) => {
    if (value.AUTO_SEED_SUPER_ADMIN) {
      if (!value.SUPER_ADMIN_EMAIL) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['SUPER_ADMIN_EMAIL'],
          message: 'SUPER_ADMIN_EMAIL is required when AUTO_SEED_SUPER_ADMIN=true',
        });
      }
      if (!value.SUPER_ADMIN_PASSWORD) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['SUPER_ADMIN_PASSWORD'],
          message: 'SUPER_ADMIN_PASSWORD is required when AUTO_SEED_SUPER_ADMIN=true',
        });
      }
    }

    if (value.NODE_ENV === 'production') {
      if (!value.AUTH_TOKEN_SECRET) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['AUTH_TOKEN_SECRET'],
          message: 'AUTH_TOKEN_SECRET is required in production',
        });
      }
      if (value.AUTH_TOKEN_DELIVERY !== 'webhook' || !value.AUTH_DELIVERY_WEBHOOK_URL) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['AUTH_DELIVERY_WEBHOOK_URL'],
          message: 'A delivery webhook is required for production auth challenges',
        });
      }
      if (
        value.AUTH_DELIVERY_WEBHOOK_URL &&
        new URL(value.AUTH_DELIVERY_WEBHOOK_URL).protocol !== 'https:'
      ) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['AUTH_DELIVERY_WEBHOOK_URL'],
          message: 'The production auth delivery webhook must use HTTPS',
        });
      }
      if (!value.AUTH_DELIVERY_WEBHOOK_SECRET) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['AUTH_DELIVERY_WEBHOOK_SECRET'],
          message: 'AUTH_DELIVERY_WEBHOOK_SECRET is required in production',
        });
      }
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('; ');
  throw new Error(`Environment validation failed: ${details}`);
}

export const env = {
  ...parsed.data,
  AUTH_TOKEN_SECRET: parsed.data.AUTH_TOKEN_SECRET ?? parsed.data.JWT_REFRESH_SECRET,
};

export type Env = typeof env;
