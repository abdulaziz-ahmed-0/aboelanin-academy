const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const env = require('./config/env');
const routes = require('./routes');
const { notFound, errorHandler } = require('./middleware/error');

function createApp() {
  const app = express();

  app.set('trust proxy', env.trustProxy);
  app.use(helmet());
  app.use(compression());
  app.use(cors({ origin: env.clientOrigin }));
  // the question-import preview carries a base64 spreadsheet, so it gets its own ceiling
  app.use('/api/admin/questions/import/preview', express.json({ limit: '8mb' }));
  app.use(express.json({ limit: '200kb' }));
  if (env.nodeEnv !== 'test') app.use(morgan('dev'));

  const authLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { message: 'محاولات دخول كتير من الشبكة دي. استنى 10 دقايق وجرّب تاني' } },
  });

  // a broad ceiling for the public API; the auth routes keep their own tighter one
  const apiLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 1200,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { message: 'طلبات كتير في وقت قصير. استنى دقيقتين وجرّب تاني' } },
  });

  app.use('/api/auth', authLimiter);
  if (env.nodeEnv !== 'test') app.use('/api', apiLimiter);
  app.use('/api', routes);
  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
