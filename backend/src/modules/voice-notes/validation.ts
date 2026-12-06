import { z } from 'zod';

export const VoiceNoteParamsSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
});

export const ListVoiceNotesSchema = z.object({
  query: z.object({
    notebookId: z.string().regex(/^\d+$/).optional(),
    search: z.string().trim().optional(),
  }),
});

export const UpdateVoiceNoteSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
  body: z
    .object({
      title: z.string().trim().min(1).max(150).optional(),
      transcript: z.string().max(100000).optional(),
      notebookId: z.number().int().positive().nullable().optional(),
      pageId: z.number().int().positive().nullable().optional(),
    })
    .strict(),
});
