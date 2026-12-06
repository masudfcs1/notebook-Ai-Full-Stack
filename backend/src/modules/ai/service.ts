import { AiFeedback, Prisma } from '@prisma/client';
import { prisma } from '@/database';
import { AppError } from '@/helpers/error.helper';
import { assertNotebookAccess, parseIdOrUuid } from '@/shared/notebook-access';
import {
  AiCitation,
  aiProviderService,
  extractKeywords,
  scoreAndRankSentences,
} from '@/shared/ai-provider.service';
import { getUserAiKeys } from '@/modules/preferences';

export class AiService {
  async listConversations(userId: number, notebookId?: string) {
    return prisma.aiConversation.findMany({
      where: {
        userId,
        ...(notebookId ? { notebookId: Number(notebookId) } : {}),
      },
      orderBy: { updatedAt: 'desc' },
      include: {
        _count: { select: { messages: true } },
      },
    });
  }

  async createConversation(userId: number, data: { notebookId?: number | null; title?: string }) {
    if (data.notebookId) {
      await assertNotebookAccess(data.notebookId, userId, 'VIEWER');
    }
    return prisma.aiConversation.create({
      data: {
        userId,
        notebookId: data.notebookId ?? null,
        title: data.title ?? 'New AI Conversation',
      },
      include: { messages: true },
    });
  }

