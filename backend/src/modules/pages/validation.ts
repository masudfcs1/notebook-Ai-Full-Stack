import { z } from 'zod';

export const NotebookPagesParamsSchema = z.object({
  params: z.object({ notebookId: z.string().min(1) }),
});

export const PageParamsSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
});

export const CreatePageSchema = z.object({
  params: z.object({ notebookId: z.string().min(1) }),
  body: z
    .object({
      title: z.string().trim().min(1).max(150).optional(),
      templateId: z.string().trim().max(100).optional(),
      paperBackground: z.string().trim().max(30).optional(),
      pageSize: z.enum(['A4', 'LETTER', 'A5', 'INFINITE', 'WIDESCREEN']).optional(),
      orientation: z.enum(['PORTRAIT', 'LANDSCAPE']).optional().default('PORTRAIT'),
      richTextContent: z.record(z.unknown()).optional(),
      insertAfterPageId: z.number().int().positive().optional(),
    })
    .strict(),
});

export const UpdatePageSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
  body: z
    .object({
      title: z.string().trim().min(1).max(150).optional(),
      templateId: z.string().trim().max(100).optional(),
      paperBackground: z.string().trim().max(30).optional(),
      pageSize: z.enum(['A4', 'LETTER', 'A5', 'INFINITE', 'WIDESCREEN']).optional(),
      orientation: z.enum(['PORTRAIT', 'LANDSCAPE']).optional(),
      richTextContent: z.record(z.unknown()).optional(),
      plainText: z.string().optional(),
      drawingData: z.record(z.unknown()).optional(),
      stickyNotes: z.array(z.record(z.unknown())).optional(),
      layers: z.array(z.record(z.unknown())).optional(),
      thumbnailUrl: z.string().max(100000).nullable().optional(),
    })
    .strict(),
});

export const ReorderPagesSchema = z.object({
  params: z.object({ notebookId: z.string().min(1) }),
  body: z
    .object({
      pageIds: z.array(z.number().int().positive()).min(1),
    })
    .strict(),
});
