import cron, { ScheduledTask } from 'node-cron';
import { prisma } from '@/database';
import { logger } from '@/logger';
import { automationsService } from '@/modules/automations';

class SchedulerService {
  private task: ScheduledTask | null = null;
  private isTicking = false;

  start(): void {
    if (this.task) return;
    this.task = cron.schedule('* * * * *', () => {
      void this.tick();
    });
    logger.info('Automation scheduler started (1-minute interval)');
  }

  async tick(): Promise<void> {
    if (this.isTicking) return;
    this.isTicking = true;
    try {
      const now = new Date();
      const due = await prisma.automation.findMany({
        where: {
          status: 'ACTIVE',
          nextRunAt: { lte: now },
        },
        take: 10,
      });

      for (const automation of due) {
        if (automation.endDate && automation.endDate < now) {
          await prisma.automation.update({
            where: { id: automation.id },
            data: { status: 'COMPLETED', nextRunAt: null },
          });
          continue;
        }
        await automationsService.executeAutomation(automation);
      }
    } catch (error) {
      logger.error({ error }, 'Automation scheduler tick error');
    } finally {
      this.isTicking = false;
    }
  }

  stop(): void {
    if (this.task) {
      void this.task.stop();
      this.task = null;
    }
  }
}

export const schedulerService = new SchedulerService();
