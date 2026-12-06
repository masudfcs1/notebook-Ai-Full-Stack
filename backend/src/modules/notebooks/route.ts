import { Router } from 'express';
import { authenticate } from '@/middlewares/auth.middleware';
import { validate } from '@/middlewares/validation.middleware';
import { handleMulterError, uploadImage } from '@/middlewares/upload.middleware';
import { notebooksController } from './controller';
import {
  CreateNotebookSchema,
  ListNotebooksSchema,
  NotebookParamsSchema,
  ReorderNotebooksSchema,
  UpdateNotebookSchema,
} from './validation';

const router = Router();
router.use(authenticate);

router.get('/dashboard', notebooksController.dashboard);
router.get('/', validate(ListNotebooksSchema), notebooksController.list);
router.post('/', validate(CreateNotebookSchema), notebooksController.create);
router.post('/reorder', validate(ReorderNotebooksSchema), notebooksController.reorder);
router.get('/:id', validate(NotebookParamsSchema), notebooksController.getById);
router.patch('/:id', validate(UpdateNotebookSchema), notebooksController.update);
router.post(
  '/:id/cover',
  validate(NotebookParamsSchema),
  uploadImage.single('cover'),
  handleMulterError,
  notebooksController.uploadCover
);
router.post('/:id/duplicate', validate(NotebookParamsSchema), notebooksController.duplicate);
router.post('/:id/trash', validate(NotebookParamsSchema), notebooksController.trash);
router.post('/:id/restore', validate(NotebookParamsSchema), notebooksController.restore);
router.delete('/:id', validate(NotebookParamsSchema), notebooksController.remove);

export default router;