  async getConversation(userId: number, idOrUuid: string) {
    const where = parseIdOrUuid(idOrUuid);
    const conv = await prisma.aiConversation.findFirst({
      where: { ...where, userId },
      include: {
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!conv) throw AppError.notFound('Conversation not found');
    return conv;
  }

  async deleteConversation(userId: number, idOrUuid: string) {
    const conv = await this.getConversation(userId, idOrUuid);
    await prisma.aiConversation.delete({ where: { id: conv.id } });
  }

  private async gatherNotebookContext(params: {
    userId: number;
    notebookId?: number | null;
    pageId?: number;
    selectedText?: string;
    documentIds?: number[];
    attachmentText?: string;
    query: string;
  }): Promise<{ contextText: string; citations: AiCitation[] }> {
    const sections: string[] = [];
    const citations: AiCitation[] = [];

    if (params.selectedText?.trim()) {
      sections.push(`Selected Text:\n${params.selectedText.trim()}`);
    }

    if (params.attachmentText?.trim()) {
      sections.push(`Attached Content:\n${params.attachmentText.trim().slice(0, 8000)}`);
    }

    if (params.pageId) {
      const page = await prisma.page.findUnique({
        where: { id: params.pageId },
        select: { id: true, title: true, pageNumber: true, plainText: true, stickyNotes: true },
      });
      if (page) {
        const stickyText = Array.isArray(page.stickyNotes)
          ? (page.stickyNotes as Array<{ content?: string }>)
              .map((s) => s.content ?? '')
              .filter(Boolean)
              .join('\n')
          : '';
        const combined = [page.plainText, stickyText].filter(Boolean).join('\n');
        if (combined) {
          sections.push(`Current Page (${page.title}, Page ${page.pageNumber}):\n${combined}`);
          citations.push({
            sourceType: 'page',
            sourceId: page.id,
            title: page.title,
            pageNumber: page.pageNumber,
            excerpt: combined.slice(0, 180),
          });
        }
      }
    }

    if (params.notebookId) {
      const notebook = await prisma.notebook.findUnique({
        where: { id: params.notebookId },
        include: {
          pages: { orderBy: { sortOrder: 'asc' }, take: 25 },
          documents: { take: 10 },
        },
      });
      if (notebook) {
        const otherPagesText = notebook.pages
          .filter((p) => p.id !== params.pageId && p.plainText.trim())
          .map((p) => `[Page ${p.pageNumber}: ${p.title}]\n${p.plainText}`)
          .join('\n\n');
        if (otherPagesText) {
          sections.push(`Notebook "${notebook.title}" Pages:\n${otherPagesText.slice(0, 10000)}`);
        }
        for (const doc of notebook.documents) {
          if (doc.extractedText.trim()) {
            const snippet =
              scoreAndRankSentences(doc.extractedText, params.query, 3).join(' ') ||
              doc.extractedText.slice(0, 600);
            sections.push(`Linked Document "${doc.title}":\n${snippet}`);
            citations.push({
              sourceType: 'document',
              sourceId: doc.id,
              title: doc.title,
              excerpt: snippet.slice(0, 180),
            });
          }
        }
      }
    }

    if (params.documentIds && params.documentIds.length > 0) {
      const docs = await prisma.document.findMany({
        where: { id: { in: params.documentIds }, userId: params.userId },
      });
      for (const doc of docs) {
        if (doc.extractedText.trim()) {
          const snippet = doc.extractedText.slice(0, 5000);
          sections.push(`Document "${doc.title}":\n${snippet}`);
          citations.push({
            sourceType: 'document',
            sourceId: doc.id,
            title: doc.title,
            excerpt: snippet.slice(0, 180),
          });
        }
      }
    }

    return { contextText: sections.join('\n\n---\n\n'), citations };
  }

  async sendMessage(
    userId: number,
    conversationIdOrUuid: string,
    body: {
      content: string;
      pageId?: number;
      selectedText?: string;
      documentIds?: number[];
      attachmentText?: string;
      imageDataUrl?: string;
    }
  ) {
    const conv = await this.getConversation(userId, conversationIdOrUuid);
    const userKeys = await getUserAiKeys(userId);

    const userMessage = await prisma.aiMessage.create({
      data: {
        conversationId: conv.id,
        role: 'USER',
        content: body.content,
        context: {
          pageId: body.pageId ?? null,
          selectedText: body.selectedText ?? null,
          documentIds: body.documentIds ?? [],
        } as Prisma.InputJsonValue,
      },
    });

    // Update conversation title on first message
    if (conv.messages.length === 0 && conv.title === 'New AI Conversation') {
      await prisma.aiConversation.update({
        where: { id: conv.id },
        data: { title: body.content.slice(0, 60) },
      });
    }

    const { contextText, citations } = await this.gatherNotebookContext({
      userId,
      notebookId: conv.notebookId,
      pageId: body.pageId,
      selectedText: body.selectedText,
      documentIds: body.documentIds,
      attachmentText: body.attachmentText,
      query: body.content,
    });

    const history = conv.messages.slice(-10).map((m) => ({
      role: m.role === 'USER' ? ('user' as const) : ('assistant' as const),
      content: m.content,
    }));

    const aiResult = await aiProviderService.generateText({
      systemPrompt:
        'You are Inkfolio AI, an intelligent notebook & research assistant. Ground answers in the user’s notebook pages and documents when present, and clearly distinguish retrieved facts from general knowledge.',
      messages: [...history, { role: 'user', content: body.content }],
      contextText,
      citations,
      userKeys,
      imageBase64DataUrl: body.imageDataUrl,
    });

    const assistantMessage = await prisma.aiMessage.create({
      data: {
        conversationId: conv.id,
        role: 'ASSISTANT',
        content: aiResult.content,
        citations: aiResult.citations as unknown as Prisma.InputJsonValue,
        context: { provider: aiResult.provider, model: aiResult.model } as Prisma.InputJsonValue,
      },
    });

    await prisma.aiConversation.update({
      where: { id: conv.id },
      data: { updatedAt: new Date() },
    });

    return {
      userMessage,
      assistantMessage,
      provider: aiResult.provider,
      model: aiResult.model,
    };
  }

  async setFeedback(userId: number, messageIdOrUuid: string, feedback: AiFeedback | null) {
    const where = parseIdOrUuid(messageIdOrUuid);
    const msg = await prisma.aiMessage.findFirst({
      where,
      include: { conversation: { select: { userId: true } } },
    });
    if (!msg || msg.conversation.userId !== userId) {
      throw AppError.notFound('Message not found');
    }
    return prisma.aiMessage.update({
      where: { id: msg.id },
      data: { feedback },
    });
  }

  async contextualAction(
    userId: number,
    body: {
      action: string;
      text: string;
      targetLanguage?: string;
      tone?: string;
      notebookId?: number;
      pageId?: number;
    }
  ) {
    const userKeys = await getUserAiKeys(userId);
    const prompts: Record<string, string> = {
      explain: 'Explain the following passage clearly, breaking down core concepts.',
      simplify: 'Rewrite the following in plain, easy-to-understand language.',
      example: 'Provide 2 concrete, practical examples illustrating this concept.',
      translate: `Translate the following accurately into ${body.targetLanguage ?? 'Spanish'}.`,
      summarize: 'Summarize the key points of this passage concisely.',
      expand: 'Expand on these ideas with deeper context and supporting points.',
      related_concepts: 'List related concepts, prerequisites, and next topics to explore.',
      flashcards: 'Generate 4 question-and-answer flashcards from this text.',
      quiz: 'Generate 3 multiple-choice quiz questions with answers from this text.',
      improve_writing: 'Improve clarity, flow, and impact while preserving meaning.',
      fix_grammar: 'Fix spelling, grammar, and punctuation cleanly.',
      rewrite_professional: 'Rewrite this in a crisp, professional executive tone.',
      change_tone: `Rewrite this in a ${body.tone ?? 'concise academic'} tone.`,
      outline: 'Convert this content into a clean structured outline.',
      continue_writing: 'Continue writing naturally from where this text ends.',
    };

    const instruction = prompts[body.action] ?? prompts.explain;
    const result = await aiProviderService.generateText({
      systemPrompt: 'You are Inkfolio Contextual Writing & Study Assistant.',
      messages: [{ role: 'user', content: `${instruction}\n\n---\n${body.text}` }],
      contextText: body.text,
      userKeys,
    });

    return {
      action: body.action,
      result: result.content,
      provider: result.provider,
      model: result.model,
    };
  }

  async analyzeDiagram(
    userId: number,
    body: { imageDataUrl: string; mode: 'diagram' | 'handwriting' | 'equation'; prompt?: string }
  ) {
    const userKeys = await getUserAiKeys(userId);
    if (!aiProviderService.hasLlmKey(userKeys)) {
      return {
        requiresProvider: true,
        provider: 'none',
        content:
          'Vision AI provider not configured. Add an OPENAI_API_KEY or GEMINI_API_KEY in backend .env or Settings → Connected Services to analyze diagrams, extract handwriting OCR, and convert handwritten equations.',
      };
    }

    const modePrompts: Record<string, string> = {
      diagram:
        'Analyze this diagram: identify components, describe relationships, interpret any flowcharts, and convert the visual structure into organized markdown notes.',
      handwriting:
        'Transcribe all handwritten text accurately from this image and format it as clean editable text.',
      equation:
        'Recognize the handwritten mathematical or scientific equations in this image, output them in LaTeX, and briefly explain what they represent.',
    };

    const result = await aiProviderService.generateText({
      systemPrompt: 'You are Inkfolio Visual & Handwriting Intelligence.',
      messages: [{ role: 'user', content: body.prompt?.trim() || modePrompts[body.mode] }],
      imageBase64DataUrl: body.imageDataUrl,
      userKeys,
    });

    return {
      requiresProvider: false,
      provider: result.provider,
      model: result.model,
      content: result.content,
    };
  }

  async knowledgeQuery(userId: number, body: { query: string; notebookId?: number }) {
    const userKeys = await getUserAiKeys(userId);
    const keywords = extractKeywords(body.query);

    const [notebooks, documents] = await Promise.all([
      prisma.notebook.findMany({
        where: {
          ownerId: userId,
          isTrashed: false,
          ...(body.notebookId ? { id: body.notebookId } : {}),
        },
        include: {
          pages: {
            select: { id: true, title: true, pageNumber: true, plainText: true, stickyNotes: true },
          },
        },
      }),
      prisma.document.findMany({
        where: {
          userId,
          ...(body.notebookId ? { notebookId: body.notebookId } : {}),
        },
        select: { id: true, title: true, extractedText: true, summary: true },
      }),
    ]);

    const hits: Array<{ score: number; citation: AiCitation; text: string }> = [];

    for (const nb of notebooks) {
      for (const page of nb.pages) {
        const stickyText = Array.isArray(page.stickyNotes)
          ? (page.stickyNotes as Array<{ content?: string }>).map((s) => s.content ?? '').join(' ')
          : '';
        const text = `${page.title}\n${page.plainText}\n${stickyText}`.trim();
        if (!text) continue;
        const lower = text.toLowerCase();
        const score = keywords.reduce((acc, kw) => acc + (lower.includes(kw) ? 1 : 0), 0);
        if (score > 0 || keywords.length === 0) {
          const excerpt =
            scoreAndRankSentences(text, body.query, 2).join(' ') || text.slice(0, 260);
          hits.push({
            score: score + (nb.title.toLowerCase().includes(keywords[0] ?? '') ? 1 : 0),
            citation: {
              sourceType: 'page',
              sourceId: page.id,
              title: `${nb.title} — ${page.title}`,
              pageNumber: page.pageNumber,
              excerpt,
            },
            text: `[Notebook: ${nb.title} | Page ${page.pageNumber}: ${page.title}]\n${excerpt}`,
          });
        }
      }
    }

    for (const doc of documents) {
      const text = `${doc.title}\n${doc.summary ?? ''}\n${doc.extractedText}`.trim();
      if (!text) continue;
      const lower = text.toLowerCase();
      const score = keywords.reduce((acc, kw) => acc + (lower.includes(kw) ? 1 : 0), 0);
      if (score > 0) {
        const excerpt = scoreAndRankSentences(text, body.query, 2).join(' ') || text.slice(0, 260);
        hits.push({
          score,
          citation: {
            sourceType: 'document',
            sourceId: doc.id,
            title: doc.title,
            excerpt,
          },
          text: `[Document: ${doc.title}]\n${excerpt}`,
        });
      }
    }

    hits.sort((a, b) => b.score - a.score);
    const topHits = hits.slice(0, 8);
    const retrievedContext = topHits.map((h) => h.text).join('\n\n');
    const citations = topHits.map((h) => h.citation);

    const synthesized = await aiProviderService.generateText({
      systemPrompt:
        'You are Inkfolio Knowledge Assistant. Answer the user’s question across their notes and documents. Explicitly separate "Retrieved from your notes" from any "Synthesized insights / assumptions" and cite note/document titles.',
      messages: [{ role: 'user', content: body.query }],
      contextText: retrievedContext,
      citations,
      userKeys,
    });

    return {
      answer: synthesized.content,
      provider: synthesized.provider,
      model: synthesized.model,
      retrievedCount: citations.length,
      citations,
    };
  }
}

export const aiService = new AiService();
