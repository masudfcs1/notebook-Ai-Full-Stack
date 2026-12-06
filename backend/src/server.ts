import 'dotenv/config';
import app from './app';
import { env } from './config';
import { prisma } from './database';
import { seedSuperAdmin } from './database/seed';
import { logger } from './logger';
import { realtimeService } from './shared/realtime.service';
import { schedulerService } from './shared/scheduler.service';

const startServer = async (): Promise<void> => {
  await prisma.$connect();
  logger.info('Database connected successfully');

  if (env.AUTO_SEED_SUPER_ADMIN) await seedSuperAdmin();

  let shuttingDown = false;

  const server = app.listen(env.PORT, env.HOST, () => {
    logger.info(
      { host: env.HOST, port: env.PORT, environment: env.NODE_ENV },
      'HTTP server listening'
    );
  });

  realtimeService.attach(server);
  schedulerService.start();

  const shutdown = async (reason: string, exitCode: number): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ reason }, 'Graceful shutdown started');

    const timeout = setTimeout(() => {
      logger.error('Graceful shutdown timed out; closing remaining connections');
      server.closeAllConnections?.();
      process.exit(1);
    }, env.SHUTDOWN_TIMEOUT_MS);
    timeout.unref();

    server.closeIdleConnections?.();
    schedulerService.stop();
    realtimeService.close();
    await new Promise<void>((resolve) => {
      server.close((error) => {
        if (error) logger.error({ error }, 'HTTP server close failed');
        resolve();
      });
    });

    await prisma.$disconnect();
    clearTimeout(timeout);
    logger.info('Graceful shutdown completed');
    process.exit(exitCode);
  };

  process.once('SIGINT', () => void shutdown('SIGINT', 0));
  process.once('SIGTERM', () => void shutdown('SIGTERM', 0));
  process.once('uncaughtException', (error) => {
    logger.fatal({ error }, 'Uncaught exception');
    void shutdown('uncaughtException', 1);
  });
  process.once('unhandledRejection', (error) => {
    logger.fatal({ error }, 'Unhandled rejection');
    void shutdown('unhandledRejection', 1);
  });
};

startServer().catch(async (error) => {
  logger.fatal({ error }, 'Server startup failed');
  await prisma.$disconnect().catch(() => undefined);
  process.exit(1);
});
