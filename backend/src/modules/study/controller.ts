import { Request, Response } from 'express';
import { FlashcardDifficulty } from '@prisma/client';
import { catchAsync } from '@/utils/async';
import { sendSuccess } from '@/utils/response';
import { getAuthenticatedUserId } from '@/middlewares/auth.middleware';
import { HTTP_STATUS } from '@/constants';
import { studyService } from './service';

export class StudyController {
  listDecks = catchAsync(async (req: Request, res: Response) => {
    const decks = await studyService.listDecks(getAuthenticatedUserId(req));
    return sendSuccess(res, 'Flashcard decks retrieved', decks);
  });

  createDeck = catchAsync(async (req: Request, res: Response) => {
    const deck = await studyService.createDeck(
      getAuthenticatedUserId(req),
      req.body as {
        title: string;
        description?: string;
        notebookId?: number | null;
        cards: Array<{ front: string; back: string; difficulty: FlashcardDifficulty }>;
      }
    );
    return sendSuccess(res, 'Deck created', deck, undefined, HTTP_STATUS.CREATED);
  });

  generateDeck = catchAsync(async (req: Request, res: Response) => {
    const deck = await studyService.generateDeck(
      getAuthenticatedUserId(req),
      req.body as Parameters<typeof studyService.generateDeck>[1]
    );
    return sendSuccess(res, 'Flashcards generated', deck, undefined, HTTP_STATUS.CREATED);
  });

  addCard = catchAsync(async (req: Request, res: Response) => {
    const card = await studyService.addCard(
      getAuthenticatedUserId(req),
      req.params.id,
      req.body as { front: string; back: string; difficulty: FlashcardDifficulty }
    );
    return sendSuccess(res, 'Card added', card, undefined, HTTP_STATUS.CREATED);
  });

  updateCard = catchAsync(async (req: Request, res: Response) => {
    const card = await studyService.updateCard(
      getAuthenticatedUserId(req),
      req.params.id,
      req.body as {
        front?: string;
        back?: string;
        difficulty?: FlashcardDifficulty;
        isFavorite?: boolean;
      }
    );
    return sendSuccess(res, 'Card updated', card);
  });

  reviewCard = catchAsync(async (req: Request, res: Response) => {
    const { quality } = req.body as { quality: number };
    const card = await studyService.reviewCard(getAuthenticatedUserId(req), req.params.id, quality);
    return sendSuccess(res, 'Card review recorded', card);
  });

  deleteCard = catchAsync(async (req: Request, res: Response) => {
    await studyService.deleteCard(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Card deleted');
  });

  deleteDeck = catchAsync(async (req: Request, res: Response) => {
    await studyService.deleteDeck(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Deck deleted');
  });

  listQuizzes = catchAsync(async (req: Request, res: Response) => {
    const quizzes = await studyService.listQuizzes(getAuthenticatedUserId(req));
    return sendSuccess(res, 'Quizzes retrieved', quizzes);
  });

  getQuiz = catchAsync(async (req: Request, res: Response) => {
    const quiz = await studyService.getQuiz(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Quiz retrieved', quiz);
  });

  generateQuiz = catchAsync(async (req: Request, res: Response) => {
    const quiz = await studyService.generateQuiz(
      getAuthenticatedUserId(req),
      req.body as Parameters<typeof studyService.generateQuiz>[1]
    );
    return sendSuccess(res, 'Quiz generated', quiz, undefined, HTTP_STATUS.CREATED);
  });

  submitQuiz = catchAsync(async (req: Request, res: Response) => {
    const { answers } = req.body as { answers: Record<string, string> };
    const result = await studyService.submitQuiz(
      getAuthenticatedUserId(req),
      req.params.id,
      answers
    );
    return sendSuccess(res, 'Quiz graded', result);
  });

  deleteQuiz = catchAsync(async (req: Request, res: Response) => {
    await studyService.deleteQuiz(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Quiz deleted');
  });

  listMindMaps = catchAsync(async (req: Request, res: Response) => {
    const maps = await studyService.listMindMaps(getAuthenticatedUserId(req));
    return sendSuccess(res, 'Mind maps retrieved', maps);
  });

  saveMindMap = catchAsync(async (req: Request, res: Response) => {
    const mm = await studyService.saveMindMap(
      getAuthenticatedUserId(req),
      req.body as Parameters<typeof studyService.saveMindMap>[1]
    );
    return sendSuccess(res, 'Mind map saved', mm, undefined, HTTP_STATUS.CREATED);
  });

  updateMindMap = catchAsync(async (req: Request, res: Response) => {
    const mm = await studyService.updateMindMap(
      getAuthenticatedUserId(req),
      req.params.id,
      req.body as Parameters<typeof studyService.updateMindMap>[2]
    );
    return sendSuccess(res, 'Mind map updated', mm);
  });

  generateMindMap = catchAsync(async (req: Request, res: Response) => {
    const mm = await studyService.generateMindMap(
      getAuthenticatedUserId(req),
      req.body as Parameters<typeof studyService.generateMindMap>[1]
    );
    return sendSuccess(res, 'Mind map generated', mm, undefined, HTTP_STATUS.CREATED);
  });

  deleteMindMap = catchAsync(async (req: Request, res: Response) => {
    await studyService.deleteMindMap(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Mind map deleted');
  });

  knowledgeGraph = catchAsync(async (req: Request, res: Response) => {
    const graph = await studyService.getKnowledgeGraph(getAuthenticatedUserId(req));
    return sendSuccess(res, 'Knowledge graph retrieved', graph);
  });
}

export const studyController = new StudyController();
