import { Router } from 'express';
import { authenticate } from '@/middlewares/auth.middleware';
import { validate } from '@/middlewares/validation.middleware';
import { foldersController } from './controller';
import { CreateFolderSchema, FolderParamsSchema, UpdateFolderSchema } from './validation';

const router = Router();
router.use(authenticate);

router.get('/', foldersController.list);
router.post('/', validate(CreateFolderSchema), foldersController.create);
router.patch('/:id', validate(UpdateFolderSchema), foldersController.update);
router.delete('/:id', validate(FolderParamsSchema), foldersController.remove);

export default router;
