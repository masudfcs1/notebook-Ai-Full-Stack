import { Router } from 'express';
import { authenticate, optionalAuth } from '@/middlewares/auth.middleware';
import { validate } from '@/middlewares/validation.middleware';
import { templatesController } from './controller';
import { CreateTemplateSchema, ListTemplatesSchema, TemplateParamsSchema } from './validation';

const router = Router();

router.get('/', optionalAuth, validate(ListTemplatesSchema), templatesController.list);

router.use(authenticate);
router.post('/', validate(CreateTemplateSchema), templatesController.create);
router.delete('/:id', validate(TemplateParamsSchema), templatesController.remove);

export default router;
