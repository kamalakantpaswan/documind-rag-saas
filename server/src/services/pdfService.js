import { createRequire } from 'node:module';
import { Readable } from 'node:stream';
import { ObjectId } from 'mongodb';
import { getCollections } from '../config/db.js';
import { AppError } from '../middleware/errorHandler.js';

const require = createRequire(import.meta.url);
// Import internal implementation directly to avoid pdf-parse/index.js debug self-test behavior.
const pdfParse = require('pdf-parse/lib/pdf-parse.js');

/**
 * Extracts text per page from a PDF buffer using pdf-parse's page renderer hook.
 */
export async function extractPdfPages(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new AppError('Uploaded file is empty.', 400);
  }

  const pages = [];
  let fallbackPageCounter = 0;

  const options = {
    pagerender: async (pageData) => {
      fallbackPageCounter += 1;
      const pageNumber = pageData.pageNumber || fallbackPageCounter;
      const textContent = await pageData.getTextContent({
        normalizeWhitespace: true,
        disableCombineTextItems: false,
      });

      let lastY = null;
      let pageText = '';
      for (const item of textContent.items) {
        const y = item.transform?.[5];
        if (lastY === null || Math.abs(lastY - y) < 2) {
          pageText += (pageText && !pageText.endsWith(' ') ? ' ' : '') + item.str;
        } else {
          pageText += '\n' + item.str;
        }
        lastY = y;
      }

      const cleaned = pageText.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
      pages.push({ pageNumber, text: cleaned });
      return cleaned;
    },
  };

  let parsed;
  try {
    // Copy into a dedicated Uint8Array so pdf.js never reads at a wrong Buffer pool byteOffset.
    parsed = await pdfParse(new Uint8Array(buffer), options);
  } catch (err) {
    throw new AppError(`Could not parse PDF file: ${err.message}`, 400);
  }

  const nonEmptyPages = pages.filter((p) => p.text.length > 0);
  if (nonEmptyPages.length === 0) {
    throw new AppError(
      'No extractable text found in this PDF. Scanned image-only PDFs require OCR before indexing.',
      400
    );
  }

  return {
    numPages: parsed.numpages || pages.length,
    pages: nonEmptyPages,
    info: parsed.info || {},
  };
}

/**
 * Stores raw PDF bytes in MongoDB GridFS so the viewer works across stateless restarts.
 */
export function storePdfInGridFS(buffer, { fileName, userId }) {
  const { pdfBucket } = getCollections();

  return new Promise((resolve, reject) => {
    const uploadStream = pdfBucket.openUploadStream(fileName, {
      contentType: 'application/pdf',
      metadata: { userId, fileName },
    });

    uploadStream.on('error', (err) => reject(err));
    uploadStream.on('finish', () => resolve(uploadStream.id));

    Readable.from(buffer).pipe(uploadStream);
  });
}

export function openPdfReadStream(gridFsId) {
  const { pdfBucket } = getCollections();
  return pdfBucket.openDownloadStream(new ObjectId(gridFsId));
}

export async function deletePdfFromGridFS(gridFsId) {
  if (!gridFsId) return;
  const { pdfBucket } = getCollections();
  try {
    await pdfBucket.delete(new ObjectId(gridFsId));
  } catch (err) {
    // Ignore missing file errors during cleanup.
    if (!String(err.message).includes('FileNotFound')) {
      throw err;
    }
  }
}

/**
 * Generates a valid multi-page PDF buffer for the one-click Sample Document demo.
 */
export function buildSamplePdfBuffer() {
  const pagesText = [
    [
      'DocuMind AI - Sample Technical Whitepaper (Page 1)',
      'Overview: Retrieval-Augmented Generation (RAG) SaaS Architecture',
      '1. Document Ingestion Pipeline:',
      'Uploaded PDF documents are parsed page by page to preserve exact page numbers.',
      'Text is segmented into overlapping chunks (1000 characters with 200 overlap) via LangChain.',
      'Each chunk is embedded into a high-dimensional vector using Google Gemini Embeddings.',
      'Vectors and tenant metadata (userId, documentId) are stored in MongoDB Atlas.',
    ],
    [
      'DocuMind AI - Sample Technical Whitepaper (Page 2)',
      '2. Vector Retrieval & Grounded Generation:',
      'When a user asks a question, the query is converted into an embedding vector.',
      'MongoDB Atlas Vector Search performs cosine similarity search with strict pre-filtering',
      'so each user can only query chunks belonging to their own authorized document.',
      'Retrieved top-K passages are injected into a grounded Gemini prompt that enforces',
      'explicit [Page X] citations and prevents hallucinating unsupported claims.',
      '3. SaaS Multi-Tenancy & Quotas: Free tier allows 3 PDFs and 25 queries per day; Pro allows 50 PDFs.',
    ],
  ];

  const escapePdfText = (s) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

  const objects = [];
  const addObj = (body) => {
    objects.push(body);
    return objects.length;
  };

  const catalogId = addObj('<< /Type /Catalog /Pages 2 0 R >>');
  const pagesId = addObj(''); // placeholder for object 2
  const fontId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');

  const pageIds = [];
  for (const lines of pagesText) {
    const contentLines = ['BT', '/F1 12 Tf', '50 740 Td', '18 TL'];
    lines.forEach((line, idx) => {
      if (idx === 0) {
        contentLines.push(`(${escapePdfText(line)}) Tj`);
      } else {
        contentLines.push(`T* (${escapePdfText(line)}) Tj`);
      }
    });
    contentLines.push('ET');
    const streamBody = contentLines.join('\n');
    const contentId = addObj(
      `<< /Length ${Buffer.byteLength(streamBody, 'utf8')} >>\nstream\n${streamBody}\nendstream`
    );
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((body, idx) => {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += `${idx + 1} 0 obj\n${body}\nendobj\n`;
  });

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}
