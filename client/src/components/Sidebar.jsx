import React, { useRef, useState } from 'react';
import {
  FileText,
  Upload,
  Trash2,
  Sparkles,
  LogOut,
  Crown,
  Loader2,
  Layers,
  X,
} from 'lucide-react';

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const kb = bytes / 1024;
  return kb < 1024 ? `${kb.toFixed(0)} KB` : `${(kb / 1024).toFixed(1)} MB`;
}

export default function Sidebar({
  user,
  limits,
  documents,
  selectedDocId,
  uploading,
  onSelectDoc,
  onUploadFile,
  onLoadSample,
  onDeleteDoc,
  onOpenPlanModal,
  onOpenArchModal,
  onLogout,
  mobileOpen,
  onCloseMobile,
}) {
  const fileInputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const docUsed = documents.length;
  const docMax = limits?.maxDocs || 3;
  const queryUsed = user?.queriesToday || 0;
  const queryMax = limits?.maxQueriesPerDay || 25;

  function handleFiles(files) {
    const file = files?.[0];
    if (file) {
      onUploadFile(file);
    }
  }

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-30 lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-72 bg-slate-900/95 border-r border-slate-800 flex flex-col transition-transform duration-200 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center">
              <FileText className="w-4 h-4 text-white" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-white leading-none">DocuMind AI</h1>
              <span className="text-[11px] text-slate-400">RAG PDF Workspace</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Upload Dropzone */}
        <div className="p-3 border-b border-slate-800/80 space-y-2">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleFiles(e.dataTransfer.files);
            }}
            onClick={() => !uploading && fileInputRef.current?.click()}
            className={`cursor-pointer rounded-xl border border-dashed p-3.5 text-center transition ${
              dragging
                ? 'border-indigo-400 bg-indigo-500/10'
                : 'border-slate-700 hover:border-indigo-500/60 hover:bg-slate-800/40'
            } ${uploading ? 'opacity-60 pointer-events-none' : ''}`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = '';
              }}
            />
            {uploading ? (
              <div className="flex flex-col items-center gap-1.5 py-1">
                <Loader2 className="w-5 h-5 text-indigo-400 animate-spin" />
                <span className="text-xs font-medium text-indigo-300">
                  Chunking & embedding PDF...
                </span>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1">
                <Upload className="w-5 h-5 text-indigo-400" />
                <span className="text-xs font-medium text-slate-200">
                  Drop PDF or click to upload
                </span>
                <span className="text-[11px] text-slate-500">Up to 10 MB · Vector indexed</span>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={uploading}
            onClick={onLoadSample}
            className="w-full py-2 px-3 rounded-lg bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 transition disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
            Load Sample Whitepaper PDF
          </button>
        </div>

        {/* Document List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
          <div className="flex items-center justify-between px-1 mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Your Documents ({docUsed}/{docMax})
            </span>
          </div>

          {documents.length === 0 ? (
            <div className="text-center py-8 px-3">
              <p className="text-xs text-slate-500 leading-relaxed">
                No PDFs indexed yet. Upload a PDF or load the sample whitepaper to start chatting.
              </p>
            </div>
          ) : (
            documents.map((doc) => {
              const active = doc.id === selectedDocId;
              return (
                <div
                  key={doc.id}
                  onClick={() => {
                    onSelectDoc(doc.id);
                    onCloseMobile();
                  }}
                  className={`group cursor-pointer rounded-xl p-2.5 border transition flex items-start justify-between gap-2 ${
                    active
                      ? 'bg-indigo-600/15 border-indigo-500/40 text-white'
                      : 'bg-transparent border-transparent hover:bg-slate-800/60 text-slate-300'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <FileText
                      className={`w-4 h-4 mt-0.5 shrink-0 ${
                        active ? 'text-indigo-400' : 'text-slate-500'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{doc.fileName}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {doc.numPages}p · {doc.chunkCount} chunks · {formatBytes(doc.fileSize)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    title="Delete PDF and vectors"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteDoc(doc.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* SaaS Usage & Account Footer */}
        <div className="p-3 border-t border-slate-800 space-y-3 bg-slate-950/40">
          <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                  user?.plan === 'pro'
                    ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                    : 'bg-slate-800 text-slate-300 border border-slate-700'
                }`}
              >
                <Crown className="w-3 h-3" />
                {user?.plan || 'free'} plan
              </span>
              <button
                type="button"
                onClick={onOpenPlanModal}
                className="text-[11px] font-medium text-indigo-400 hover:text-indigo-300"
              >
                {user?.plan === 'pro' ? 'Manage' : 'Upgrade'}
              </button>
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <span>PDF Storage</span>
                <span>
                  {docUsed} / {docMax}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-indigo-500 rounded-full transition-all"
                  style={{ width: `${Math.min(100, (docUsed / docMax) * 100)}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <span>Daily AI Queries</span>
                <span>
                  {queryUsed} / {queryMax}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-cyan-500 rounded-full transition-all"
                  style={{ width: `${Math.min(100, (queryUsed / queryMax) * 100)}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 px-1">
            <button
              type="button"
              onClick={onOpenArchModal}
              className="text-xs text-slate-400 hover:text-indigo-300 flex items-center gap-1.5 transition"
            >
              <Layers className="w-3.5 h-3.5" />
              RAG Pipeline
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="text-xs text-slate-400 hover:text-rose-300 flex items-center gap-1 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
