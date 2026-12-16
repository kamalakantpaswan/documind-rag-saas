import express from 'express';
import { connectDB, ensureVectorSearchIndex } from '../config/db.js';
import { env } from '../config/env.js';

const router = express.Router();

router.get('/', async (req, res) => {
  const status = {
    ok: true,
    service: 'documind-rag-api',
    timestamp: new Date().toISOString(),
    models: {
      chat: env.geminiChatModel,
      embedding: env.geminiEmbeddingModel,
    },
    checks: {
      geminiConfigured: Boolean(env.geminiApiKey),
      mongodb: 'disconnected',
      vectorIndex: 'unknown',
    },
  };

  try {
    const { db } = await connectDB();
    await db.command({ ping: 1 });
    status.checks.mongodb = 'connected';
    const idx = await ensureVectorSearchIndex();
    status.checks.vectorIndex = idx.exists ? idx.status : `missing (${idx.error || 'configure in Atlas'})`;
  } catch (err) {
    status.ok = false;
    status.checks.mongodb = `error: ${err.message}`;
  }

  res.status(status.ok ? 200 : 503).json(status);
});

export default router;
