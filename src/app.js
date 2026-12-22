import express from 'express';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import { fileURLToPath } from 'node:url';
import { logger } from './logger.js';
import { createRepositories } from './repositories/index.js';
import { createAuthService } from './services/auth.js';
import { csrf } from './middleware/security.js';
import { authRoutes } from './routes/auth.js';
import { applicationRoutes } from './routes/application.js';
import { ingestionConfig } from './ingestion/config.js';
import { createSurveyRepository } from './repositories/surveys.js';
import { createIngestionService } from './services/ingestion.js';
import { csvUpload } from './middleware/upload.js';
import { requireAuth, allowRoles } from './middleware/security.js';
import { surveyRoutes } from './routes/surveys.js';
import { rateLimit } from 'express-rate-limit';
import { analysisConfig } from './analysis/config.js';
import { createAnalysisRepository } from './repositories/analyses.js';
import { createAnalysisService } from './services/analyses.js';
import { analysisRoutes } from './routes/analyses.js';
import { createRecommendationRepository } from './repositories/recommendations.js';
import { createRecommendationService } from './services/recommendations.js';
import { loadPlaybook } from './recommendations/playbook.js';
import { recommendationRoutes, recommendationStartRoutes } from './routes/recommendations.js';
import { publicMessage, logError } from './security/errors.js';
import { createQuestionnaireRepository } from './repositories/questionnaire.js';
import { createQuestionnaireService } from './services/questionnaire.js';
import { questionnaireRoutes } from './routes/questionnaire.js';
import { createResultsRepository } from './repositories/results.js';
import { resultsRoutes } from './routes/results.js';
import { createNeonUploadStore } from './neon/storage.js';
import { createNeonIdentityProvider } from './neon/auth.js';
import { neonRoutes } from './neon/routes.js';
import { postgresRateLimitStore } from './security/rate-limit-store.js';
import { createUploadRepository } from './repositories/uploads.js';
import { createDirectUploadService } from './services/direct-uploads.js';

export function createApp({ config, pool, repositories = createRepositories(pool), sessionStore, httpLogger = logger, uploadStore }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.set('view engine', 'ejs');
  app.set('views', fileURLToPath(new URL('./views', import.meta.url)));
  app.use(helmet(config.neon?.storage ? { contentSecurityPolicy: { directives: { connectSrc: ["'self'", new URL(config.neon.storage.endpoint).origin] } } } : undefined));
  app.use('/assets', express.static(fileURLToPath(new URL('../public', import.meta.url)), { dotfiles: 'deny' }));
  app.use(pinoHttp({ logger: httpLogger, autoLogging: config.production, serializers: {
    err: logError,
    req: req => ({ method: req.method, route: typeof req.raw?.route?.path === 'string' ? req.raw.route.path : undefined }),
    res: res => ({ statusCode: res.statusCode }),
  } }));
  app.get('/health', async (req, res) => {
    try { await pool.query('SELECT 1'); res.json({ status: 'ok' }); }
    catch { res.status(503).json({ status: 'unavailable' }); }
  });
  app.use(express.urlencoded({ extended: false, limit: '64kb' }));
  app.use(express.json({ limit: '16kb' }));
  const cookie = { httpOnly: true, secure: config.cookieSecure, sameSite: 'lax', path: '/' };
  app.use(session({
    name: 'everwell.sid', secret: config.sessionSecret,
    store: sessionStore || new (connectPgSimple(session))({ pool, tableName: 'sessions', createTableIfMissing: false }),
    resave: false, saveUninitialized: false, rolling: true,
    cookie: { ...cookie, maxAge: 30 * 60 * 1000 },
  }));
  const auth = createAuthService(repositories, config.neon?.authBaseUrl ? createNeonIdentityProvider(config.neon, config.sessionSecret) : null);
  app.locals.neonAuthEnabled = Boolean(config.neon?.authBaseUrl);
  app.use(async (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    res.locals.currentPath = req.path;
    if (req.session.identity && Date.now() - (req.session.authenticatedAt || 0) > 12 * 60 * 60 * 1000) {
      await new Promise((resolve, reject) => req.session.regenerate(err => err ? reject(err) : resolve()));
    }
    req.user = await auth.restore(req.session.identity);
    res.locals.user = req.user;
    next();
  });
  const settings = config.ingestion || ingestionConfig();
  const surveys = createSurveyRepository(pool);
  const storage = uploadStore || (config.neon?.storage ? createNeonUploadStore(config.neon.storage) : undefined);
  const ingestion = createIngestionService(surveys, settings, config.uploadDir || './uploads', storage);
  const directUploads = storage?.signUpload ? createDirectUploadService(createUploadRepository(pool), storage, settings) : null;
  // Parse bounded multipart data after authentication/authorization, before the
  // global CSRF check. No file is written until CSRF succeeds in the route.
  const uploadLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false, ...(config.production ? { store: postgresRateLimitStore(pool, config.sessionSecret, 'upload') } : {}) });
  app.post('/surveys/direct', requireAuth, allowRoles('admin', 'analyst'), uploadLimit);
  app.post('/surveys/direct/:id/complete', requireAuth, allowRoles('admin', 'analyst'),
    rateLimit({ windowMs: 15 * 60 * 1000, limit: 60, standardHeaders: 'draft-8', legacyHeaders: false, ...(config.production ? { store: postgresRateLimitStore(pool, config.sessionSecret, 'upload-completion') } : {}) }));
  app.post('/surveys', requireAuth, allowRoles('admin', 'analyst'), uploadLimit, (req, res, next) => {
    if (config.production && directUploads) return res.status(400).render('error', { message: 'Use the private upload form to send CSV files directly to storage.' });
    next();
  }, csvUpload(settings));
  app.use(csrf);
  app.use(authRoutes(auth, cookie, config.production ? postgresRateLimitStore(pool, config.sessionSecret, 'login') : undefined));
  app.use('/integrations/neon', neonRoutes(config.neon));
  const playbook = config.playbook || loadPlaybook();
  const questionnaire = createQuestionnaireRepository(pool);
  app.use('/questionnaire', questionnaireRoutes(questionnaire, createQuestionnaireService(questionnaire, playbook), playbook));
  app.use('/surveys', surveyRoutes(surveys, ingestion, settings, directUploads));
  const analyses = createAnalysisRepository(pool);
  app.use('/analyses', analysisRoutes(analyses, createAnalysisService(analyses, config.analysis || analysisConfig())));
  app.use('/analyses', resultsRoutes(createResultsRepository(pool)));
  const recommendationRepository = createRecommendationRepository(pool);
  const recommendationService = createRecommendationService(recommendationRepository, playbook);
  app.use('/analyses', recommendationStartRoutes(recommendationService));
  app.use('/recommendations', recommendationRoutes(recommendationRepository, recommendationService));
  app.use(applicationRoutes(repositories));
  app.use((req, res) => res.status(404).render('error', { message: 'Not found' }));
  app.use((error, req, res, next) => {
    req.log.error({ err: error }, 'Request failed');
    if (res.headersSent) return next(error);
    const status = [400, 403, 404, 409, 413, 503].includes(error.status) ? error.status : 500;
    res.status(status).render('error', { message: publicMessage(error), user: req.user || null });
  });
  return app;
}
