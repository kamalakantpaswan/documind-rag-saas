import express from 'express';
import multer from 'multer';
import { ObjectId } from 'mongodb';
import { getCollections } from '../config/db.js';
import { env, getPlanLimits } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  buildSamplePdfBuffer,
  deletePdfFromGridFS,
  extractPdfPages,
  openPdfReadStream,
  storePdfInGridFS,
} from '../services/pdfService.js';
import { ingestDocumentToVectorStore } from '../services/ragService.js';

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.limits.maxPdfSizeMb * 1024 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    const isPdf =
      file.mimetype === 'application/pdf' ||
      file.originalname.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      return cb(new AppError('Only PDF files are supported.', 400));
    }
    cb(null, true);
  },
});

function serializeDocument(doc) {
  return {
    id: doc._id.toString(),
    fileName: doc.fileName,
    fileSize: doc.fileSize,
    numPages: doc.numPages,
    chunkCount: doc.chunkCount,
    embeddingDimensions: doc.embeddingDimensions,
    isSample: Boolean(doc.isSample),
    createdAt: doc.createdAt,
  };
}

async function processAndSavePdf({ buffer, fileName, user, isSample = false }) {
  const userId = user._id.toString();
  const limits = getPlanLimits(user.plan);
  const { documents } = getCollections();

  const existingCount = await documents.countDocuments({ userId });
  if (existingCount >= limits.maxDocs) {
    throw new AppError(
      `Your ${user.plan.toUpperCase()} plan allows up to ${limits.maxDocs} PDFs. Delete an existing document or upgrade to Pro.`,
      403
    );
  }

  const parsed = await extractPdfPages(buffer);
  const documentId = new ObjectId();
  const documentIdStr = documentId.toString();

  let gridFsId = null;
  try {
    gridFsId = await storePdfInGridFS(buffer, { fileName, userId });

    const { chunkCount, embeddingDimensions } = await ingestDocumentToVectorStore({
      pages: parsed.pages,
      userId,
      documentId: documentIdStr,
      fileName,
    });

    const docRecord = {
      _id: documentId,
      userId,
      fileName,
      fileSize: buffer.length,
      numPages: parsed.numPages,
      chunkCount,
      embeddingDimensions,
      gridFsId,
      isSample,
      createdAt: new Date(),
    };

    await documents.insertOne(docRecord);
    return serializeDocument(docRecord);
  } catch (err) {
    // Roll back GridFS file & partial chunks if ingestion fails.
    const { chunks } = getCollections();
    await Promise.allSettled([
      gridFsId ? deletePdfFromGridFS(gridFsId) : Promise.resolve(),
      chunks.deleteMany({ userId, documentId: documentIdStr }),
    ]);
    throw err;
  }
}

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const { documents } = getCollections();
    const list = await documents
      .find({ userId: req.user._id.toString() })
      .sort({ createdAt: -1 })
      .toArray();

    res.json({
      documents: list.map(serializeDocument),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/upload', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      throw new AppError('Please attach a PDF file under form field "file".', 400);
    }

    const saved = await processAndSavePdf({
      buffer: req.file.buffer,
      fileName: req.file.originalname,
      user: req.user,
    });

    res.status(201).json({
      document: saved,
      message: 'PDF indexed successfully into MongoDB Atlas Vector Search.',
    });
  } catch (err) {
    next(err);
  }
});

router.post('/sample', async (req, res, next) => {
  try {
    const sampleBuffer = buildSamplePdfBuffer();
    const saved = await processAndSavePdf({
      buffer: sampleBuffer,
      fileName: 'DocuMind-RAG-Architecture-Whitepaper.pdf',
      user: req.user,
      isSample: true,
    });

    res.status(201).json({
      document: saved,
      message: 'Sample technical whitepaper indexed and ready for chat.',
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/file', async (req, res, next) => {
  try {
    if (!ObjectId.isValid(req.params.id)) {
      throw new AppError('Invalid document ID.', 400);
    }

    const { documents } = getCollections();
    const doc = await documents.findOne({
      _id: new ObjectId(req.params.id),
      userId: req.user._id.toString(),
    });

    if (!doc) {
      throw new AppError('Document not found.', 404);
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${encodeURIComponent(doc.fileName)}"`
    );

    const stream = openPdfReadStream(doc.gridFsId);
    stream.on('error', (err) => next(new AppError(`Failed to read PDF file: ${err.message}`, 500)));
    stream.pipe(res);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    if (!ObjectId.isValid(req.params.id)) {
      throw new AppError('Invalid document ID.', 400);
    }

    const userId = req.user._id.toString();
    const docObjectId = new ObjectId(req.params.id);
    const { documents, chunks, messages } = getCollections();

    const doc = await documents.findOne({ _id: docObjectId, userId });
    if (!doc) {
      throw new AppError('Document not found.', 404);
    }

    await Promise.all([
      documents.deleteOne({ _id: docObjectId, userId }),
      chunks.deleteMany({ userId, documentId: req.params.id }),
      messages.deleteMany({ userId, documentId: req.params.id }),
      deletePdfFromGridFS(doc.gridFsId),
    ]);

    res.json({ deletedId: req.params.id, message: 'Document and vector embeddings deleted.' });
  } catch (err) {
    next(err);
  }
});

export default router;
