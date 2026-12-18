import dotenv from 'dotenv';

dotenv.config();

const toInt = (val, fallback) => {
  const parsed = Number.parseInt(val, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

export const env = {
  port: toInt(process.env.PORT, 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',

  mongodbUri: process.env.MONGODB_URI || '',
  mongodbDbName: process.env.MONGODB_DB_NAME || 'documind_rag',
  vectorIndexName: process.env.MONGODB_VECTOR_INDEX || 'vector_index',

  geminiApiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '',
  geminiChatModel: process.env.GEMINI_CHAT_MODEL || 'gemini-3.5-flash-lite',
  geminiEmbeddingModel: process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001',
  embeddingDimensions: toInt(process.env.EMBEDDING_DIMENSIONS, 3072),

  jwtSecret: process.env.JWT_SECRET || 'dev-only-insecure-secret-change-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',

  limits: {
    free: {
      maxDocs: toInt(process.env.FREE_MAX_DOCS, 3),
      maxQueriesPerDay: toInt(process.env.FREE_MAX_QUERIES_PER_DAY, 25),
    },
    pro: {
      maxDocs: toInt(process.env.PRO_MAX_DOCS, 50),
      maxQueriesPerDay: toInt(process.env.PRO_MAX_QUERIES_PER_DAY, 500),
    },
    maxPdfSizeMb: toInt(process.env.MAX_PDF_SIZE_MB, 10),
  },
};

export function getPlanLimits(plan) {
  return plan === 'pro' ? env.limits.pro : env.limits.free;
}

export function validateStartupConfig() {
  const warnings = [];
  if (!env.mongodbUri) warnings.push('MONGODB_URI is not set');
  if (!env.geminiApiKey) warnings.push('GEMINI_API_KEY is not set');
  if (env.nodeEnv === 'production' && env.jwtSecret.startsWith('dev-only-')) {
    throw new Error('JWT_SECRET must be set to a strong secret in production.');
  }
  return warnings;
}
