import fs from 'fs/promises';
import path from 'path';
import { Prisma } from '@prisma/client';
import { prisma } from '@/database';
import { env } from '@/config';
import { AppError } from '@/helpers/error.helper';
import { assertNotebookAccess, parseIdOrUuid } from '@/shared/notebook-access';
import { aiProviderService } from '@/shared/ai-provider.service';
import { getUserAiKeys } from '@/modules/preferences';
import { removeUploadByUrl } from '@/utils/file';

export class VoiceNotesService {
  async list(userId: number, query: { notebookId?: string; search?: string }) {
    return prisma.voiceNote.findMany({
      where: {
        userId,
        ...(query.notebookId ? { notebookId: Number(query.notebookId) } : {}),
        ...(query.search
          ? {
              OR: [
                { title: { contains: query.search, mode: 'insensitive' } },
                { transcript: { contains: query.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async upload(
    userId: number,
    file: Express.Multer.File,
    body: {
      title?: string;
      notebookId?: string;
      pageId?: string;
      durationSeconds?: string;
      liveTranscript?: string;
    }
  ) {
    let notebookId: number | null = null;
    if (body.notebookId && /^\d+$/.test(body.notebookId)) {
      const { notebook } = await assertNotebookAccess(Number(body.notebookId), userId, 'EDITOR');
      notebookId = notebook.id;
    }

    const pageId = body.pageId && /^\d+$/.test(body.pageId) ? Number(body.pageId) : null;
    const durationSeconds =
      body.durationSeconds && /^\d+$/.test(body.durationSeconds) ? Number(body.durationSeconds) : 0;

    const audioUrl = `/uploads/audio/${file.filename}`;
    const storagePath = path.resolve(env.UPLOAD_PATH, 'audio', file.filename);
    const liveTranscript = body.liveTranscript?.trim() || null;

    return prisma.voiceNote.create({
      data: {
        userId,
        notebookId,
        pageId,
        title: body.title?.trim() || `Voice Note ${new Date().toLocaleTimeString()}`,
        audioUrl,
        storagePath,
        mimeType: file.mimetype,
        durationSeconds,
        transcript: liveTranscript,
        status: liveTranscript ? 'READY' : 'RECORDED',
      },
    });
  }

  async getById(userId: number, idOrUuid: string) {
    const where = parseIdOrUuid(idOrUuid);
    const note = await prisma.voiceNote.findFirst({ where: { ...where, userId } });
    if (!note) throw AppError.notFound('Voice note not found');
    return note;
  }

  async update(
    userId: number,
    idOrUuid: string,
    data: {
      title?: string;
      transcript?: string;
      notebookId?: number | null;
      pageId?: number | null;
    }
  ) {
    const note = await this.getById(userId, idOrUuid);
    return prisma.voiceNote.update({
      where: { id: note.id },
      data: {
        ...(data.title !== undefined && { title: data.title }),
        ...(data.transcript !== undefined && {
          transcript: data.transcript,
          status: data.transcript.trim() ? 'READY' : note.status,
        }),
        ...(data.notebookId !== undefined && { notebookId: data.notebookId }),
        ...(data.pageId !== undefined && { pageId: data.pageId }),
      },
    });
  }

  async transcribe(userId: number, idOrUuid: string) {
    const note = await this.getById(userId, idOrUuid);
    const userKeys = await getUserAiKeys(userId);
    const fishKey = userKeys.fishAudioApiKey ?? env.FISH_AUDIO_API_KEY;
    const openaiKey = userKeys.openaiApiKey ?? env.OPENAI_API_KEY;

    if (!fishKey && !openaiKey) {
      await prisma.voiceNote.update({
        where: { id: note.id },
        data: {
          status: note.transcript ? 'READY' : 'FAILED',
          errorMessage:
            'Fish Audio API key (FISH_AUDIO_API_KEY) or OpenAI Whisper key is required for server-side speech-to-text.',
        },
      });
      throw AppError.serviceUnavailable(
        'Speech-to-text provider not configured. Add FISH_AUDIO_API_KEY or OPENAI_API_KEY in backend .env or Settings → Connected Services.'
      );
    }

    await prisma.voiceNote.update({
      where: { id: note.id },
      data: { status: 'TRANSCRIBING', errorMessage: null },
    });

    try {
      const audioBuffer = await fs.readFile(note.storagePath);
      const blob = new Blob([audioBuffer], { type: note.mimeType.split(';')[0] || 'audio/webm' });
      const form = new FormData();
      let transcriptText = '';
      let providerUsed = 'fish-audio';

      if (fishKey) {
        form.append('audio', blob, path.basename(note.storagePath));
        const res = await fetch('https://api.fish.audio/v1/asr', {
          method: 'POST',
          headers: { Authorization: `Bearer ${fishKey}` },
          body: form,
        });
        if (!res.ok) {
          const errText = await res.text();
          throw new Error(`Fish Audio ASR failed (${res.status}): ${errText.slice(0, 200)}`);
        }
        const json = (await res.json()) as { text?: string };
        transcriptText = json.text?.trim() ?? '';
      } else if (openaiKey) {
        providerUsed = 'openai-whisper';
        form.append('file', blob, path.basename(note.storagePath));
        form.append('model', 'whisper-1');
        const baseUrl = (env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/+$/, '');
        const res = await fetch(`${baseUrl}/audio/transcriptions`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${openaiKey}` },
          body: form,
        });
        if (!res.ok) {
          const errText = await res.text();
          throw new Error(`Whisper ASR failed (${res.status}): ${errText.slice(0, 200)}`);
        }
        const json = (await res.json()) as { text?: string };
        transcriptText = json.text?.trim() ?? '';
      }

      const updated = await prisma.voiceNote.update({
        where: { id: note.id },
        data: {
          transcript: transcriptText,
          status: 'READY',
          errorMessage: null,
        },
      });

      return { voiceNote: updated, provider: providerUsed };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Transcription failed';
      await prisma.voiceNote.update({
        where: { id: note.id },
        data: { status: 'FAILED', errorMessage: message },
      });
      throw AppError.badGateway(message);
    }
  }

  async summarize(userId: number, idOrUuid: string) {
    const note = await this.getById(userId, idOrUuid);
    if (!note.transcript?.trim()) {
      throw AppError.badRequest('Transcribe or add a transcript to this voice note first');
    }

    const userKeys = await getUserAiKeys(userId);
    const result = await aiProviderService.generateText({
      systemPrompt:
        'Summarize the voice recording transcript concisely and list concrete action items under an "Action Items:" heading.',
      messages: [{ role: 'user', content: `Summarize this voice note:\n\n${note.transcript}` }],
      contextText: note.transcript,
      userKeys,
    });

    const actionLines = result.content
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => /^[-*•\d.]+\s+/.test(l))
      .map((l) => l.replace(/^[-*•\d.]+\s+/, ''));

    const updated = await prisma.voiceNote.update({
      where: { id: note.id },
      data: {
        summary: result.content,
        actionItems: actionLines as Prisma.InputJsonValue,
      },
    });

    return { voiceNote: updated, provider: result.provider };
  }

  async remove(userId: number, idOrUuid: string) {
    const note = await this.getById(userId, idOrUuid);
    await prisma.voiceNote.delete({ where: { id: note.id } });
    await removeUploadByUrl(note.audioUrl);
  }
}

export const voiceNotesService = new VoiceNotesService();
