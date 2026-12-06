import { z } from 'zod';

export const ExportParamsSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
});

export const CreateExportSchema = z.object({
  params: z.object({ notebookId: z.string().min(1) }),
  body: z
    .object({
      format: z.enum(['PDF', 'PNG', 'JPEG', 'ZIP']).default('PDF'),
      pageSize: z.enum(['A4', 'LETTER', 'A5', 'WIDESCREEN']).optional().default('A4'),
      orientation: z.enum(['PORTRAIT', 'LANDSCAPE']).optional().default('PORTRAIT'),
      quality: z.enum(['standard', 'high', 'print']).optional().default('high'),
      pageIds: z.array(z.number().int().positive()).optional(),
      includeAnnotations: z.boolean().optional().default(true),
      includeBackgrounds: z.boolean().optional().default(true),
      includeImages: z.boolean().optional().default(true),
      renderedImages: z
        .array(
          z.object({
            pageId: z.number().int().positive(),
            dataUrl: z.string().max(8000000),
          })
        )
        .optional(),
    })
    .strict(),
});
