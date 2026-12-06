import { FlashcardDifficulty, Prisma } from '@prisma/client';
import { prisma } from '@/database';
import { AppError } from '@/helpers/error.helper';
import { assertNotebookAccess, parseIdOrUuid } from '@/shared/notebook-access';
import { aiProviderService, extractKeywords } from '@/shared/ai-provider.service';
import { getUserAiKeys } from '@/modules/preferences';

export interface QuizQuestion {
  id: string;
  type: 'mcq' | 'true_false' | 'short_answer' | 'fill_blank';
  question: string;
  options?: string[];
  correctAnswer: string;
  explanation: string;
}

export class StudyService {
  private async gatherSourceText(
    userId: number,
    params: { notebookId?: number; pageId?: number; documentId?: number; sourceText?: string }
  ): Promise<{ title: string; text: string }> {
    const parts: string[] = [];
    let title = 'Study Material';

    if (params.sourceText?.trim()) parts.push(params.sourceText.trim());

    if (params.pageId) {
      const page = await prisma.page.findUnique({ where: { id: params.pageId } });
      if (page) {
        await assertNotebookAccess(page.notebookId, userId, 'VIEWER');
        title = page.title;
        if (page.plainText.trim()) parts.push(page.plainText);
      }
    }

    if (params.notebookId) {
      const { notebook } = await assertNotebookAccess(params.notebookId, userId, 'VIEWER');
      title = notebook.title;
      const pages = await prisma.page.findMany({
        where: { notebookId: notebook.id },
        orderBy: { sortOrder: 'asc' },
        take: 15,
      });
      for (const p of pages) {
        if (p.plainText.trim()) parts.push(`${p.title}:\n${p.plainText}`);
      }
    }

    if (params.documentId) {
      const doc = await prisma.document.findFirst({ where: { id: params.documentId, userId } });
      if (doc) {
        title = doc.title;
        if (doc.extractedText.trim()) parts.push(doc.extractedText.slice(0, 12000));
      }
    }

    return { title, text: parts.join('\n\n').trim() };
  }

