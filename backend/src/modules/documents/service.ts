import fs from 'fs/promises';
import path from 'path';
import { Prisma } from '@prisma/client';
import pdfParse from 'pdf-parse';
import { prisma } from '@/database';
import { AppError } from '@/helpers/error.helper';
import { assertNotebookAccess, notifyUser, parseIdOrUuid } from '@/shared/notebook-access';
import { aiProviderService, scoreAndRankSentences } from '@/shared/ai-provider.service';
import { getUserAiKeys } from '@/modules/preferences';
import { removeUploadByUrl } from '@/utils/file';
import { env } from '@/config';

export class DocumentsService {
  private async extractFileText(
    filePath: string,
    mimeType: string
  ): Promise<{ text: string; pageCount: number }> {
    try {
      if (mimeType === 'application/pdf') {
        const buffer = await fs.readFile(filePath);
        const parsed = await pdfParse(buffer);
        return {
          text: parsed.text?.trim() ?? '',
          pageCount: Math.max(parsed.numpages || 1, 1),
        };
      }
      if (mimeType === 'text/plain') {
        const text = await fs.readFile(filePath, 'utf-8');
        return { text: text.trim(), pageCount: 1 };
      }
      return { text: '', pageCount: 1 };
    } catch {
      return { text: '', pageCount: 1 };
    }
  }

