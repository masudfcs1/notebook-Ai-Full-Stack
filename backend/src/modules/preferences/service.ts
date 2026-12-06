import { Prisma } from '@prisma/client';
import { prisma } from '@/database';
import { AppError } from '@/helpers/error.helper';
import { UpdatePreferencesInput } from './validation';

const maskKey = (value: unknown): string | undefined => {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const trimmed = value.trim();
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
};

export const sanitizeConnectedServices = (raw: Prisma.JsonValue): Record<string, unknown> => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const obj = raw as Record<string, unknown>;
  return {
    hasOpenAiKey: Boolean(obj.openaiApiKey),
    openaiApiKeyMasked: maskKey(obj.openaiApiKey),
    hasGeminiKey: Boolean(obj.geminiApiKey),
    geminiApiKeyMasked: maskKey(obj.geminiApiKey),
    hasFishAudioKey: Boolean(obj.fishAudioApiKey),
    fishAudioApiKeyMasked: maskKey(obj.fishAudioApiKey),
    hasTavilyKey: Boolean(obj.tavilyApiKey),
    tavilyApiKeyMasked: maskKey(obj.tavilyApiKey),
  };
};

export const getUserAiKeys = async (userId: number) => {
  const prefs = await prisma.userPreferences.findUnique({
    where: { userId },
    select: { connectedServices: true },
  });
  const obj =
    prefs?.connectedServices &&
    typeof prefs.connectedServices === 'object' &&
    !Array.isArray(prefs.connectedServices)
      ? (prefs.connectedServices as Record<string, unknown>)
      : {};
  return {
    openaiApiKey: typeof obj.openaiApiKey === 'string' ? obj.openaiApiKey : undefined,
    geminiApiKey: typeof obj.geminiApiKey === 'string' ? obj.geminiApiKey : undefined,
    fishAudioApiKey: typeof obj.fishAudioApiKey === 'string' ? obj.fishAudioApiKey : undefined,
    tavilyApiKey: typeof obj.tavilyApiKey === 'string' ? obj.tavilyApiKey : undefined,
  };
};

export class PreferencesService {
  async getOrCreate(userId: number) {
    let prefs = await prisma.userPreferences.findUnique({ where: { userId } });
    if (!prefs) {
      prefs = await prisma.userPreferences.create({ data: { userId } });
    }

    const [docStats, exportCount, notebookCount, activeSessions] = await Promise.all([
      prisma.document.aggregate({
        where: { userId },
        _sum: { sizeBytes: true },
        _count: { id: true },
      }),
      prisma.exportJob.count({ where: { userId } }),
      prisma.notebook.count({ where: { ownerId: userId, isTrashed: false } }),
      prisma.refreshToken.findMany({
        where: { userId, revoked: false, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: 'desc' },
        select: { id: true, userAgent: true, ipAddress: true, createdAt: true, expiresAt: true },
      }),
    ]);

    return {
      ...prefs,
      connectedServices: sanitizeConnectedServices(prefs.connectedServices),
      storage: {
        usedBytes: docStats._sum.sizeBytes ?? 0,
        quotaBytes: prefs.storageQuotaBytes,
        documentCount: docStats._count.id,
        notebookCount,
        exportCount,
      },
      activeSessions,
    };
  }

  async update(userId: number, data: UpdatePreferencesInput) {
    let existing = await prisma.userPreferences.findUnique({ where: { userId } });
    if (!existing) {
      existing = await prisma.userPreferences.create({ data: { userId } });
    }

    const existingConnected =
      existing.connectedServices &&
      typeof existing.connectedServices === 'object' &&
      !Array.isArray(existing.connectedServices)
        ? (existing.connectedServices as Record<string, unknown>)
        : {};

    const mergedConnected = data.connectedServices
      ? { ...existingConnected, ...data.connectedServices }
      : existingConnected;

    // Remove keys explicitly set to null/empty string
    for (const [k, v] of Object.entries(mergedConnected)) {
      if (v === '' || v === null) {
        delete mergedConnected[k];
      }
    }

    const updated = await prisma.userPreferences.update({
      where: { userId },
      data: {
        ...(data.onboardingCompleted !== undefined && {
          onboardingCompleted: data.onboardingCompleted,
        }),
        ...(data.usageGoals !== undefined && { usageGoals: data.usageGoals }),
        ...(data.workspaceAppearance !== undefined && {
          workspaceAppearance: data.workspaceAppearance,
        }),
        ...(data.theme !== undefined && { theme: data.theme }),
        ...(data.defaultPageSize !== undefined && { defaultPageSize: data.defaultPageSize }),
        ...(data.defaultTemplateId !== undefined && { defaultTemplateId: data.defaultTemplateId }),
        ...(data.defaultPaperBg !== undefined && { defaultPaperBg: data.defaultPaperBg }),
        ...(data.editorPreferences !== undefined && {
          editorPreferences: data.editorPreferences as Prisma.InputJsonValue,
        }),
        ...(data.drawingPreferences !== undefined && {
          drawingPreferences: data.drawingPreferences as Prisma.InputJsonValue,
        }),
        ...(data.aiPreferences !== undefined && {
          aiPreferences: data.aiPreferences as Prisma.InputJsonValue,
        }),
        ...(data.notificationPreferences !== undefined && {
          notificationPreferences: data.notificationPreferences as Prisma.InputJsonValue,
        }),
        ...(data.connectedServices !== undefined && {
          connectedServices: mergedConnected as Prisma.InputJsonValue,
        }),
        ...(data.language !== undefined && { language: data.language }),
      },
    });

    return {
      ...updated,
      connectedServices: sanitizeConnectedServices(updated.connectedServices),
    };
  }

  async revokeSession(userId: number, sessionId: number) {
    const token = await prisma.refreshToken.findFirst({
      where: { id: sessionId, userId },
    });
    if (!token) throw AppError.notFound('Session not found');
    await prisma.refreshToken.update({
      where: { id: sessionId },
      data: { revoked: true },
    });
  }

  async exportUserData(userId: number) {
    const [user, preferences, folders, notebooks, documents, tasks, flashcardDecks] =
      await Promise.all([
        prisma.user.findUnique({
          where: { id: userId },
          select: {
            id: true,
            uuid: true,
            name: true,
            username: true,
            email: true,
            createdAt: true,
          },
        }),
        prisma.userPreferences.findUnique({ where: { userId } }),
        prisma.folder.findMany({ where: { userId } }),
        prisma.notebook.findMany({
          where: { ownerId: userId },
          include: { pages: { orderBy: { sortOrder: 'asc' } } },
        }),
        prisma.document.findMany({
          where: { userId },
          select: {
            id: true,
            uuid: true,
            title: true,
            originalName: true,
            summary: true,
            createdAt: true,
          },
        }),
        prisma.task.findMany({ where: { userId } }),
        prisma.flashcardDeck.findMany({
          where: { userId },
          include: { cards: true },
        }),
      ]);

    return {
      exportedAt: new Date().toISOString(),
      user,
      preferences: preferences
        ? {
            ...preferences,
            connectedServices: sanitizeConnectedServices(preferences.connectedServices),
          }
        : null,
      folders,
      notebooks,
      documents,
      tasks,
      flashcardDecks,
    };
  }
}

export const preferencesService = new PreferencesService();
