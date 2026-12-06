import { z } from 'zod';

export const ListTemplatesSchema = z.object({
  query: z.object({
    category: z.string().trim().optional(),
    search: z.string().trim().optional(),
  }),
});

export const CreateTemplateSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1).max(100),
      category: z.string().trim().min(1).max(60).default('Custom'),
      description: z.string().trim().max(500).optional().default(''),
      paperBg: z.string().trim().min(1).max(30).optional().default('#FAF8F4'),
      patternType: z.string().trim().min(1).max(40).optional().default('blank'),
      previewConfig: z.record(z.unknown()).optional().default({}),
      defaultContent: z.record(z.unknown()).optional(),
    })
    .strict(),
});

export const TemplateParamsSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
});
