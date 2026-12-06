import { Automation, AutomationFrequency, Prisma } from '@prisma/client';
import { prisma } from '@/database';
import { AppError } from '@/helpers/error.helper';
import { assertNotebookAccess, notifyUser, parseIdOrUuid } from '@/shared/notebook-access';
import { aiProviderService } from '@/shared/ai-provider.service';
import { getUserAiKeys } from '@/modules/preferences';

export const computeNextRunAt = (params: {
  frequency: AutomationFrequency;
  timeOfDay: string;
  startDate?: Date | null;
  endDate?: Date | null;
  fromDate?: Date;
}): Date | null => {
  const base = params.fromDate ? new Date(params.fromDate) : new Date();
  const [hours, minutes] = params.timeOfDay.split(':').map(Number);
  const candidate = new Date(base);
  candidate.setSeconds(0, 0);
  candidate.setHours(Number.isFinite(hours) ? hours : 9, Number.isFinite(minutes) ? minutes : 0);

  if (candidate <= base) {
    if (params.frequency === 'ONCE') {
      candidate.setMinutes(base.getMinutes() + 1);
    } else if (params.frequency === 'DAILY' || params.frequency === 'CRON') {
      candidate.setDate(candidate.getDate() + 1);
    } else if (params.frequency === 'WEEKLY') {
      candidate.setDate(candidate.getDate() + 7);
    } else if (params.frequency === 'MONTHLY') {
      candidate.setMonth(candidate.getMonth() + 1);
    }
  }

  if (params.startDate && candidate < params.startDate) {
    return params.startDate;
  }
  if (params.endDate && candidate > params.endDate) {
    return null;
  }
  return candidate;
};

export class AutomationsService {
  async list(userId: number) {
    return prisma.automation.findMany({
      where: { userId },
      orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
      include: {
        sourceNotebook: { select: { id: true, title: true } },
        outputNotebook: { select: { id: true, title: true } },
        runs: {
          orderBy: { startedAt: 'desc' },
          take: 5,
        },
      },
    });
  }

  async getById(userId: number, idOrUuid: string) {
    const where = parseIdOrUuid(idOrUuid);
    const automation = await prisma.automation.findFirst({
      where: { ...where, userId },
      include: {
        sourceNotebook: { select: { id: true, title: true } },
        outputNotebook: { select: { id: true, title: true } },
        runs: { orderBy: { startedAt: 'desc' }, take: 20 },
      },
    });
    if (!automation) throw AppError.notFound('Automation not found');
    return automation;
  }

  async create(
    userId: number,
    data: {
      name: string;
      description?: string;
      instructions: string;
      sourceNotebookId?: number | null;
      outputNotebookId?: number | null;
      frequency: AutomationFrequency;
      cronExpression?: string | null;
      timeOfDay: string;
      timezone: string;
      startDate?: string | null;
      endDate?: string | null;
      status: 'ACTIVE' | 'PAUSED';
    }
  ) {
    if (data.sourceNotebookId) {
      await assertNotebookAccess(data.sourceNotebookId, userId, 'VIEWER');
    }
    if (data.outputNotebookId) {
      await assertNotebookAccess(data.outputNotebookId, userId, 'EDITOR');
    }

    const startDate = data.startDate ? new Date(data.startDate) : null;
    const endDate = data.endDate ? new Date(data.endDate) : null;
    const nextRunAt =
      data.status === 'ACTIVE'
        ? computeNextRunAt({
            frequency: data.frequency,
            timeOfDay: data.timeOfDay,
            startDate,
            endDate,
          })
        : null;

    return prisma.automation.create({
      data: {
        userId,
        name: data.name,
        description: data.description,
        instructions: data.instructions,
        sourceNotebookId: data.sourceNotebookId ?? null,
        outputNotebookId: data.outputNotebookId ?? null,
        frequency: data.frequency,
        cronExpression: data.cronExpression ?? null,
        timeOfDay: data.timeOfDay,
        timezone: data.timezone,
        startDate,
        endDate,
        status: data.status,
        nextRunAt,
      },
      include: {
        sourceNotebook: { select: { id: true, title: true } },
        outputNotebook: { select: { id: true, title: true } },
        runs: true,
      },
    });
  }

