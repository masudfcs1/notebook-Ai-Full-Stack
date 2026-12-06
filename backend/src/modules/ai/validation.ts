import { z } from 'zod';
import { INKFOLIO_CONTEXTUAL_AI_ACTIONS } from '@inkfolio/shared';

export const ListConversationsSchema = z.object({
  query: z.object({
    notebookId: z.string().regex(/^\d+$/).optional(),
  }),
});

export const CreateConversationSchema = z.object({
  body: z
    .object({
      notebookId: z.number().int().positive().nullable().optional(),
      title: z.string().trim().min(1).max(160).optional().default('New AI Conversation'),
    })
    .strict(),
});

export const ConversationParamsSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
});

export const SendMessageSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
  body: z
    .object({
      content: z.string().trim().min(1).max(16000),
      pageId: z.number().int().positive().optional(),
      selectedText: z.string().max(16000).optional(),
      documentIds: z.array(z.number().int().positive()).max(10).optional(),
      attachmentText: z.string().max(24000).optional(),
      imageDataUrl: z.string().max(2000000).optional(),
      stream: z.boolean().optional().default(false),
    })
    .strict(),
});

export const MessageFeedbackSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
  body: z
    .object({
      feedback: z.enum(['UP', 'DOWN']).nullable(),
    })
    .strict(),
});

export const ContextualActionSchema = z.object({
  body: z
    .object({
      action: z.enum(INKFOLIO_CONTEXTUAL_AI_ACTIONS),
      text: z.string().trim().min(1).max(20000),
      targetLanguage: z.string().trim().max(40).optional(),
      tone: z.string().trim().max(40).optional(),
      notebookId: z.number().int().positive().optional(),
      pageId: z.number().int().positive().optional(),
    })
    .strict(),
});

export const AnalyzeDiagramSchema = z.object({
  body: z
    .object({
      imageDataUrl: z.string().min(10).max(4000000),
      mode: z.enum(['diagram', 'handwriting', 'equation']).optional().default('diagram'),
      prompt: z.string().trim().max(2000).optional(),
      notebookId: z.number().int().positive().optional(),
    })
    .strict(),
});

export const KnowledgeQuerySchema = z.object({
  body: z
    .object({
      query: z.string().trim().min(2).max(2000),
      notebookId: z.number().int().positive().optional(),
    })
    .strict(),
});