  async list(userId: number, query: { notebookId?: string; search?: string }) {
    return prisma.document.findMany({
      where: {
        userId,
        ...(query.notebookId ? { notebookId: Number(query.notebookId) } : {}),
        ...(query.search
          ? {
              OR: [
                { title: { contains: query.search, mode: 'insensitive' } },
                { originalName: { contains: query.search, mode: 'insensitive' } },
                { extractedText: { contains: query.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        uuid: true,
        userId: true,
        notebookId: true,
        title: true,
        originalName: true,
        mimeType: true,
        sizeBytes: true,
        fileUrl: true,
        pageCount: true,
        summary: true,
        status: true,
        annotations: true,
        createdAt: true,
        updatedAt: true,
        notebook: { select: { id: true, title: true } },
      },
    });
  }

  async upload(
    userId: number,
    file: Express.Multer.File,
    body: { title?: string; notebookId?: string }
  ) {
    let notebookId: number | null = null;
    if (body.notebookId && /^\d+$/.test(body.notebookId)) {
      const { notebook } = await assertNotebookAccess(Number(body.notebookId), userId, 'EDITOR');
      notebookId = notebook.id;
    }

    const isImage = file.mimetype.startsWith('image/');
    const subDir = isImage ? 'image' : 'document';
    // Multer already wrote to env.UPLOAD_PATH/document via uploadDocument
    const fileUrl = `/uploads/document/${file.filename}`;
    const storagePath = path.resolve(env.UPLOAD_PATH, 'document', file.filename);
    void subDir;

    const { text, pageCount } = await this.extractFileText(storagePath, file.mimetype);

    const doc = await prisma.document.create({
      data: {
        userId,
        notebookId,
        title: body.title?.trim() || file.originalname.replace(/\.[^/.]+$/, ''),
        originalName: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        fileUrl,
        storagePath,
        pageCount,
        extractedText: text,
        status: 'READY',
      },
      include: {
        notebook: { select: { id: true, title: true } },
      },
    });

    await notifyUser({
      userId,
      type: 'document.ready',
      title: 'Document processed',
      message: `"${doc.title}" (${doc.pageCount} page${doc.pageCount > 1 ? 's' : ''}) is ready for reading and AI analysis.`,
      link: `/documents/${doc.id}`,
      metadata: { documentId: doc.id },
    });

    return doc;
  }

  async getById(userId: number, idOrUuid: string) {
    const where = parseIdOrUuid(idOrUuid);
    const doc = await prisma.document.findFirst({
      where: { ...where, userId },
      include: { notebook: { select: { id: true, title: true } } },
    });
    if (!doc) throw AppError.notFound('Document not found');
    return doc;
  }

  async update(
    userId: number,
    idOrUuid: string,
    data: {
      title?: string;
      notebookId?: number | null;
      annotations?: Array<Record<string, unknown>>;
    }
  ) {
    const doc = await this.getById(userId, idOrUuid);
    if (data.notebookId) {
      await assertNotebookAccess(data.notebookId, userId, 'EDITOR');
    }

    return prisma.document.update({
      where: { id: doc.id },
      data: {
        ...(data.title !== undefined && { title: data.title }),
        ...(data.notebookId !== undefined && { notebookId: data.notebookId }),
        ...(data.annotations !== undefined && {
          annotations: data.annotations as Prisma.InputJsonValue,
        }),
      },
      include: { notebook: { select: { id: true, title: true } } },
    });
  }

  async summarize(
    userId: number,
    idOrUuid: string,
    options: {
      mode: string;
      pageStart?: number;
      pageEnd?: number;
      customPrompt?: string;
    }
  ) {
    const doc = await this.getById(userId, idOrUuid);
    const userKeys = await getUserAiKeys(userId);

    const rawText = doc.extractedText || '';
    if (!rawText && !aiProviderService.hasLlmKey(userKeys)) {
      throw AppError.badRequest(
        'No extractable text was found in this document (e.g. scanned image). Upload a text-based PDF or configure an LLM API key.'
      );
    }

    // Approximate page slicing if pageStart/pageEnd given
    let scopedText = rawText;
    if (doc.pageCount > 1 && (options.pageStart || options.pageEnd)) {
      const charsPerPage = Math.ceil(rawText.length / doc.pageCount);
      const startIdx = ((options.pageStart ?? 1) - 1) * charsPerPage;
      const endIdx = (options.pageEnd ?? doc.pageCount) * charsPerPage;
      scopedText = rawText.slice(startIdx, endIdx);
    }

    const modeInstruction: Record<string, string> = {
      full: 'Provide a clear, structured summary of the entire document with main themes and conclusions.',
      pages: `Summarize pages ${options.pageStart ?? 1} to ${options.pageEnd ?? doc.pageCount} concisely.`,
      chapter: 'Break the document into logical sections/chapters and summarize each.',
      key_points: 'Extract the top key takeaways as bullet points.',
      definitions: 'Identify and define all important terms, concepts, and formulas.',
      action_items: 'Extract concrete action items, recommendations, and next steps.',
      study_notes: 'Turn this material into structured study notes with headings and key facts.',
      qa: 'Generate 6 high-value questions and answers based strictly on the document.',
      explain: 'Explain the complex sections of this document in clear, accessible language.',
      executive:
        'Write an executive summary covering context, key findings, and strategic implications.',
    };

    const userPrompt =
      options.customPrompt?.trim() || modeInstruction[options.mode] || modeInstruction.full;

    const result = await aiProviderService.generateText({
      systemPrompt:
        'You are Inkfolio Document Intelligence. Always cite exact document sections or page context when available and never fabricate information outside the provided text.',
      messages: [{ role: 'user', content: `${userPrompt}\n\nDocument Title: ${doc.title}` }],
      contextText: scopedText,
      citations: [
        {
          sourceType: 'document',
          sourceId: doc.id,
          title: doc.title,
          excerpt:
            scoreAndRankSentences(scopedText, userPrompt, 2).join(' ') || scopedText.slice(0, 240),
          pageNumber: options.pageStart ?? 1,
        },
      ],
      userKeys,
    });

    const updated = await prisma.document.update({
      where: { id: doc.id },
      data: { summary: result.content },
    });

    return {
      document: updated,
      analysis: result.content,
      provider: result.provider,
      model: result.model,
      citations: result.citations,
    };
  }

  async insertToNotebook(
    userId: number,
    idOrUuid: string,
    body: { notebookId: number; includeSummary: boolean; includeExtractedText: boolean }
  ) {
    const doc = await this.getById(userId, idOrUuid);
    const { notebook } = await assertNotebookAccess(body.notebookId, userId, 'EDITOR');

    const lastPage = await prisma.page.findFirst({
      where: { notebookId: notebook.id },
      orderBy: { sortOrder: 'desc' },
    });
    const nextOrder = (lastPage?.sortOrder ?? -1) + 1;

    const blocks: Array<Record<string, unknown>> = [
      {
        type: 'heading',
        attrs: { level: 2 },
        content: [{ type: 'text', text: `Document: ${doc.title}` }],
      },
    ];

    if (body.includeSummary && doc.summary) {
      blocks.push({
        type: 'heading',
        attrs: { level: 3 },
        content: [{ type: 'text', text: 'Summary' }],
      });
      for (const line of doc.summary.split('\n').filter(Boolean)) {
        blocks.push({ type: 'paragraph', content: [{ type: 'text', text: line }] });
      }
    }

    if (body.includeExtractedText && doc.extractedText) {
      blocks.push({
        type: 'heading',
        attrs: { level: 3 },
        content: [{ type: 'text', text: 'Extracted Excerpts' }],
      });
      for (const line of doc.extractedText.slice(0, 8000).split('\n').filter(Boolean)) {
        blocks.push({ type: 'paragraph', content: [{ type: 'text', text: line }] });
      }
    }

    const richText = { type: 'doc', content: blocks };
    const page = await prisma.page.create({
      data: {
        notebookId: notebook.id,
        title: doc.title,
        pageNumber: nextOrder + 1,
        sortOrder: nextOrder,
        templateId: notebook.defaultTemplateId,
        paperBackground: notebook.defaultPaperBg,
        pageSize: notebook.pageSize,
        richTextContent: richText as Prisma.InputJsonValue,
        plainText: `${doc.title}\n${doc.summary ?? ''}\n${doc.extractedText.slice(0, 8000)}`.trim(),
      },
    });

    await prisma.notebook.update({
      where: { id: notebook.id },
      data: { lastEditedAt: new Date() },
    });

    return page;
  }

  async remove(userId: number, idOrUuid: string) {
    const doc = await this.getById(userId, idOrUuid);
    await prisma.document.delete({ where: { id: doc.id } });
    await removeUploadByUrl(doc.fileUrl);
  }
}

export const documentsService = new DocumentsService();
