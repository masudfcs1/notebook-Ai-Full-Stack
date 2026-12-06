import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '@/database';
import { authenticate, getAuthenticatedUserId } from '@/middlewares/auth.middleware';
import { validate } from '@/middlewares/validation.middleware';
import { catchAsync } from '@/utils/async';
import { sendSuccess } from '@/utils/response';

const SearchSchema = z.object({
  query: z.object({
    q: z.string().trim().min(1).max(200),
    type: z
      .enum([
        'all',
        'notebooks',
        'pages',
        'documents',
        'voice',
        'ai',
        'research',
        'tasks',
        'flashcards',
      ])
      .optional()
      .default('all'),
  }),
});

const router = Router();
router.use(authenticate);

router.get(
  '/',
  validate(SearchSchema),
  catchAsync(async (req: Request, res: Response) => {
    const userId = getAuthenticatedUserId(req);
    const { q, type } = req.query as { q: string; type: string };

    const [
      notebooks,
      pages,
      documents,
      voiceNotes,
      aiMessages,
      researchSessions,
      tasks,
      flashcards,
    ] = await Promise.all([
      type === 'all' || type === 'notebooks'
        ? prisma.notebook.findMany({
            where: {
              ownerId: userId,
              isTrashed: false,
              OR: [
                { title: { contains: q, mode: 'insensitive' } },
                { description: { contains: q, mode: 'insensitive' } },
              ],
            },
            take: 15,
            select: {
              id: true,
              uuid: true,
              title: true,
              description: true,
              coverColor: true,
              lastEditedAt: true,
            },
          })
        : Promise.resolve([]),
      type === 'all' || type === 'pages'
        ? prisma.page.findMany({
            where: {
              notebook: { ownerId: userId, isTrashed: false },
              OR: [
                { title: { contains: q, mode: 'insensitive' } },
                { plainText: { contains: q, mode: 'insensitive' } },
              ],
            },
            take: 20,
            select: {
              id: true,
              notebookId: true,
              title: true,
              pageNumber: true,
              plainText: true,
              notebook: { select: { title: true } },
            },
          })
        : Promise.resolve([]),
      type === 'all' || type === 'documents'
        ? prisma.document.findMany({
            where: {
              userId,
              OR: [
                { title: { contains: q, mode: 'insensitive' } },
                { extractedText: { contains: q, mode: 'insensitive' } },
                { summary: { contains: q, mode: 'insensitive' } },
              ],
            },
            take: 15,
            select: { id: true, title: true, originalName: true, pageCount: true, fileUrl: true },
          })
        : Promise.resolve([]),
      type === 'all' || type === 'voice'
        ? prisma.voiceNote.findMany({
            where: {
              userId,
              OR: [
                { title: { contains: q, mode: 'insensitive' } },
                { transcript: { contains: q, mode: 'insensitive' } },
              ],
            },
            take: 10,
            select: {
              id: true,
              title: true,
              transcript: true,
              durationSeconds: true,
              notebookId: true,
            },
          })
        : Promise.resolve([]),
      type === 'all' || type === 'ai'
        ? prisma.aiMessage.findMany({
            where: {
              conversation: { userId },
              content: { contains: q, mode: 'insensitive' },
            },
            take: 12,
            select: {
              id: true,
              conversationId: true,
              role: true,
              content: true,
              createdAt: true,
              conversation: { select: { title: true, notebookId: true } },
            },
          })
        : Promise.resolve([]),
      type === 'all' || type === 'research'
        ? prisma.researchSession.findMany({
            where: {
              userId,
              OR: [
                { query: { contains: q, mode: 'insensitive' } },
                { summary: { contains: q, mode: 'insensitive' } },
              ],
            },
            take: 10,
            select: { id: true, query: true, summary: true, createdAt: true },
          })
        : Promise.resolve([]),
      type === 'all' || type === 'tasks'
        ? prisma.task.findMany({
            where: {
              userId,
              OR: [
                { title: { contains: q, mode: 'insensitive' } },
                { description: { contains: q, mode: 'insensitive' } },
              ],
            },
            take: 10,
          })
        : Promise.resolve([]),
      type === 'all' || type === 'flashcards'
        ? prisma.flashcard.findMany({
            where: {
              deck: { userId },
              OR: [
                { front: { contains: q, mode: 'insensitive' } },
                { back: { contains: q, mode: 'insensitive' } },
              ],
            },
            take: 10,
            include: { deck: { select: { id: true, title: true } } },
          })
        : Promise.resolve([]),
    ]);

    return sendSuccess(res, 'Search results retrieved', {
      query: q,
      notebooks,
      pages,
      documents,
      voiceNotes,
      aiMessages,
      researchSessions,
      tasks,
      flashcards,
    });
  })
);

export const searchRoutes = router;
