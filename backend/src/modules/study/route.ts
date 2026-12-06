import { Router } from 'express';
import { authenticate } from '@/middlewares/auth.middleware';
import { validate } from '@/middlewares/validation.middleware';
import { studyController } from './controller';
import {
  AddCardSchema,
  CreateDeckSchema,
  GenerateDeckSchema,
  GenerateMindMapSchema,
  GenerateQuizSchema,
  ReviewCardSchema,
  SaveMindMapSchema,
  StudyIdParamsSchema,
  SubmitQuizSchema,
  UpdateCardSchema,
  UpdateMindMapSchema,
} from './validation';

const router = Router();
router.use(authenticate);

// Flashcards
router.get('/decks', studyController.listDecks);
router.post('/decks', validate(CreateDeckSchema), studyController.createDeck);
router.post('/decks/generate', validate(GenerateDeckSchema), studyController.generateDeck);
router.delete('/decks/:id', validate(StudyIdParamsSchema), studyController.deleteDeck);
router.post('/decks/:id/cards', validate(AddCardSchema), studyController.addCard);
router.patch('/cards/:id', validate(UpdateCardSchema), studyController.updateCard);
router.post('/cards/:id/review', validate(ReviewCardSchema), studyController.reviewCard);
router.delete('/cards/:id', validate(StudyIdParamsSchema), studyController.deleteCard);

// Quizzes
router.get('/quizzes', studyController.listQuizzes);
router.post('/quizzes/generate', validate(GenerateQuizSchema), studyController.generateQuiz);
router.get('/quizzes/:id', validate(StudyIdParamsSchema), studyController.getQuiz);
router.post('/quizzes/:id/submit', validate(SubmitQuizSchema), studyController.submitQuiz);
router.delete('/quizzes/:id', validate(StudyIdParamsSchema), studyController.deleteQuiz);

// Mind Maps & Knowledge Graph
router.get('/mindmaps', studyController.listMindMaps);
router.post('/mindmaps', validate(SaveMindMapSchema), studyController.saveMindMap);
router.post('/mindmaps/generate', validate(GenerateMindMapSchema), studyController.generateMindMap);
router.patch('/mindmaps/:id', validate(UpdateMindMapSchema), studyController.updateMindMap);
router.delete('/mindmaps/:id', validate(StudyIdParamsSchema), studyController.deleteMindMap);
router.get('/knowledge-graph', studyController.knowledgeGraph);

export default router;
