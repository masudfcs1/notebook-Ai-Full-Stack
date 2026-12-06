import { Router } from 'express';
import { authenticate } from '@/middlewares/auth.middleware';
import { validate } from '@/middlewares/validation.middleware';
import { handleMulterError, uploadAudio } from '@/middlewares/upload.middleware';
import { voiceNotesController } from './controller';
import { ListVoiceNotesSchema, UpdateVoiceNoteSchema, VoiceNoteParamsSchema } from './validation';

const router = Router();
router.use(authenticate);

router.get('/', validate(ListVoiceNotesSchema), voiceNotesController.list);
router.post('/upload', uploadAudio.single('audio'), handleMulterError, voiceNotesController.upload);
router.patch('/:id', validate(UpdateVoiceNoteSchema), voiceNotesController.update);
router.post('/:id/transcribe', validate(VoiceNoteParamsSchema), voiceNotesController.transcribe);
router.post('/:id/summarize', validate(VoiceNoteParamsSchema), voiceNotesController.summarize);
router.delete('/:id', validate(VoiceNoteParamsSchema), voiceNotesController.remove);

export default router;
