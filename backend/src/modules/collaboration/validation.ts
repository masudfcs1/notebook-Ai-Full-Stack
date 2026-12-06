import { z } from 'zod';

export const NotebookCollabParamsSchema = z.object({
  params: z.object({ notebookId: z.string().min(1) }),
});

export const ShareParamsSchema = z.object({
  params: z.object({ shareId: z.string().regex(/^\d+$/) }),
});

export const SharedTokenParamsSchema = z.object({
  params: z.object({ token: z.string().min(8) }),
});

export const CreateShareSchema = z.object({
  params: z.object({ notebookId: z.string().min(1) }),
  body: z
    .object({
      email: z.string().trim().email().optional(),
      permission: z.enum(['EDITOR', 'COMMENTER', 'VIEWER']).default('VIEWER'),
      isPublicLink: z.boolean().optional().default(false),
    })
    .strict(),
});

export const UpdateShareSchema = z.object({
  params: z.object({ shareId: z.string().regex(/^\d+$/) }),
  body: z
    .object({
      permission: z.enum(['EDITOR', 'COMMENTER', 'VIEWER']),
    })
    .strict(),
});

export const CreateCommentSchema = z.object({
  params: z.object({ notebookId: z.string().min(1) }),
  body: z
    .object({
      pageId: z.number().int().positive().optional(),
      content: z.string().trim().min(1).max(4000),
      mentions: z.array(z.string().trim()).optional().default([]),
      position: z.record(z.unknown()).optional().default({}),
    })
    .strict(),
});

export const UpdateCommentSchema = z.object({
  params: z.object({ commentId: z.string().regex(/^\d+$/) }),
  body: z
    .object({
      content: z.string().trim().min(1).max(4000).optional(),
      resolved: z.boolean().optional(),
    })
    .strict(),
});

export const CommentParamsSchema = z.object({
  params: z.object({ commentId: z.string().regex(/^\d+$/) }),
});
