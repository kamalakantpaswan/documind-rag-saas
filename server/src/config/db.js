import { GridFSBucket, MongoClient } from 'mongodb';
import { env } from './env.js';

let client = null;
let db = null;
let pdfBucket = null;

export async function connectDB() {
  if (db) return { client, db, pdfBucket };
  if (!env.mongodbUri) {
    throw new Error('MONGODB_URI is missing. Configure it in server/.env or host environment variables.');
  }

  client = new MongoClient(env.mongodbUri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 10000,
  });

  await client.connect();
  db = client.db(env.mongodbDbName);
  pdfBucket = new GridFSBucket(db, { bucketName: 'pdf_files' });

  await ensureIndexes(db);
  return { client, db, pdfBucket };
}

async function ensureIndexes(database) {
  await Promise.all([
    database.collection('users').createIndex({ email: 1 }, { unique: true }),
    database.collection('documents').createIndex({ userId: 1, createdAt: -1 }),
    database.collection('messages').createIndex({ userId: 1, documentId: 1, createdAt: 1 }),
    database.collection('document_chunks').createIndex({ userId: 1, documentId: 1 }),
  ]);
}

export async function ensureVectorSearchIndex() {
  const { db: database } = await connectDB();
  const chunksCol = database.collection('document_chunks');

  try {
    const existing = await chunksCol.listSearchIndexes(env.vectorIndexName).toArray();
    if (existing.length > 0) {
      return { exists: true, status: existing[0].status || 'READY' };
    }

    await chunksCol.createSearchIndex({
      name: env.vectorIndexName,
      type: 'vectorSearch',
      definition: {
        fields: [
          {
            type: 'vector',
            path: 'embedding',
            numDimensions: env.embeddingDimensions,
            similarity: 'cosine',
          },
          {
            type: 'filter',
            path: 'userId',
          },
          {
            type: 'filter',
            path: 'documentId',
          },
        ],
      },
    });
    return { exists: true, status: 'CREATING' };
  } catch (err) {
    // Non-Atlas MongoDB instances or restricted roles do not support Atlas Search index DDL.
    return { exists: false, error: err.message };
  }
}

export function getCollections() {
  if (!db) {
    throw new Error('Database is not connected yet.');
  }
  return {
    users: db.collection('users'),
    documents: db.collection('documents'),
    chunks: db.collection('document_chunks'),
    messages: db.collection('messages'),
    pdfBucket,
    db,
  };
}

export async function closeDB() {
  if (client) {
    await client.close();
    client = null;
    db = null;
    pdfBucket = null;
  }
}
