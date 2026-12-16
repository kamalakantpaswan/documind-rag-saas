import test from 'node:test';
import assert from 'node:assert/strict';
import { getPlanLimits } from '../src/config/env.js';
import { buildSamplePdfBuffer, extractPdfPages } from '../src/services/pdfService.js';
import { splitPagesIntoDocuments } from '../src/services/ragService.js';

test('buildSamplePdfBuffer and extractPdfPages extract 2 pages cleanly', async () => {
  const buffer = buildSamplePdfBuffer();
  assert.ok(Buffer.isBuffer(buffer));
  assert.ok(buffer.toString('utf8', 0, 8).startsWith('%PDF-1.4'));

  const result = await extractPdfPages(buffer);
  assert.equal(result.numPages, 2);
  assert.equal(result.pages.length, 2);
  assert.equal(result.pages[0].pageNumber, 1);
  assert.equal(result.pages[1].pageNumber, 2);
  assert.match(result.pages[0].text, /Retrieval-Augmented Generation/i);
  assert.match(result.pages[1].text, /MongoDB Atlas Vector Search/i);
});

test('splitPagesIntoDocuments preserves tenant and page metadata', async () => {
  const pages = [
    { pageNumber: 1, text: 'Alpha '.repeat(250) },
    { pageNumber: 2, text: 'Beta content on page two.' },
  ];

  const docs = await splitPagesIntoDocuments({
    pages,
    userId: 'user-123',
    documentId: 'doc-456',
    fileName: 'architecture.pdf',
  });

  assert.ok(docs.length >= 2);
  assert.equal(docs[0].metadata.userId, 'user-123');
  assert.equal(docs[0].metadata.documentId, 'doc-456');
  assert.equal(docs[0].metadata.fileName, 'architecture.pdf');
  assert.equal(docs[0].metadata.pageNumber, 1);
  assert.equal(docs[docs.length - 1].metadata.pageNumber, 2);
});

test('getPlanLimits differentiates free and pro SaaS tiers', () => {
  const free = getPlanLimits('free');
  const pro = getPlanLimits('pro');
  assert.ok(pro.maxDocs > free.maxDocs);
  assert.ok(pro.maxQueriesPerDay > free.maxQueriesPerDay);
});
