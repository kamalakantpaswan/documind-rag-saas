import express from 'express';
import { ObjectId } from 'mongodb';
import { z } from 'zod';
import { getCollections } from '../config/db.js';
import { getPlanLimits } from '../config/env.js';
import { getTodayKey, requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { aiLimiter } from '../middleware/rateLimit.js';
import { queryDocumentWithRAG } from '../services/ragService.js';

const router = express.Router();

const askSchema = z.object({
  question: z.string().trim().min(2, 'Please enter a question.').max(2000),
});

function serializeMessage(msg) {
  return {
    id: msg._id.toString(),
    role: msg.role,
    content: msg.content,
    citations: msg.citations || [],
    createdAt: msg.createdAt,
  };
}

router.use(requireAuth);

router.get('/:documentId', async (req, res, next) => {
  try {
    const { documentId } = req.params;
    if (!ObjectId.isValid(documentId)) {
      throw new AppError('Invalid document ID.', 400);
    }

    const userId = req.user._id.toString();
    const { documents, messages } = getCollections();

    const doc = await documents.findOne({ _id: new ObjectId(documentId), userId });
    if (!doc) {
      throw new AppError('Document not found.', 404);
    }

    const history = await messages
      .find({ userId, documentId })
      .sort({ createdAt: 1 })
      .toArray();

    res.json({
      messages: history.map(serializeMessage),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/:documentId', aiLimiter, async (req, res, next) => {
  try {
    const { documentId } = req.params;
    if (!ObjectId.isValid(documentId)) {
      throw new AppError('Invalid document ID.', 400);
    }

    const parsed = askSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0].message, 400);
    }

    const userId = req.user._id.toString();
    const today = getTodayKey();
    const limits = getPlanLimits(req.user.plan);
    const currentQueries = req.user.usageDate === today ? req.user.queriesToday || 0 : 0;

    if (currentQueries >= limits.maxQueriesPerDay) {
      throw new AppError(
        `Daily query limit reached (${limits.maxQueriesPerDay} queries/day on ${req.user.plan.toUpperCase()} plan). Upgrade to Pro to continue.`,
        429
      );
    }

    const { documents, messages, users } = getCollections();
    const doc = await documents.findOne({ _id: new ObjectId(documentId), userId });
    if (!doc) {
      throw new AppError('Document not found.', 404);
    }

    const priorHistory = await messages
      .find({ userId, documentId })
      .sort({ createdAt: 1 })
      .limit(20)
      .toArray();

    const { answer, citations } = await queryDocumentWithRAG({
      userId,
      documentId,
      fileName: doc.fileName,
      question: parsed.data.question,
      history: priorHistory,
    });

    const now = new Date();
    const userMsg = {
      userId,
      documentId,
      role: 'user',
      content: parsed.data.question,
      citations: [],
      createdAt: now,
    };
    const assistantMsg = {
      userId,
      documentId,
      role: 'assistant',
      content: answer,
      citations,
      createdAt: new Date(now.getTime() + 1),
    };

    const insertResult = await messages.insertMany([userMsg, assistantMsg]);

    const nextQueriesCount = currentQueries + 1;
    await users.updateOne(
      { _id: req.user._id },
      { $set: { usageDate: today, queriesToday: nextQueriesCount } }
    );

    res.status(201).json({
      userMessage: serializeMessage({ ...userMsg, _id: insertResult.insertedIds[0] }),
      assistantMessage: serializeMessage({ ...assistantMsg, _id: insertResult.insertedIds[1] }),
      usage: {
        queriesToday: nextQueriesCount,
        maxQueriesPerDay: limits.maxQueriesPerDay,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/:documentId', async (req, res, next) => {
  try {
    const { documentId } = req.params;
    if (!ObjectId.isValid(documentId)) {
      throw new AppError('Invalid document ID.', 400);
    }

    const userId = req.user._id.toString();
    const { messages } = getCollections();
    await messages.deleteMany({ userId, documentId });

    res.json({ message: 'Chat history cleared.' });
  } catch (err) {
    next(err);
  }
});

export default router;
