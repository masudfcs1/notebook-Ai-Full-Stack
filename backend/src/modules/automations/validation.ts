import { z } from 'zod';

export const AutomationParamsSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
});

export const CreateAutomationSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1).max(150),
      description: z.string().trim().max(1000).optional(),
      instructions: z.string().trim().min(3).max(8000),
      sourceNotebookId: z.number().int().positive().nullable().optional(),
      outputNotebookId: z.number().int().positive().nullable().optional(),
      frequency: z.enum(['ONCE', 'DAILY', 'WEEKLY', 'MONTHLY', 'CRON']).default('DAILY'),
      cronExpression: z.string().trim().max(100).nullable().optional(),
      timeOfDay: z
        .string()
        .regex(/^\d{2}:\d{2}$/, 'Use HH:MM format')
        .default('09:00'),
      timezone: z.string().trim().min(1).max(80).default('UTC'),
      startDate: z.string().datetime().nullable().optional(),
      endDate: z.string().datetime().nullable().optional(),
      status: z.enum(['ACTIVE', 'PAUSED']).optional().default('ACTIVE'),
    })
    .strict(),
});

export const UpdateAutomationSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
  body: z
    .object({
      name: z.string().trim().min(1).max(150).optional(),
      description: z.string().trim().max(1000).nullable().optional(),
      instructions: z.string().trim().min(3).max(8000).optional(),
      sourceNotebookId: z.number().int().positive().nullable().optional(),
      outputNotebookId: z.number().int().positive().nullable().optional(),
      frequency: z.enum(['ONCE', 'DAILY', 'WEEKLY', 'MONTHLY', 'CRON']).optional(),
      cronExpression: z.string().trim().max(100).nullable().optional(),
      timeOfDay: z
        .string()
        .regex(/^\d{2}:\d{2}$/)
        .optional(),
      timezone: z.string().trim().min(1).max(80).optional(),
      startDate: z.string().datetime().nullable().optional(),
      endDate: z.string().datetime().nullable().optional(),
      status: z.enum(['ACTIVE', 'PAUSED', 'COMPLETED']).optional(),
    })
    .strict(),
});
