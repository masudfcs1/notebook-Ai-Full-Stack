import { Router } from 'express';
import { authenticate } from '@/middlewares/auth.middleware';
import { validate } from '@/middlewares/validation.middleware';
import { handleMulterError, uploadImage } from '@/middlewares/upload.middleware';
import { pagesController } from './controller';
import {
  CreatePageSchema,
  NotebookPagesParamsSchema,
  PageParamsSchema,
  ReorderPagesSchema,
  UpdatePageSchema,
} from './validation';

const router = Router();
router.use(authenticate);

router.post(
  '/upload-image',
  uploadImage.single('image'),
  handleMulterError,
  pagesController.uploadAsset
);
router.get(
  '/notebooks/:notebookId',
  validate(NotebookPagesParamsSchema),
  pagesController.listByNotebook
);
router.post('/notebooks/:notebookId', validate(CreatePageSchema), pagesController.create);
router.post(
  '/notebooks/:notebookId/reorder',
  validate(ReorderPagesSchema),
  pagesController.reorder
);
router.get('/:id', validate(PageParamsSchema), pagesController.getById);
router.patch('/:id', validate(UpdatePageSchema), pagesController.update);
router.post('/:id/duplicate', validate(PageParamsSchema), pagesController.duplicate);
router.delete('/:id', validate(PageParamsSchema), pagesController.remove);

export default router;
