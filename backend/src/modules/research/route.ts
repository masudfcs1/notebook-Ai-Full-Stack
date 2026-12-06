import { Router } from 'express';
import { authenticate } from '@/middlewares/auth.middleware';
import { validate } from '@/middlewares/validation.middleware';
import { researchController } from './controller';
import {
  FollowUpResearchSchema,
  ListResearchSchema,
  ResearchParamsSchema,
  StartResearchSchema,
} from './validation';

const router = Router();
router.use(authenticate);

router.get('/', validate(ListResearchSchema), researchController.list);
router.post('/', validate(StartResearchSchema), researchController.start);
router.get('/:id', validate(ResearchParamsSchema), researchController.getById);
router.post('/:id/follow-up', validate(FollowUpResearchSchema), researchController.followUp);
router.delete('/:id', validate(ResearchParamsSchema), researchController.remove);

export default router;
