import { Router } from 'express';
import { authenticate, optionalAuth } from '@/middlewares/auth.middleware';
import { validate } from '@/middlewares/validation.middleware';
import { collaborationController } from './controller';
import {
  CommentParamsSchema,
  CreateCommentSchema,
  CreateShareSchema,
  NotebookCollabParamsSchema,
  SharedTokenParamsSchema,
  ShareParamsSchema,
  UpdateCommentSchema,
  UpdateShareSchema,
} from './validation';

const router = Router();

router.get(
  '/shared/:token',
  optionalAuth,
  validate(SharedTokenParamsSchema),
  collaborationController.resolveToken
);

router.use(authenticate);

router.get(
  '/notebooks/:notebookId/shares',
  validate(NotebookCollabParamsSchema),
  collaborationController.listShares
);
router.post(
  '/notebooks/:notebookId/shares',
  validate(CreateShareSchema),
  collaborationController.createShare
);
router.patch('/shares/:shareId', validate(UpdateShareSchema), collaborationController.updateShare);
router.delete('/shares/:shareId', validate(ShareParamsSchema), collaborationController.removeShare);

router.get(
  '/notebooks/:notebookId/comments',
  validate(NotebookCollabParamsSchema),
  collaborationController.listComments
);
router.post(
  '/notebooks/:notebookId/comments',
  validate(CreateCommentSchema),
  collaborationController.createComment
);
router.patch(
  '/comments/:commentId',
  validate(UpdateCommentSchema),
  collaborationController.updateComment
);
router.delete(
  '/comments/:commentId',
  validate(CommentParamsSchema),
  collaborationController.deleteComment
);

router.get(
  '/notebooks/:notebookId/activity',
  validate(NotebookCollabParamsSchema),
  collaborationController.listActivity
);

export default router;