  async update(userId: number, idOrUuid: string, data: Record<string, unknown>) {
    const existing = await this.getById(userId, idOrUuid);
    if (typeof data.sourceNotebookId === 'number') {
      await assertNotebookAccess(data.sourceNotebookId, userId, 'VIEWER');
    }
    if (typeof data.outputNotebookId === 'number') {
      await assertNotebookAccess(data.outputNotebookId, userId, 'EDITOR');
    }

    const nextFrequency = (data.frequency as AutomationFrequency | undefined) ?? existing.frequency;
    const nextTimeOfDay = (data.timeOfDay as string | undefined) ?? existing.timeOfDay;
    const nextStatus =
      (data.status as 'ACTIVE' | 'PAUSED' | 'COMPLETED' | undefined) ?? existing.status;

    const startDate =
      data.startDate !== undefined
        ? data.startDate
          ? new Date(data.startDate as string)
          : null
        : existing.startDate;
    const endDate =
      data.endDate !== undefined
        ? data.endDate
          ? new Date(data.endDate as string)
          : null
        : existing.endDate;

    const nextRunAt =
      nextStatus === 'ACTIVE'
        ? computeNextRunAt({
            frequency: nextFrequency,
            timeOfDay: nextTimeOfDay,
            startDate,
            endDate,
          })
        : null;

    return prisma.automation.update({
      where: { id: existing.id },
      data: {
        ...(data as Prisma.AutomationUpdateInput),
        startDate,
        endDate,
        nextRunAt,
      },
      include: {
        sourceNotebook: { select: { id: true, title: true } },
        outputNotebook: { select: { id: true, title: true } },
        runs: { orderBy: { startedAt: 'desc' }, take: 10 },
      },
    });
  }

  async toggle(userId: number, idOrUuid: string) {
    const existing = await this.getById(userId, idOrUuid);
    const nextStatus = existing.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    return this.update(userId, String(existing.id), { status: nextStatus });
  }

  async duplicate(userId: number, idOrUuid: string) {
    const existing = await this.getById(userId, idOrUuid);
    return this.create(userId, {
      name: `${existing.name} (Copy)`,
      description: existing.description ?? undefined,
      instructions: existing.instructions,
      sourceNotebookId: existing.sourceNotebookId,
      outputNotebookId: existing.outputNotebookId,
      frequency: existing.frequency,
      cronExpression: existing.cronExpression,
      timeOfDay: existing.timeOfDay,
      timezone: existing.timezone,
      startDate: existing.startDate?.toISOString() ?? null,
      endDate: existing.endDate?.toISOString() ?? null,
      status: 'PAUSED',
    });
  }

  async remove(userId: number, idOrUuid: string) {
    const existing = await this.getById(userId, idOrUuid);
    await prisma.automation.delete({ where: { id: existing.id } });
  }

