import { Router } from 'express';
import { authenticate } from '@/middlewares/auth.middleware';
import { validate } from '@/middlewares/validation.middleware';
import { automationsController } from './controller';
import {
  AutomationParamsSchema,
  CreateAutomationSchema,
  UpdateAutomationSchema,
} from './validation';

const router = Router();
router.use(authenticate);

router.get('/', automationsController.list);
router.post('/', validate(CreateAutomationSchema), automationsController.create);
router.get('/:id', validate(AutomationParamsSchema), automationsController.getById);
router.patch('/:id', validate(UpdateAutomationSchema), automationsController.update);
router.post('/:id/toggle', validate(AutomationParamsSchema), automationsController.toggle);
router.post('/:id/duplicate', validate(AutomationParamsSchema), automationsController.duplicate);
router.post('/:id/run', validate(AutomationParamsSchema), automationsController.runNow);
router.get('/:id/runs', validate(AutomationParamsSchema), automationsController.listRuns);
router.delete('/:id', validate(AutomationParamsSchema), automationsController.remove);

export default router;
