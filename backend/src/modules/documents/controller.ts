import { Request, Response } from 'express';
import { catchAsync } from '@/utils/async';
import { sendSuccess } from '@/utils/response';
import { getAuthenticatedUserId } from '@/middlewares/auth.middleware';
import { HTTP_STATUS } from '@/constants';
import { documentsService } from './service';

export class DocumentsController {
  list = catchAsync(async (req: Request, res: Response) => {
    const docs = await documentsService.list(
      getAuthenticatedUserId(req),
      req.query as { notebookId?: string; search?: string }
    );
    return sendSuccess(res, 'Documents retrieved', docs);
  });

  upload = catchAsync(async (req: Request, res: Response) => {
    if (!req.file) {
      return res.status(HTTP_STATUS.BAD_REQUEST).json({
        success: false,
        message: 'No document file uploaded',
      });
    }
    const doc = await documentsService.upload(
      getAuthenticatedUserId(req),
      req.file,
      req.body as { title?: string; notebookId?: string }
    );
    return sendSuccess(res, 'Document uploaded', doc, undefined, HTTP_STATUS.CREATED);
  });

  getById = catchAsync(async (req: Request, res: Response) => {
    const doc = await documentsService.getById(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Document retrieved', doc);
  });

  update = catchAsync(async (req: Request, res: Response) => {
    const doc = await documentsService.update(
      getAuthenticatedUserId(req),
      req.params.id,
      req.body as {
        title?: string;
        notebookId?: number | null;
        annotations?: Array<Record<string, unknown>>;
      }
    );
    return sendSuccess(res, 'Document updated', doc);
  });

  summarize = catchAsync(async (req: Request, res: Response) => {
    const result = await documentsService.summarize(
      getAuthenticatedUserId(req),
      req.params.id,
      req.body as { mode: string; pageStart?: number; pageEnd?: number; customPrompt?: string }
    );
    return sendSuccess(res, 'Document analyzed', result);
  });

  insertToNotebook = catchAsync(async (req: Request, res: Response) => {
    const page = await documentsService.insertToNotebook(
      getAuthenticatedUserId(req),
      req.params.id,
      req.body as { notebookId: number; includeSummary: boolean; includeExtractedText: boolean }
    );
    return sendSuccess(
      res,
      'Inserted document into notebook',
      page,
      undefined,
      HTTP_STATUS.CREATED
    );
  });

  remove = catchAsync(async (req: Request, res: Response) => {
    await documentsService.remove(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Document deleted');
  });
}

export const documentsController = new DocumentsController();
