import React from 'react';
import { X, FileUp, Scissors, Cpu, Database, MessageSquare } from 'lucide-react';

const STEPS = [
  {
    icon: FileUp,
    title: '1. PDF Extraction & GridFS Storage',
    desc: 'Express + Multer parses uploaded PDFs page-by-page while storing raw PDF bytes in MongoDB GridFS.',
  },
  {
    icon: Scissors,
    title: '2. LangChain Chunking',
    desc: 'RecursiveCharacterTextSplitter segments each page into 1,000-char overlapping chunks with pageNumber & tenant metadata.',
  },
  {
    icon: Cpu,
    title: '3. Gemini Vector Embeddings',
    desc: 'GoogleGenerativeAIEmbeddings (gemini-embedding-001) converts chunks and user queries into dense semantic vectors.',
  },
  {
    icon: Database,
    title: '4. MongoDB Atlas Vector Search',
    desc: 'Performs cosine similarity search with strict preFilter on userId and documentId for multi-tenant isolation.',
  },
  {
    icon: MessageSquare,
    title: '5. Grounded Gemini Synthesis',
    desc: 'ChatGoogleGenerativeAI (gemini-3.5-flash-lite) synthesizes answers strictly from top-K chunks with clickable [Page X] citations.',
  },
];

export default function ArchitectureModal({ onClose }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-lg font-bold text-white">End-to-End RAG Architecture</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              React · Node.js · Express · MongoDB Atlas Vector Search · LangChain · Gemini API
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          {STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.title}
                className="flex items-start gap-3 p-3 rounded-xl bg-slate-950/70 border border-slate-800"
              >
                <div className="w-8 h-8 rounded-lg bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-indigo-400" />
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-white">{step.title}</h3>
                  <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{step.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
