import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '@/database';
import { authenticate, getAuthenticatedUserId } from '@/middlewares/auth.middleware';
import { validate } from '@/middlewares/validation.middleware';
import { catchAsync } from '@/utils/async';
import { sendSuccess } from '@/utils/response';
import { AppError } from '@/helpers/error.helper';
import { parseIdOrUuid } from '@/shared/notebook-access';

const ListNotificationsSchema = z.object({
  query: z.object({
    unreadOnly: z.enum(['true', 'false']).optional(),
    type: z.string().trim().optional(),
  }),
});

const NotificationParamsSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
});

const router = Router();
router.use(authenticate);

router.get(
  '/',
  validate(ListNotificationsSchema),
  catchAsync(async (req: Request, res: Response) => {
    const userId = getAuthenticatedUserId(req);
    const { unreadOnly, type } = req.query as { unreadOnly?: string; type?: string };

    const [items, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: {
          userId,
          ...(unreadOnly === 'true' ? { isRead: false } : {}),
          ...(type ? { type: { startsWith: type } } : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      prisma.notification.count({ where: { userId, isRead: false } }),
    ]);

    return sendSuccess(res, 'Notifications retrieved', { items, unreadCount });
  })
);

router.patch(
  '/:id/read',
  validate(NotificationParamsSchema),
  catchAsync(async (req: Request, res: Response) => {
    const userId = getAuthenticatedUserId(req);
    const item = await prisma.notification.findFirst({
      where: { ...parseIdOrUuid(req.params.id), userId },
    });
    if (!item) throw AppError.notFound('Notification not found');
    const updated = await prisma.notification.update({
      where: { id: item.id },
      data: { isRead: true },
    });
    return sendSuccess(res, 'Notification marked as read', updated);
  })
);

router.post(
  '/read-all',
  catchAsync(async (req: Request, res: Response) => {
    await prisma.notification.updateMany({
      where: { userId: getAuthenticatedUserId(req), isRead: false },
      data: { isRead: true },
    });
    return sendSuccess(res, 'All notifications marked as read');
  })
);

router.delete(
  '/:id',
  validate(NotificationParamsSchema),
  catchAsync(async (req: Request, res: Response) => {
    const userId = getAuthenticatedUserId(req);
    const item = await prisma.notification.findFirst({
      where: { ...parseIdOrUuid(req.params.id), userId },
    });
    if (!item) throw AppError.notFound('Notification not found');
    await prisma.notification.delete({ where: { id: item.id } });
    return sendSuccess(res, 'Notification deleted');
  })
);

export const notificationsRoutes = router;
