import { Router } from 'express';
import { authenticate } from '@/middlewares/auth.middleware';
import { validate } from '@/middlewares/validation.middleware';
import { aiController } from './controller';
import {
  AnalyzeDiagramSchema,
  ContextualActionSchema,
  ConversationParamsSchema,
  CreateConversationSchema,
  KnowledgeQuerySchema,
  ListConversationsSchema,
  MessageFeedbackSchema,
  SendMessageSchema,
} from './validation';

const router = Router();
router.use(authenticate);

router.get('/conversations', validate(ListConversationsSchema), aiController.listConversations);
router.post('/conversations', validate(CreateConversationSchema), aiController.createConversation);
router.get('/conversations/:id', validate(ConversationParamsSchema), aiController.getConversation);
router.delete(
  '/conversations/:id',
  validate(ConversationParamsSchema),
  aiController.deleteConversation
);
router.post('/conversations/:id/messages', validate(SendMessageSchema), aiController.sendMessage);
router.patch('/messages/:id/feedback', validate(MessageFeedbackSchema), aiController.feedback);
router.post('/contextual', validate(ContextualActionSchema), aiController.contextual);
router.post('/analyze-diagram', validate(AnalyzeDiagramSchema), aiController.analyzeDiagram);
router.post('/knowledge-query', validate(KnowledgeQuerySchema), aiController.knowledgeQuery);

export default router;
