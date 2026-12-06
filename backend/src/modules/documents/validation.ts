import { z } from 'zod';

export const DocumentParamsSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
});

export const ListDocumentsSchema = z.object({
  query: z.object({
    notebookId: z.string().regex(/^\d+$/).optional(),
    search: z.string().trim().optional(),
  }),
});

export const UpdateDocumentSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
  body: z
    .object({
      title: z.string().trim().min(1).max(200).optional(),
      notebookId: z.number().int().positive().nullable().optional(),
      annotations: z.array(z.record(z.unknown())).optional(),
    })
    .strict(),
});

export const SummarizeDocumentSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
  body: z
    .object({
      mode: z
        .enum([
          'full',
          'pages',
          'chapter',
          'key_points',
          'definitions',
          'action_items',
          'study_notes',
          'qa',
          'explain',
          'executive',
        ])
        .optional()
        .default('full'),
      pageStart: z.number().int().min(1).optional(),
      pageEnd: z.number().int().min(1).optional(),
      customPrompt: z.string().trim().max(2000).optional(),
    })
    .strict(),
});

export const InsertDocumentToNotebookSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
  body: z
    .object({
      notebookId: z.number().int().positive(),
      includeSummary: z.boolean().optional().default(true),
      includeExtractedText: z.boolean().optional().default(true),
    })
    .strict(),
});
