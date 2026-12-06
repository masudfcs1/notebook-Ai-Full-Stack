import { z } from 'zod';

export const StudyIdParamsSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
});

export const CreateDeckSchema = z.object({
  body: z
    .object({
      title: z.string().trim().min(1).max(150),
      description: z.string().trim().max(500).optional(),
      notebookId: z.number().int().positive().nullable().optional(),
      cards: z
        .array(
          z.object({
            front: z.string().trim().min(1).max(2000),
            back: z.string().trim().min(1).max(4000),
            difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).optional().default('MEDIUM'),
          })
        )
        .optional()
        .default([]),
    })
    .strict(),
});

export const GenerateDeckSchema = z.object({
  body: z
    .object({
      title: z.string().trim().min(1).max(150).optional(),
      notebookId: z.number().int().positive().optional(),
      pageId: z.number().int().positive().optional(),
      documentId: z.number().int().positive().optional(),
      sourceText: z.string().max(24000).optional(),
      count: z.number().int().min(2).max(20).optional().default(8),
    })
    .strict(),
});

export const AddCardSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
  body: z
    .object({
      front: z.string().trim().min(1).max(2000),
      back: z.string().trim().min(1).max(4000),
      difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).optional().default('MEDIUM'),
    })
    .strict(),
});

export const UpdateCardSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
  body: z
    .object({
      front: z.string().trim().min(1).max(2000).optional(),
      back: z.string().trim().min(1).max(4000).optional(),
      difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).optional(),
      isFavorite: z.boolean().optional(),
    })
    .strict(),
});

export const ReviewCardSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
  body: z
    .object({
      quality: z.number().int().min(0).max(5), // SM-2 quality 0..5
    })
    .strict(),
});

export const GenerateQuizSchema = z.object({
  body: z
    .object({
      title: z.string().trim().min(1).max(150).optional(),
      notebookId: z.number().int().positive().optional(),
      pageId: z.number().int().positive().optional(),
      sourceText: z.string().max(24000).optional(),
      count: z.number().int().min(2).max(15).optional().default(6),
      types: z
        .array(z.enum(['mcq', 'true_false', 'short_answer', 'fill_blank']))
        .optional()
        .default(['mcq', 'true_false', 'short_answer', 'fill_blank']),
    })
    .strict(),
});

export const SubmitQuizSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
  body: z
    .object({
      answers: z.record(z.string()),
    })
    .strict(),
});

export const SaveMindMapSchema = z.object({
  body: z
    .object({
      title: z.string().trim().min(1).max(150),
      notebookId: z.number().int().positive().nullable().optional(),
      nodes: z.array(z.record(z.unknown())).default([]),
      edges: z.array(z.record(z.unknown())).default([]),
    })
    .strict(),
});

export const UpdateMindMapSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
  body: z
    .object({
      title: z.string().trim().min(1).max(150).optional(),
      nodes: z.array(z.record(z.unknown())).optional(),
      edges: z.array(z.record(z.unknown())).optional(),
    })
    .strict(),
});

export const GenerateMindMapSchema = z.object({
  body: z
    .object({
      title: z.string().trim().min(1).max(150).optional(),
      notebookId: z.number().int().positive().optional(),
      sourceText: z.string().max(24000).optional(),
    })
    .strict(),
});
