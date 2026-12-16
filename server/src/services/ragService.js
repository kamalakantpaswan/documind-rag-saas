import { Document } from '@langchain/core/documents';
import { AIMessage, HumanMessage, SystemMessage } from '@langchain/core/messages';
import { ChatGoogleGenerativeAI, GoogleGenerativeAIEmbeddings } from '@langchain/google-genai';
import { MongoDBAtlasVectorSearch } from '@langchain/mongodb';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { ensureVectorSearchIndex, getCollections } from '../config/db.js';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

function assertGeminiConfigured() {
  if (!env.geminiApiKey) {
    throw new AppError(
      'GEMINI_API_KEY is not configured on the server. Add it in server/.env or host environment variables.',
      500
    );
  }
}

export function createEmbeddingsClient() {
  assertGeminiConfigured();
  return new GoogleGenerativeAIEmbeddings({
    apiKey: env.geminiApiKey,
    model: env.geminiEmbeddingModel,
  });
}

export function createChatModel() {
  assertGeminiConfigured();
  return new ChatGoogleGenerativeAI({
    apiKey: env.geminiApiKey,
    model: env.geminiChatModel,
    temperature: 0.2,
    maxOutputTokens: 1500,
  });
}

export function getVectorStore(embeddings) {
  const { chunks } = getCollections();
  return new MongoDBAtlasVectorSearch(embeddings, {
    collection: chunks,
    indexName: env.vectorIndexName,
    textKey: 'text',
    embeddingKey: 'embedding',
  });
}

/**
 * Splits extracted PDF pages into overlapping chunks while preserving page metadata.
 */
export async function splitPagesIntoDocuments({ pages, userId, documentId, fileName }) {
  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 1000,
    chunkOverlap: 200,
  });

  const docs = [];
  let chunkIndex = 0;

  for (const page of pages) {
    const pageChunks = await splitter.splitText(page.text);
    for (const chunkText of pageChunks) {
      const trimmed = chunkText.trim();
      if (!trimmed) continue;

      docs.push(
        new Document({
          pageContent: trimmed,
          metadata: {
            userId,
            documentId,
            fileName,
            pageNumber: page.pageNumber,
            chunkIndex,
          },
        })
      );
      chunkIndex += 1;
    }
  }

  return docs;
}

/**
 * Embeds PDF chunks with Gemini and stores vectors + metadata in MongoDB Atlas.
 */
export async function ingestDocumentToVectorStore({ pages, userId, documentId, fileName }) {
  const docs = await splitPagesIntoDocuments({ pages, userId, documentId, fileName });
  if (docs.length === 0) {
    throw new AppError('Could not produce any text chunks from this PDF.', 400);
  }

  const embeddings = createEmbeddingsClient();
  const texts = docs.map((d) => d.pageContent);

  let vectors;
  try {
    vectors = await embeddings.embedDocuments(texts);
  } catch (err) {
    throw new AppError(`Gemini embedding failed: ${err.message}`, 502);
  }

  const invalidVector =
    !Array.isArray(vectors) ||
    vectors.length !== docs.length ||
    vectors.some((v) => !Array.isArray(v) || v.length === 0);

  if (invalidVector) {
    throw new AppError(
      'Gemini embedding API returned empty vectors. Check GEMINI_API_KEY and GEMINI_EMBEDDING_MODEL.',
      502
    );
  }

  const vectorStore = getVectorStore(embeddings);
  await vectorStore.addVectors(vectors, docs);

  // Best-effort index creation on Atlas if it does not exist yet.
  await ensureVectorSearchIndex();

  return {
    chunkCount: docs.length,
    embeddingDimensions: vectors[0].length,
  };
}

/**
 * Retrieves relevant PDF chunks from MongoDB Atlas Vector Search and generates a cited answer.
 */
export async function queryDocumentWithRAG({ userId, documentId, fileName, question, history = [] }) {
  const embeddings = createEmbeddingsClient();
  const vectorStore = getVectorStore(embeddings);

  let queryVector;
  try {
    queryVector = await embeddings.embedQuery(question);
  } catch (err) {
    throw new AppError(`Failed to embed question with Gemini: ${err.message}`, 502);
  }

  if (!Array.isArray(queryVector) || queryVector.length === 0) {
    throw new AppError('Gemini returned an empty query embedding.', 502);
  }

  let retrieved;
  try {
    retrieved = await vectorStore.similaritySearchVectorWithScore(queryVector, 5, {
      preFilter: {
        userId: { $eq: userId },
        documentId: { $eq: documentId },
      },
    });
  } catch (err) {
    const msg = String(err.message || '');
    if (msg.toLowerCase().includes('index') || msg.includes('$vectorSearch')) {
      throw new AppError(
        `MongoDB Atlas Vector Search index "${env.vectorIndexName}" is missing or not ready. Create it in Atlas on collection "document_chunks" with vector path "embedding" (${env.embeddingDimensions} dims, cosine) and filter fields "userId", "documentId".`,
        503
      );
    }
    throw new AppError(`Vector retrieval failed: ${msg}`, 502);
  }

  if (!retrieved || retrieved.length === 0) {
    return {
      answer:
        'I could not find any matching passages in this document for your question. Note: if you just created your MongoDB Atlas Vector Search index, wait ~30 seconds for indexing to complete and try again.',
      citations: [],
    };
  }

  const contextBlocks = retrieved.map(([doc, score], idx) => {
    const page = doc.metadata?.pageNumber || 1;
    return `[Source ${idx + 1} | Page ${page} | Relevance ${score.toFixed(3)}]\n${doc.pageContent}`;
  });

  const systemPrompt = [
    `You are DocuMind AI, an expert document intelligence assistant.`,
    `Answer the user's question using ONLY the retrieved context excerpts from "${fileName}".`,
    `Rules:`,
    `1. Cite page numbers inline like [Page 3] whenever you state facts from a source.`,
    `2. If the retrieved context does not contain enough information to answer, clearly say so instead of guessing.`,
    `3. Format complex answers cleanly using bullet points or short headings.`,
    ``,
    `Retrieved Document Context:`,
    contextBlocks.join('\n\n---\n\n'),
  ].join('\n');

  const recentTurns = history.slice(-6).map((msg) => {
    return msg.role === 'assistant'
      ? new AIMessage(msg.content)
      : new HumanMessage(msg.content);
  });

  const chatModel = createChatModel();
  let response;
  try {
    response = await chatModel.invoke([
      new SystemMessage(systemPrompt),
      ...recentTurns,
      new HumanMessage(question),
    ]);
  } catch (err) {
    throw new AppError(`Gemini response generation failed: ${err.message}`, 502);
  }

  const answerText =
    typeof response.content === 'string'
      ? response.content
      : Array.isArray(response.content)
        ? response.content.map((part) => part.text || '').join('')
        : String(response.content || '');

  const citations = retrieved.map(([doc, score]) => ({
    pageNumber: doc.metadata?.pageNumber || 1,
    chunkIndex: doc.metadata?.chunkIndex ?? 0,
    score: Number(score.toFixed(4)),
    snippet: doc.pageContent.slice(0, 240) + (doc.pageContent.length > 240 ? '...' : ''),
  }));

  return {
    answer: answerText.trim(),
    citations,
  };
}