  // --- FLASHCARDS ---
  async listDecks(userId: number) {
    return prisma.flashcardDeck.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      include: {
        notebook: { select: { id: true, title: true } },
        cards: { orderBy: { createdAt: 'asc' } },
      },
    });
  }

  async createDeck(
    userId: number,
    data: {
      title: string;
      description?: string;
      notebookId?: number | null;
      cards: Array<{ front: string; back: string; difficulty: FlashcardDifficulty }>;
    }
  ) {
    if (data.notebookId) await assertNotebookAccess(data.notebookId, userId, 'VIEWER');
    return prisma.flashcardDeck.create({
      data: {
        userId,
        notebookId: data.notebookId ?? null,
        title: data.title,
        description: data.description,
        cards: { create: data.cards },
      },
      include: { cards: true, notebook: { select: { id: true, title: true } } },
    });
  }

  async generateDeck(
    userId: number,
    params: {
      title?: string;
      notebookId?: number;
      pageId?: number;
      documentId?: number;
      sourceText?: string;
      count: number;
    }
  ) {
    const { title, text } = await this.gatherSourceText(userId, params);
    if (!text) {
      throw AppError.badRequest('Add notes or select content before generating flashcards');
    }

    const userKeys = await getUserAiKeys(userId);
    let cards: Array<{ front: string; back: string; difficulty: FlashcardDifficulty }> = [];

    if (aiProviderService.hasLlmKey(userKeys)) {
      const res = await aiProviderService.generateText({
        systemPrompt:
          'Generate study flashcards strictly as JSON array: [{"front":"...","back":"...","difficulty":"EASY"|"MEDIUM"|"HARD"}]. Return ONLY valid JSON.',
        messages: [
          {
            role: 'user',
            content: `Create ${params.count} concise, high-retention flashcards from:\n\n${text.slice(0, 14000)}`,
          },
        ],
        userKeys,
      });
      try {
        const cleaned = res.content.replace(/```json|```/g, '').trim();
        const parsed = JSON.parse(cleaned) as Array<{
          front?: string;
          back?: string;
          difficulty?: string;
        }>;
        if (Array.isArray(parsed)) {
          cards = parsed
            .filter((c) => c.front && c.back)
            .map((c) => ({
              front: String(c.front),
              back: String(c.back),
              difficulty:
                c.difficulty === 'EASY' || c.difficulty === 'HARD' ? c.difficulty : 'MEDIUM',
            }));
        }
      } catch {
        // Fallback to deterministic extraction below
      }
    }

    if (cards.length === 0) {
      const sentences = text
        .split(/(?<=[.!?])\s+|\n+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 24);
      for (const s of sentences.slice(0, params.count)) {
        const colonIdx = s.indexOf(':');
        if (colonIdx > 3 && colonIdx < 60) {
          cards.push({
            front: `What is ${s.slice(0, colonIdx).trim()}?`,
            back: s.slice(colonIdx + 1).trim(),
            difficulty: 'MEDIUM',
          });
        } else {
          const keywords = extractKeywords(s);
          const topic = keywords[0] ?? 'this concept';
          cards.push({
            front: `Explain the key point regarding "${topic}" in your notes.`,
            back: s,
            difficulty: 'MEDIUM',
          });
        }
      }
    }

    return this.createDeck(userId, {
      title: params.title ?? `${title} Flashcards`,
      description: `Generated from ${title}`,
      notebookId: params.notebookId ?? null,
      cards,
    });
  }

  async addCard(
    userId: number,
    deckIdOrUuid: string,
    data: { front: string; back: string; difficulty: FlashcardDifficulty }
  ) {
    const deck = await prisma.flashcardDeck.findFirst({
      where: { ...parseIdOrUuid(deckIdOrUuid), userId },
    });
    if (!deck) throw AppError.notFound('Flashcard deck not found');
    return prisma.flashcard.create({
      data: { deckId: deck.id, ...data },
    });
  }

  async updateCard(
    userId: number,
    cardIdOrUuid: string,
    data: {
      front?: string;
      back?: string;
      difficulty?: FlashcardDifficulty;
      isFavorite?: boolean;
    }
  ) {
    const card = await prisma.flashcard.findFirst({
      where: parseIdOrUuid(cardIdOrUuid),
      include: { deck: { select: { userId: true } } },
    });
    if (!card || card.deck.userId !== userId) throw AppError.notFound('Flashcard not found');
    return prisma.flashcard.update({ where: { id: card.id }, data });
  }

  async reviewCard(userId: number, cardIdOrUuid: string, quality: number) {
    const card = await prisma.flashcard.findFirst({
      where: parseIdOrUuid(cardIdOrUuid),
      include: { deck: { select: { userId: true } } },
    });
    if (!card || card.deck.userId !== userId) throw AppError.notFound('Flashcard not found');

    // SM-2 Spaced Repetition
    let repetitions = card.repetitions;
    let intervalDays = card.intervalDays;
    let easeFactor = card.easeFactor;

    if (quality < 3) {
      repetitions = 0;
      intervalDays = 1;
    } else {
      if (repetitions === 0) intervalDays = 1;
      else if (repetitions === 1) intervalDays = 6;
      else intervalDays = Math.round(intervalDays * easeFactor);
      repetitions += 1;
    }

    easeFactor = Math.max(1.3, easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));

    const nextReviewAt = new Date(Date.now() + intervalDays * 24 * 60 * 60 * 1000);

    return prisma.flashcard.update({
      where: { id: card.id },
      data: {
        repetitions,
        intervalDays,
        easeFactor,
        nextReviewAt,
        lastReviewedAt: new Date(),
      },
    });
  }

  async deleteCard(userId: number, cardIdOrUuid: string) {
    const card = await prisma.flashcard.findFirst({
      where: parseIdOrUuid(cardIdOrUuid),
      include: { deck: { select: { userId: true } } },
    });
    if (!card || card.deck.userId !== userId) throw AppError.notFound('Flashcard not found');
    await prisma.flashcard.delete({ where: { id: card.id } });
  }

  async deleteDeck(userId: number, deckIdOrUuid: string) {
    const deck = await prisma.flashcardDeck.findFirst({
      where: { ...parseIdOrUuid(deckIdOrUuid), userId },
    });
    if (!deck) throw AppError.notFound('Flashcard deck not found');
    await prisma.flashcardDeck.delete({ where: { id: deck.id } });
  }

  // --- QUIZZES ---
  async listQuizzes(userId: number) {
    return prisma.quiz.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: { notebook: { select: { id: true, title: true } } },
    });
  }

  async getQuiz(userId: number, idOrUuid: string) {
    const quiz = await prisma.quiz.findFirst({
      where: { ...parseIdOrUuid(idOrUuid), userId },
      include: { notebook: { select: { id: true, title: true } } },
    });
    if (!quiz) throw AppError.notFound('Quiz not found');
    return quiz;
  }

  async generateQuiz(
    userId: number,
    params: {
      title?: string;
      notebookId?: number;
      pageId?: number;
      sourceText?: string;
      count: number;
      types: Array<'mcq' | 'true_false' | 'short_answer' | 'fill_blank'>;
    }
  ) {
    const { title, text } = await this.gatherSourceText(userId, params);
    if (!text) {
      throw AppError.badRequest('Add content to your notebook before generating a quiz');
    }

    const userKeys = await getUserAiKeys(userId);
    let questions: QuizQuestion[] = [];

    if (aiProviderService.hasLlmKey(userKeys)) {
      const res = await aiProviderService.generateText({
        systemPrompt:
          'Generate a study quiz strictly as a JSON array: [{"id":"q1","type":"mcq"|"true_false"|"short_answer"|"fill_blank","question":"...","options":["A","B","C","D"],"correctAnswer":"...","explanation":"..."}]. Return ONLY valid JSON.',
        messages: [
          {
            role: 'user',
            content: `Create ${params.count} quiz questions using types [${params.types.join(', ')}] from:\n\n${text.slice(0, 14000)}`,
          },
        ],
        userKeys,
      });
      try {
        const cleaned = res.content.replace(/```json|```/g, '').trim();
        const parsed = JSON.parse(cleaned) as QuizQuestion[];
        if (Array.isArray(parsed)) {
          questions = parsed.filter((q) => q.question && q.correctAnswer);
        }
      } catch {
        // Fallback below
      }
    }

    if (questions.length === 0) {
      const sentences = text
        .split(/(?<=[.!?])\s+|\n+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 25);

      const allKeywords = extractKeywords(text);
      for (let i = 0; i < Math.min(params.count, Math.max(sentences.length, 1)); i += 1) {
        const sentence = sentences[i % sentences.length] ?? text.slice(0, 120);
        const kws = extractKeywords(sentence);
        const target = kws[0] ?? 'concept';
        const qType = params.types[i % params.types.length] ?? 'fill_blank';

        if (qType === 'true_false') {
          questions.push({
            id: `q-${i + 1}`,
            type: 'true_false',
            question: `True or False: Based on your notes, "${sentence}"`,
            options: ['True', 'False'],
            correctAnswer: 'True',
            explanation: `Directly stated in your notes: "${sentence}"`,
          });
        } else if (qType === 'mcq') {
          const distractors = allKeywords.filter((k) => k !== target).slice(0, 3);
          while (distractors.length < 3) distractors.push(`Option ${distractors.length + 1}`);
          const options = [target, ...distractors].sort();
          questions.push({
            id: `q-${i + 1}`,
            type: 'mcq',
            question: `Which term completes this statement from your notes: "${sentence.replace(
              new RegExp(target, 'i'),
              '_____'
            )}"`,
            options,
            correctAnswer: target,
            explanation: `The original note reads: "${sentence}"`,
          });
        } else if (qType === 'fill_blank') {
          questions.push({
            id: `q-${i + 1}`,
            type: 'fill_blank',
            question: `Fill in the blank: "${sentence.replace(new RegExp(target, 'i'), '_____')}"`,
            correctAnswer: target,
            explanation: `Missing term: ${target}. Context: "${sentence}"`,
          });
        } else {
          questions.push({
            id: `q-${i + 1}`,
            type: 'short_answer',
            question: `Summarize what your notes say about "${target}".`,
            correctAnswer: sentence,
            explanation: sentence,
          });
        }
      }
    }

    return prisma.quiz.create({
      data: {
        userId,
        notebookId: params.notebookId ?? null,
        title: params.title ?? `${title} Quiz`,
        questions: questions as unknown as Prisma.InputJsonValue,
        totalQuestions: questions.length,
      },
      include: { notebook: { select: { id: true, title: true } } },
    });
  }

  async submitQuiz(userId: number, idOrUuid: string, answers: Record<string, string>) {
    const quiz = await this.getQuiz(userId, idOrUuid);
    const questions = Array.isArray(quiz.questions)
      ? (quiz.questions as unknown as QuizQuestion[])
      : [];

    let score = 0;
    const results = questions.map((q) => {
      const userAns = (answers[q.id] ?? '').trim().toLowerCase();
      const correct = q.correctAnswer.trim().toLowerCase();
      const isCorrect =
        q.type === 'short_answer'
          ? userAns.length > 3 &&
            extractKeywords(q.correctAnswer).some((kw) => userAns.includes(kw))
          : userAns === correct;
      if (isCorrect) score += 1;
      return {
        questionId: q.id,
        userAnswer: answers[q.id] ?? '',
        correctAnswer: q.correctAnswer,
        isCorrect,
        explanation: q.explanation,
      };
    });

    const updated = await prisma.quiz.update({
      where: { id: quiz.id },
      data: {
        answers: answers as Prisma.InputJsonValue,
        score,
        completedAt: new Date(),
      },
    });

    return { quiz: updated, score, totalQuestions: questions.length, results };
  }

  async deleteQuiz(userId: number, idOrUuid: string) {
    const quiz = await this.getQuiz(userId, idOrUuid);
    await prisma.quiz.delete({ where: { id: quiz.id } });
  }

  // --- MIND MAPS & KNOWLEDGE GRAPH ---
  async listMindMaps(userId: number) {
    return prisma.mindMap.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      include: { notebook: { select: { id: true, title: true } } },
    });
  }

  async saveMindMap(
    userId: number,
    data: {
      title: string;
      notebookId?: number | null;
      nodes: Array<Record<string, unknown>>;
      edges: Array<Record<string, unknown>>;
    }
  ) {
    if (data.notebookId) await assertNotebookAccess(data.notebookId, userId, 'VIEWER');
    return prisma.mindMap.create({
      data: {
        userId,
        notebookId: data.notebookId ?? null,
        title: data.title,
        nodes: data.nodes as Prisma.InputJsonValue,
        edges: data.edges as Prisma.InputJsonValue,
      },
    });
  }

  async updateMindMap(
    userId: number,
    idOrUuid: string,
    data: {
      title?: string;
      nodes?: Array<Record<string, unknown>>;
      edges?: Array<Record<string, unknown>>;
    }
  ) {
    const mm = await prisma.mindMap.findFirst({
      where: { ...parseIdOrUuid(idOrUuid), userId },
    });
    if (!mm) throw AppError.notFound('Mind map not found');
    return prisma.mindMap.update({
      where: { id: mm.id },
      data: {
        ...(data.title !== undefined && { title: data.title }),
        ...(data.nodes !== undefined && { nodes: data.nodes as Prisma.InputJsonValue }),
        ...(data.edges !== undefined && { edges: data.edges as Prisma.InputJsonValue }),
      },
    });
  }

  async generateMindMap(
    userId: number,
    params: { title?: string; notebookId?: number; sourceText?: string }
  ) {
    const { title, text } = await this.gatherSourceText(userId, params);
    const rootLabel = params.title ?? title;

    const lines = text
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 3)
      .slice(0, 10);

    const nodes: Array<Record<string, unknown>> = [
      { id: 'root', label: rootLabel, x: 400, y: 240, color: '#2563EB', collapsed: false },
    ];
    const edges: Array<Record<string, unknown>> = [];

    const topics =
      lines.length > 0 ? lines.map((l) => l.slice(0, 48)) : extractKeywords(text).slice(0, 6);

    const palette = ['#0EA5E9', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6', '#14B8A6'];
    topics.forEach((topic, idx) => {
      const angle = (idx / Math.max(topics.length, 1)) * Math.PI * 2;
      const nodeId = `node-${idx + 1}`;
      nodes.push({
        id: nodeId,
        label: topic,
        x: Math.round(400 + Math.cos(angle) * 230),
        y: Math.round(240 + Math.sin(angle) * 165),
        color: palette[idx % palette.length],
        parentId: 'root',
        collapsed: false,
      });
      edges.push({ id: `edge-${idx + 1}`, source: 'root', target: nodeId });
    });

    return this.saveMindMap(userId, {
      title: `${rootLabel} Mind Map`,
      notebookId: params.notebookId ?? null,
      nodes,
      edges,
    });
  }

  async deleteMindMap(userId: number, idOrUuid: string) {
    const mm = await prisma.mindMap.findFirst({
      where: { ...parseIdOrUuid(idOrUuid), userId },
    });
    if (!mm) throw AppError.notFound('Mind map not found');
    await prisma.mindMap.delete({ where: { id: mm.id } });
  }

  async getKnowledgeGraph(userId: number) {
    const [notebooks, documents, researchSessions] = await Promise.all([
      prisma.notebook.findMany({
        where: { ownerId: userId, isTrashed: false },
        include: { pages: { select: { id: true, title: true, plainText: true } } },
      }),
      prisma.document.findMany({
        where: { userId },
        select: { id: true, title: true, notebookId: true },
      }),
      prisma.researchSession.findMany({
        where: { userId },
        select: { id: true, query: true, notebookId: true },
      }),
    ]);

    const nodes: Array<{ id: string; type: string; label: string; entityId: number }> = [];
    const edges: Array<{ source: string; target: string; label: string }> = [];
    const topicMap = new Map<string, string[]>();

    for (const nb of notebooks) {
      const nbNodeId = `notebook-${nb.id}`;
      nodes.push({ id: nbNodeId, type: 'notebook', label: nb.title, entityId: nb.id });

      const combinedText = `${nb.title} ${nb.pages.map((p) => `${p.title} ${p.plainText}`).join(' ')}`;
      for (const kw of extractKeywords(combinedText).slice(0, 5)) {
        const list = topicMap.get(kw) ?? [];
        list.push(nbNodeId);
        topicMap.set(kw, list);
      }

      for (const page of nb.pages.slice(0, 6)) {
        const pNodeId = `page-${page.id}`;
        nodes.push({ id: pNodeId, type: 'page', label: page.title, entityId: page.id });
        edges.push({ source: nbNodeId, target: pNodeId, label: 'contains' });
      }
    }

    for (const doc of documents) {
      const dNodeId = `document-${doc.id}`;
      nodes.push({ id: dNodeId, type: 'document', label: doc.title, entityId: doc.id });
      if (doc.notebookId) {
        edges.push({ source: `notebook-${doc.notebookId}`, target: dNodeId, label: 'attached' });
      }
    }

    for (const res of researchSessions) {
      const rNodeId = `research-${res.id}`;
      nodes.push({
        id: rNodeId,
        type: 'research',
        label: res.query.slice(0, 40),
        entityId: res.id,
      });
      if (res.notebookId) {
        edges.push({ source: `notebook-${res.notebookId}`, target: rNodeId, label: 'researched' });
      }
    }

    // Add shared topic nodes linking multiple notebooks
    let topicIdx = 0;
    for (const [topic, linkedNodes] of topicMap.entries()) {
      if (linkedNodes.length >= 2 && topicIdx < 10) {
        const tNodeId = `topic-${topic}`;
        nodes.push({ id: tNodeId, type: 'topic', label: topic, entityId: topicIdx });
        for (const target of linkedNodes) {
          edges.push({ source: tNodeId, target, label: 'topic' });
        }
        topicIdx += 1;
      }
    }

    return { nodes, edges };
  }
}

export const studyService = new StudyService();
