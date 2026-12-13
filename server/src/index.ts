import app from './app.js';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';
import { prisma } from './lib/prisma.js';

async function connectWithRetry(maxAttempts = 5, delayMs = 2000) {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await prisma.$connect();
      return;
    } catch (error) {
      if (attempt === maxAttempts) throw error;
      logger.warn(`Database connection attempt ${attempt}/${maxAttempts} failed; retrying in ${delayMs}ms...`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

async function startServer() {
  try {
    await connectWithRetry();
    logger.info('Connected to MySQL Database via Prisma.');

    app.listen(env.PORT, () => {
      logger.info(`=======================================================`);
      logger.info(` QuettaBazaar Server is running at http://localhost:${env.PORT}`);
      logger.info(` Environment: ${env.NODE_ENV}`);
      logger.info(` API Health:  http://localhost:${env.PORT}/api/v1/health`);
      logger.info(`=======================================================`);
    });
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();