  async executeAutomation(automation: Automation) {
    const run = await prisma.automationRun.create({
      data: {
        automationId: automation.id,
        status: 'RUNNING',
        logs: [{ at: new Date().toISOString(), message: 'Execution started' }],
      },
    });

    try {
      const userKeys = await getUserAiKeys(automation.userId);
      let contextText = '';

      if (automation.sourceNotebookId) {
        const nb = await prisma.notebook.findUnique({
          where: { id: automation.sourceNotebookId },
          include: {
            pages: { orderBy: { sortOrder: 'asc' }, take: 20 },
            documents: { take: 5 },
          },
        });
        if (nb) {
          contextText = [
            `Source Notebook: ${nb.title}`,
            ...nb.pages.map((p) => `[Page ${p.pageNumber}: ${p.title}]\n${p.plainText}`),
            ...nb.documents.map(
              (d) => `[Document: ${d.title}]\n${d.summary ?? d.extractedText.slice(0, 2000)}`
            ),
          ]
            .filter(Boolean)
            .join('\n\n');
        }
      }

      const aiResult = await aiProviderService.generateText({
        systemPrompt:
          'You are Inkfolio Scheduled Automation Agent. Execute the user’s scheduled workflow instructions clearly and concisely.',
        messages: [
          {
            role: 'user',
            content: `Automation: ${automation.name}\nInstructions: ${automation.instructions}`,
          },
        ],
        contextText,
        userKeys,
      });

      let outputPageId: number | null = null;
      if (automation.outputNotebookId) {
        const lastPage = await prisma.page.findFirst({
          where: { notebookId: automation.outputNotebookId },
          orderBy: { sortOrder: 'desc' },
        });
        const nextOrder = (lastPage?.sortOrder ?? -1) + 1;
        const paragraphs = aiResult.content
          .split('\n')
          .filter(Boolean)
          .map((line) => ({ type: 'paragraph', content: [{ type: 'text', text: line }] }));

        const createdPage = await prisma.page.create({
          data: {
            notebookId: automation.outputNotebookId,
            title: `${automation.name} — ${new Date().toISOString().slice(0, 10)}`,
            pageNumber: nextOrder + 1,
            sortOrder: nextOrder,
            richTextContent: {
              type: 'doc',
              content: [
                {
                  type: 'heading',
                  attrs: { level: 2 },
                  content: [{ type: 'text', text: automation.name }],
                },
                ...paragraphs,
              ],
            } as Prisma.InputJsonValue,
            plainText: aiResult.content,
          },
        });
        outputPageId = createdPage.id;

        await prisma.notebook.update({
          where: { id: automation.outputNotebookId },
          data: { lastEditedAt: new Date() },
        });
      }

      const completedRun = await prisma.automationRun.update({
        where: { id: run.id },
        data: {
          status: 'SUCCESS',
          finishedAt: new Date(),
          outputSummary: aiResult.content,
          outputPageId,
          logs: [
            { at: run.startedAt.toISOString(), message: 'Execution started' },
            {
              at: new Date().toISOString(),
              message: `Completed via ${aiResult.provider}${outputPageId ? ` (wrote page #${outputPageId})` : ''}`,
            },
          ] as Prisma.InputJsonValue,
        },
      });

      const nextRunAt =
        automation.frequency === 'ONCE'
          ? null
          : computeNextRunAt({
              frequency: automation.frequency,
              timeOfDay: automation.timeOfDay,
              startDate: automation.startDate,
              endDate: automation.endDate,
              fromDate: new Date(Date.now() + 60_000),
            });

      await prisma.automation.update({
        where: { id: automation.id },
        data: {
          lastRunAt: new Date(),
          nextRunAt,
          ...(automation.frequency === 'ONCE' ? { status: 'COMPLETED' } : {}),
        },
      });

      await notifyUser({
        userId: automation.userId,
        type: 'automation.completed',
        title: `Automation completed: ${automation.name}`,
        message: aiResult.content.slice(0, 160),
        link: automation.outputNotebookId
          ? `/notebooks/${automation.outputNotebookId}`
          : '/automations',
        metadata: { automationId: automation.id, runId: run.id },
      });

      return completedRun;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Automation execution failed';
      const failedRun = await prisma.automationRun.update({
        where: { id: run.id },
        data: {
          status: 'FAILED',
          finishedAt: new Date(),
          errorMessage: message,
          logs: [
            { at: run.startedAt.toISOString(), message: 'Execution started' },
            { at: new Date().toISOString(), message: `Error: ${message}` },
          ] as Prisma.InputJsonValue,
        },
      });

      await notifyUser({
        userId: automation.userId,
        type: 'automation.failed',
        title: `Automation failed: ${automation.name}`,
        message,
        link: '/automations',
        metadata: { automationId: automation.id, runId: run.id },
      });

      return failedRun;
    }
  }

  async runNow(userId: number, idOrUuid: string) {
    const existing = await this.getById(userId, idOrUuid);
    return this.executeAutomation(existing);
  }

  async listRuns(userId: number, idOrUuid: string) {
    const existing = await this.getById(userId, idOrUuid);
    return prisma.automationRun.findMany({
      where: { automationId: existing.id },
      orderBy: { startedAt: 'desc' },
      take: 30,
    });
  }
}

export const automationsService = new AutomationsService();
