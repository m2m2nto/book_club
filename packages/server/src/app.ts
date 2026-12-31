import type { ApiResponse } from '@book-club/shared';
import { DrizzleQueryError } from 'drizzle-orm';
import express, {
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';

import { env } from './env.js';
import { passportInstance } from './auth/passport.js';
import { sessionMiddleware } from './auth/session.js';
import { csrfProtection } from './middleware/csrf.js';
import { adminRouter } from './routes/admin.js';
import { adminSuggestionsRouter } from './routes/admin-suggestions.js';
import { authRouter } from './routes/auth.js';
import { bookSurveysRouter } from './routes/book-surveys.js';
import { booksRouter } from './routes/books.js';
import { calendarRouter } from './routes/calendar.js';
import { cronRouter } from './routes/cron.js';
import { dashboardRouter } from './routes/dashboard.js';
import { dateSurveysRouter } from './routes/date-surveys.js';
import { meetingsRouter } from './routes/meetings.js';
import { ordersRouter } from './routes/orders.js';
import { settingsRouter } from './routes/settings.js';
import { statsRouter } from './routes/stats.js';
import { suggestionsRouter } from './routes/suggestions.js';
import { usersRouter } from './routes/users.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientDistPath = path.resolve(__dirname, '../../client/dist');

const limitWindow = {
  windowMs: 15 * 60 * 1000,
  standardHeaders: true,
  legacyHeaders: false,
};

// Members often share one network, so only failed attempts count here.
const passwordRateLimit = rateLimit({
  ...limitWindow,
  max: () => (env.nodeEnv === 'test' ? 1_000 : 20),
  skipSuccessfulRequests: true,
});

const forgotPasswordRateLimit = rateLimit({
  ...limitWindow,
  max: () => (env.nodeEnv === 'test' ? 1_000 : 20),
});

const apiRateLimit = rateLimit({
  ...limitWindow,
  max: () => (env.nodeEnv === 'test' ? 5_000 : 300),
  keyGenerator: (req) =>
    req.user ? `user:${req.user.id}` : (req.ip ?? 'unknown'),
});

export const createApp = () => {
  const app = express();

  if (env.nodeEnv === 'production') {
    app.set('trust proxy', 1);
  }

  app.use(
    helmet({
      contentSecurityPolicy:
        env.nodeEnv === 'production'
          ? {
              directives: {
                // Book covers come from other sites. Keep in step with vercel.json.
                'img-src': ["'self'", 'data:', 'https:'],
              },
            }
          : false,
    }),
  );
  app.get('/api/health', (_req, res) => {
    const response: ApiResponse<{ status: string }> = {
      data: {
        status: 'ok',
      },
      error: null,
    };

    res.status(200).json(response);
  });

  app.use('/api/cron', cronRouter);

  app.use(express.json({ limit: '1mb' }));
  app.use(sessionMiddleware);
  app.use(passportInstance.initialize());
  app.use(passportInstance.session());
  app.use(csrfProtection);

  app.post(['/auth/login', '/auth/reset-password'], passwordRateLimit);
  app.post('/auth/forgot-password', forgotPasswordRateLimit);
  app.use('/auth', authRouter);

  app.use('/api', apiRateLimit);
  app.use('/api/calendar', calendarRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/books', booksRouter);
  app.use('/api/book-surveys', bookSurveysRouter);
  app.use('/api/meetings', meetingsRouter);
  app.use('/api/date-surveys', dateSurveysRouter);
  app.use('/api/orders', ordersRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/settings', settingsRouter);
  app.use('/api/stats', statsRouter);
  app.use('/api/suggestions', suggestionsRouter);
  app.use('/api/admin/suggestions', adminSuggestionsRouter);
  app.use('/api/admin', adminRouter);

  if (env.nodeEnv === 'production' && fs.existsSync(clientDistPath)) {
    app.use(express.static(clientDistPath));
    app.get(/^(?!\/api|\/auth).*/, (_req, res) => {
      res.sendFile(path.join(clientDistPath, 'index.html'));
    });
  }

  app.use((_req, res) => {
    const response: ApiResponse<null> = {
      data: null,
      error: { code: 'NOT_FOUND', message: 'Not found.' },
    };

    res.status(404).json(response);
  });

  app.use(
    // Express only treats this as an error handler if it takes four arguments.
    (error: unknown, _req: Request, res: Response, next: NextFunction) => {
      if (res.headersSent) {
        next(error);
        return;
      }

      const status = (error as { status?: unknown } | null)?.status;
      if (typeof status === 'number' && status >= 400 && status < 500) {
        const response: ApiResponse<null> = {
          data: null,
          error: { code: 'BAD_REQUEST', message: 'Invalid request.' },
        };

        res.status(status).json(response);
        return;
      }

      const message =
        error instanceof Error && env.nodeEnv !== 'production'
          ? error.message
          : 'Internal server error.';

      if (env.nodeEnv !== 'test') {
        // The query error lists its values, such as session ids and password
        // hashes, so log only what caused it.
        console.error(
          '[server:error]',
          error instanceof DrizzleQueryError ? error.cause : error,
        );
      }

      const response: ApiResponse<null> = {
        data: null,
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message,
        },
      };

      res.status(500).json(response);
    },
  );

  return app;
};
