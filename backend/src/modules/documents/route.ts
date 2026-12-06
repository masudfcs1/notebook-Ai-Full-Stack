import { Router } from 'express';
import { authenticate } from '@/middlewares/auth.middleware';
import { validate } from '@/middlewares/validation.middleware';
import { handleMulterError, uploadDocument } from '@/middlewares/upload.middleware';
import { documentsController } from './controller';
import {
  DocumentParamsSchema,
  InsertDocumentToNotebookSchema,
  ListDocumentsSchema,
  SummarizeDocumentSchema,
  UpdateDocumentSchema,
} from './validation';

const router = Router();
router.use(authenticate);

router.get('/', validate(ListDocumentsSchema), documentsController.list);
router.post(
  '/upload',
  uploadDocument.single('file'),
  handleMulterError,
  documentsController.upload
);
router.get('/:id', validate(DocumentParamsSchema), documentsController.getById);
router.patch('/:id', validate(UpdateDocumentSchema), documentsController.update);
router.post('/:id/summarize', validate(SummarizeDocumentSchema), documentsController.summarize);
router.post(
  '/:id/insert-to-notebook',
  validate(InsertDocumentToNotebookSchema),
  documentsController.insertToNotebook
);
router.delete('/:id', validate(DocumentParamsSchema), documentsController.remove);

export default router;
