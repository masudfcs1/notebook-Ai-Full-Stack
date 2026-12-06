import { Router, Request, Response } from 'express';
import { TaskPriority, TaskStatus } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/database';
import { authenticate, getAuthenticatedUserId } from '@/middlewares/auth.middleware';
import { validate } from '@/middlewares/validation.middleware';
import { catchAsync } from '@/utils/async';
import { sendSuccess } from '@/utils/response';
import { AppError } from '@/helpers/error.helper';
import { HTTP_STATUS } from '@/constants';
import { assertNotebookAccess, parseIdOrUuid } from '@/shared/notebook-access';

const ListTasksSchema = z.object({
  query: z.object({
    status: z.enum(['TODO', 'IN_PROGRESS', 'DONE']).optional(),
    priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
    notebookId: z.string().regex(/^\d+$/).optional(),
  }),
});

const CreateTaskSchema = z.object({
  body: z
    .object({
      title: z.string().trim().min(1).max(200),
      description: z.string().trim().max(4000).optional(),
      notebookId: z.number().int().positive().nullable().optional(),
      pageId: z.number().int().positive().nullable().optional(),
      dueDate: z.string().datetime().nullable().optional(),
      reminderAt: z.string().datetime().nullable().optional(),
      priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional().default('MEDIUM'),
      status: z.enum(['TODO', 'IN_PROGRESS', 'DONE']).optional().default('TODO'),
      tags: z.array(z.string().trim().min(1).max(30)).max(10).optional().default([]),
    })
    .strict(),
});

const UpdateTaskSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
  body: z
    .object({
      title: z.string().trim().min(1).max(200).optional(),
      description: z.string().trim().max(4000).nullable().optional(),
      notebookId: z.number().int().positive().nullable().optional(),
      dueDate: z.string().datetime().nullable().optional(),
      reminderAt: z.string().datetime().nullable().optional(),
      priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
      status: z.enum(['TODO', 'IN_PROGRESS', 'DONE']).optional(),
      tags: z.array(z.string().trim().min(1).max(30)).max(10).optional(),
    })
    .strict(),
});

const TaskParamsSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
});

const router = Router();
router.use(authenticate);

router.get(
  '/',
  validate(ListTasksSchema),
  catchAsync(async (req: Request, res: Response) => {
    const userId = getAuthenticatedUserId(req);
    const { status, priority, notebookId } = req.query as {
      status?: TaskStatus;
      priority?: TaskPriority;
      notebookId?: string;
    };
    const tasks = await prisma.task.findMany({
      where: {
        userId,
        ...(status ? { status } : {}),
        ...(priority ? { priority } : {}),
        ...(notebookId ? { notebookId: Number(notebookId) } : {}),
      },
      orderBy: [{ status: 'asc' }, { dueDate: 'asc' }, { createdAt: 'desc' }],
      include: { notebook: { select: { id: true, title: true } } },
    });
    return sendSuccess(res, 'Tasks retrieved', tasks);
  })
);

router.post(
  '/',
  validate(CreateTaskSchema),
  catchAsync(async (req: Request, res: Response) => {
    const userId = getAuthenticatedUserId(req);
    const body = req.body as z.infer<typeof CreateTaskSchema>['body'];
    if (body.notebookId) {
      await assertNotebookAccess(body.notebookId, userId, 'VIEWER');
    }
    const task = await prisma.task.create({
      data: {
        userId,
        title: body.title,
        description: body.description,
        notebookId: body.notebookId ?? null,
        pageId: body.pageId ?? null,
        dueDate: body.dueDate ? new Date(body.dueDate) : null,
        reminderAt: body.reminderAt ? new Date(body.reminderAt) : null,
        priority: body.priority,
        status: body.status,
        tags: body.tags,
        completedAt: body.status === 'DONE' ? new Date() : null,
      },
      include: { notebook: { select: { id: true, title: true } } },
    });
    return sendSuccess(res, 'Task created', task, undefined, HTTP_STATUS.CREATED);
  })
);

router.patch(
  '/:id',
  validate(UpdateTaskSchema),
  catchAsync(async (req: Request, res: Response) => {
    const userId = getAuthenticatedUserId(req);
    const existing = await prisma.task.findFirst({
      where: { ...parseIdOrUuid(req.params.id), userId },
    });
    if (!existing) throw AppError.notFound('Task not found');

    const body = req.body as z.infer<typeof UpdateTaskSchema>['body'];
    const updated = await prisma.task.update({
      where: { id: existing.id },
      data: {
        ...(body.title !== undefined && { title: body.title }),
        ...(body.description !== undefined && { description: body.description }),
        ...(body.notebookId !== undefined && { notebookId: body.notebookId }),
        ...(body.dueDate !== undefined && {
          dueDate: body.dueDate ? new Date(body.dueDate) : null,
        }),
        ...(body.reminderAt !== undefined && {
          reminderAt: body.reminderAt ? new Date(body.reminderAt) : null,
        }),
        ...(body.priority !== undefined && { priority: body.priority }),
        ...(body.status !== undefined && {
          status: body.status,
          completedAt: body.status === 'DONE' ? new Date() : null,
        }),
        ...(body.tags !== undefined && { tags: body.tags }),
      },
      include: { notebook: { select: { id: true, title: true } } },
    });
    return sendSuccess(res, 'Task updated', updated);
  })
);

router.delete(
  '/:id',
  validate(TaskParamsSchema),
  catchAsync(async (req: Request, res: Response) => {
    const userId = getAuthenticatedUserId(req);
    const existing = await prisma.task.findFirst({
      where: { ...parseIdOrUuid(req.params.id), userId },
    });
    if (!existing) throw AppError.notFound('Task not found');
    await prisma.task.delete({ where: { id: existing.id } });
    return sendSuccess(res, 'Task deleted');
  })
);

export const tasksRoutes = router;
