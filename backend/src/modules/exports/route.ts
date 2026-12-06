import { Router } from 'express';
import { authenticate } from '@/middlewares/auth.middleware';
import { validate } from '@/middlewares/validation.middleware';
import { exportsController } from './controller';
import { CreateExportSchema, ExportParamsSchema } from './validation';

const router = Router();
router.use(authenticate);

router.get('/', exportsController.list);
router.post('/notebooks/:notebookId', validate(CreateExportSchema), exportsController.create);
router.get('/:id', validate(ExportParamsSchema), exportsController.getById);

export default router;
