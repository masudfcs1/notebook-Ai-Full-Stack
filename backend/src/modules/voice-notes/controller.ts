import { Request, Response } from 'express';
import { catchAsync } from '@/utils/async';
import { sendSuccess } from '@/utils/response';
import { getAuthenticatedUserId } from '@/middlewares/auth.middleware';
import { HTTP_STATUS } from '@/constants';
import { voiceNotesService } from './service';

export class VoiceNotesController {
  list = catchAsync(async (req: Request, res: Response) => {
    const notes = await voiceNotesService.list(
      getAuthenticatedUserId(req),
      req.query as { notebookId?: string; search?: string }
    );
    return sendSuccess(res, 'Voice notes retrieved', notes);
  });

  upload = catchAsync(async (req: Request, res: Response) => {
    if (!req.file) {
      return res.status(HTTP_STATUS.BAD_REQUEST).json({
        success: false,
        message: 'No audio recording uploaded',
      });
    }
    const note = await voiceNotesService.upload(
      getAuthenticatedUserId(req),
      req.file,
      req.body as {
        title?: string;
        notebookId?: string;
        pageId?: string;
        durationSeconds?: string;
        liveTranscript?: string;
      }
    );
    return sendSuccess(res, 'Voice note saved', note, undefined, HTTP_STATUS.CREATED);
  });

  update = catchAsync(async (req: Request, res: Response) => {
    const note = await voiceNotesService.update(
      getAuthenticatedUserId(req),
      req.params.id,
      req.body as {
        title?: string;
        transcript?: string;
        notebookId?: number | null;
        pageId?: number | null;
      }
    );
    return sendSuccess(res, 'Voice note updated', note);
  });

  transcribe = catchAsync(async (req: Request, res: Response) => {
    const result = await voiceNotesService.transcribe(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Voice note transcribed', result);
  });

  summarize = catchAsync(async (req: Request, res: Response) => {
    const result = await voiceNotesService.summarize(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Voice note summarized', result);
  });

  remove = catchAsync(async (req: Request, res: Response) => {
    await voiceNotesService.remove(getAuthenticatedUserId(req), req.params.id);
    return sendSuccess(res, 'Voice note deleted');
  });
}

export const voiceNotesController = new VoiceNotesController();
