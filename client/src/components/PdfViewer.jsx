import React, { useEffect, useState } from 'react';
import { FileText, Loader2, ExternalLink } from 'lucide-react';
import { api } from '../api/client';

export default function PdfViewer({ document, activePage }) {
  const [blobUrl, setBlobUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let revoked = false;
    let currentUrl = '';

    async function loadPdf() {
      if (!document?.id) {
        setBlobUrl('');
        return;
      }
      setLoading(true);
      setError('');
      try {
        const url = await api.fetchPdfBlobUrl(document.id);
        if (revoked) {
          URL.revokeObjectURL(url);
          return;
        }
        currentUrl = url;
        setBlobUrl(url);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }

    loadPdf();

    return () => {
      revoked = true;
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, [document?.id]);

  if (!document) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-8 text-center text-slate-500">
        <FileText className="w-10 h-10 mb-3 text-slate-700" />
        <p className="text-sm font-medium text-slate-300">No document selected</p>
        <p className="text-xs mt-1 max-w-xs">
          Select or upload a PDF from the sidebar to preview pages alongside AI answers.
        </p>
      </div>
    );
  }

  const viewerSrc = blobUrl ? `${blobUrl}#page=${activePage || 1}&view=FitH` : '';

  return (
    <div className="h-full flex flex-col bg-slate-950">
      <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between bg-slate-900/60">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-4 h-4 text-indigo-400 shrink-0" />
          <span className="text-xs font-medium text-slate-200 truncate">{document.fileName}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="px-2 py-0.5 rounded bg-slate-800 text-[11px] text-slate-300">
            Page {activePage || 1} / {document.numPages}
          </span>
          {blobUrl && (
            <a
              href={viewerSrc}
              target="_blank"
              rel="noreferrer"
              title="Open PDF in new tab"
              className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>

      <div className="flex-1 relative bg-slate-900/40">
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center">
            <Loader2 className="w-6 h-6 text-indigo-400 animate-spin" />
          </div>
        )}
        {error && (
          <div className="p-6 text-center text-xs text-rose-400">{error}</div>
        )}
        {!loading && !error && viewerSrc && (
          <iframe
            key={`${document.id}-page-${activePage || 1}`}
            src={viewerSrc}
            title={document.fileName}
            className="w-full h-full border-0"
          />
        )}
      </div>
    </div>
  );
}
