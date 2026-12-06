import { Router } from 'express';
import { authenticate } from '@/middlewares/auth.middleware';
import { validate } from '@/middlewares/validation.middleware';
import { preferencesController } from './controller';
import { RevokeSessionParamsSchema, UpdatePreferencesSchema } from './validation';

const router = Router();
router.use(authenticate);

router.get('/', preferencesController.get);
router.patch('/', validate(UpdatePreferencesSchema), preferencesController.update);
router.delete(
  '/sessions/:id',
  validate(RevokeSessionParamsSchema),
  preferencesController.revokeSession
);
router.get('/export-data', preferencesController.exportData);

export default router;
