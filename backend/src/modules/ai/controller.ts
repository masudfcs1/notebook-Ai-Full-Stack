import { Request, Response } from 'express';
import { catchAsync } from '@/utils/async';
import { sendSuccess } from '@/utils/response';
import { getAuthenticatedUserId } from '@/middlewares/auth.middleware';
import { HTTP_STATUS } from '@/constants';
import { aiService } from './service';

export class AiController {
  listConversations = catchAsync(async (req: Request, res: Response) => {
    const query = req.query as { notebookId?: string };
    const conversations = await aiService.listConversations(
      getAuthenticatedUserId(req),
      query.notebookId
    );
    return sendSuccess(res, 'Conversations retrieved', conversations);
  });

  createConversation = catchAsync(async (req: Request, res: Response) => {
    const conv = await aiService.createConversation(
      getAuthenticatedUserId(req),
      req.body as { notebookId?: number | null; title?: string }
    );
    return sendSuccess(res, 'Conversation created', conv, undefined, HTTP_STATUS.CREATED);
  });

  getConversation = catchAsync(async (req: Request, res: Response) => {
    const conv = await aiService.getConversation(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Conversation retrieved', conv);
  });

  deleteConversation = catchAsync(async (req: Request, res: Response) => {
    await aiService.deleteConversation(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Conversation deleted');
  });

  sendMessage = catchAsync(async (req: Request, res: Response) => {
    const body = req.body as {
      content: string;
      pageId?: number;
      selectedText?: string;
      documentIds?: number[];
      attachmentText?: string;
      imageDataUrl?: string;
      stream?: boolean;
    };
    const result = await aiService.sendMessage(getAuthenticatedUserId(req), req.params.id, body);

    if (body.stream) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');

      const chunks = result.assistantMessage.content.match(/.{1,48}(\s|$)|\S+/g) ?? [
        result.assistantMessage.content,
      ];
      for (const chunk of chunks) {
        res.write(`data: ${JSON.stringify({ type: 'delta', delta: chunk })}\n\n`);
      }
      res.write(`data: ${JSON.stringify({ type: 'done', data: result })}\n\n`);
      res.end();
      return;
    }

    return sendSuccess(res, 'Message processed', result, undefined, HTTP_STATUS.CREATED);
  });

  feedback = catchAsync(async (req: Request, res: Response) => {
    const { feedback } = req.body as { feedback: 'UP' | 'DOWN' | null };
    const updated = await aiService.setFeedback(
      getAuthenticatedUserId(req),
      req.params.id,
      feedback
    );
    return sendSuccess(res, 'Feedback saved', updated);
  });

  contextual = catchAsync(async (req: Request, res: Response) => {
    const result = await aiService.contextualAction(
      getAuthenticatedUserId(req),
      req.body as Parameters<typeof aiService.contextualAction>[1]
    );
    return sendSuccess(res, 'Contextual AI completed', result);
  });

  analyzeDiagram = catchAsync(async (req: Request, res: Response) => {
    const result = await aiService.analyzeDiagram(
      getAuthenticatedUserId(req),
      req.body as Parameters<typeof aiService.analyzeDiagram>[1]
    );
    return sendSuccess(res, 'Diagram analyzed', result);
  });

  knowledgeQuery = catchAsync(async (req: Request, res: Response) => {
    const result = await aiService.knowledgeQuery(
      getAuthenticatedUserId(req),
      req.body as { query: string; notebookId?: number }
    );
    return sendSuccess(res, 'Knowledge search completed', result);
  });
}

export const aiController = new AiController();
