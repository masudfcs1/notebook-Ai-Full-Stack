import { z } from 'zod';

export const ResearchParamsSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
});

export const ListResearchSchema = z.object({
  query: z.object({
    notebookId: z.string().regex(/^\d+$/).optional(),
  }),
});

export const StartResearchSchema = z.object({
  body: z
    .object({
      query: z.string().trim().min(2).max(1000),
      notebookId: z.number().int().positive().nullable().optional(),
      focus: z
        .enum(['general', 'academic', 'comparison', 'trends', 'tutorial'])
        .optional()
        .default('general'),
    })
    .strict(),
});

export const FollowUpResearchSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
  body: z
    .object({
      question: z.string().trim().min(2).max(1000),
    })
    .strict(),
});
