import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { connectDB } from './config/db.js';
import { env, validateStartupConfig } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimit.js';
import authRoutes from './routes/authRoutes.js';
import chatRoutes from './routes/chatRoutes.js';
import docRoutes from './routes/docRoutes.js';
import healthRoutes from './routes/healthRoutes.js';

const app = express();

// Trust proxy headers when deployed behind Render / Vercel reverse proxies.
app.set('trust proxy', 1);

const allowedOrigins = env.clientUrl
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked origin: ${origin}`));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
app.use('/api', apiLimiter);

app.get('/', (_req, res) => {
  res.json({
    name: 'DocuMind AI — Chat with PDF (RAG) API',
    health: '/api/health',
  });
});

app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/documents', docRoutes);
app.use('/api/chat', chatRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

async function start() {
  const warnings = validateStartupConfig();
  warnings.forEach((w) => console.warn(`[Config Warning] ${w}`));

  if (env.mongodbUri) {
    try {
      await connectDB();
      console.log(`[MongoDB] Connected to database "${env.mongodbDbName}"`);
    } catch (err) {
      console.error(`[MongoDB] Initial connection failed: ${err.message}`);
    }
  }

  app.listen(env.port, () => {
    console.log(`[Server] DocuMind RAG API listening on port ${env.port} (${env.nodeEnv})`);
  });
}

start();

export default app;
