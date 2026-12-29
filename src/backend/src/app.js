import express from 'express';
import helmet from 'helmet';
import path from 'node:path';
import { loadUser } from './middleware/auth.js';
import { errorHandler, notFoundHandler, requireJsonForWrites } from './middleware/errors.js';
import { authRoutes } from './routes/auth.js';
import { climbRoutes } from './routes/climb.js';
import { habitRoutes } from './routes/habits.js';
import { progressRoutes } from './routes/progress.js';
import { settingsRoutes } from './routes/settings.js';
import { createAuthService } from './services/authService.js';
import { createDashboardService } from './services/dashboardService.js';
import { createEntryService } from './services/entryService.js';
import { createHabitService } from './services/habitService.js';
import { createIdeaService } from './services/ideaService.js';

/**
 * Builds the Express app. `db` is a pg Pool (or anything with `.query`);
 * `now` (the server clock) and `fetchImpl` (calls to the AI) can be injected in tests.
 */
export function createApp({ db, config, now, fetchImpl }) {
  const authService = createAuthService({ db, sessionTtlDays: config.sessionTtlDays });
  const habitService = createHabitService({ db });
  const entryService = createEntryService({ db, habitService, now });
  const ideaService = createIdeaService({
    apiKey: config.anthropicApiKey,
    model: config.aiModel,
    fetchImpl,
  });
  const dashboardService = createDashboardService({ db });

  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', 1);
  app.use(helmet());

  const api = express.Router();
  api.use(express.json({ limit: '16kb' }));
  api.use(requireJsonForWrites);
  api.use(loadUser(authService));
  api.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store'); // responses contain private data
    next();
  });
  api.get('/health', (_req, res) => res.json({ status: 'ok' }));
  api.use('/auth', authRoutes({ authService, config }));
  api.use('/habits', habitRoutes({ habitService, entryService, ideaService, config }));
  api.use('/settings', settingsRoutes({ db }));
  api.use('/climb', climbRoutes({ db }));
  api.use('/', progressRoutes({ entryService, dashboardService }));
  api.use(notFoundHandler);

  app.use('/api/v1', api);

  if (config.staticDir) {
    app.use(express.static(config.staticDir, { index: false }));
    // Client-side routes fall back to index.html.
    app.get(/^(?!\/api\/).*/, (_req, res) =>
      res.sendFile(path.join(config.staticDir, 'index.html')),
    );
  }

  app.use(errorHandler);
  return app;
}
