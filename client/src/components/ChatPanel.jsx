import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Send,
  Sparkles,
  BookOpen,
  Trash2,
  Loader2,
  Bot,
  User,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

const STARTER_PROMPTS = [
  'Summarize the main concepts and architecture in this PDF.',
  'What key metrics, limits, or numbers are mentioned?',
  'List the top 3 takeaways with page citations.',
];

export default function ChatPanel({
  document,
  messages,
  loadingHistory,
  asking,
  onAsk,
  onClearHistory,
  onJumpToPage,
}) {
  const [input, setInput] = useState('');
  const [expandedMsgId, setExpandedMsgId] = useState(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, asking]);

  function handleSubmit(e) {
    e.preventDefault();
    const q = input.trim();
    if (!q || asking || !document) return;
    setInput('');
    onAsk(q);
  }

  if (!document) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-8 text-center">
        <div className="w-14 h-14 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center mb-4">
          <Sparkles className="w-7 h-7 text-indigo-400" />
        </div>
        <h2 className="text-lg font-semibold text-white">Ready to query your PDFs</h2>
        <p className="text-sm text-slate-400 mt-2 max-w-md leading-relaxed">
          Upload a PDF document or click{' '}
          <span className="text-cyan-300 font-medium">Load Sample Whitepaper PDF</span> in the
          sidebar to index embeddings into MongoDB Atlas and start chatting.
        </p>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-slate-950">
      {/* Chat Header */}
      <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between bg-slate-900/40">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
          <span className="text-xs font-medium text-slate-200 truncate">
            RAG Chat · {document.fileName}
          </span>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="text-[11px] text-slate-400 hover:text-rose-300 flex items-center gap-1 px-2 py-1 rounded-md hover:bg-slate-800 transition"
          >
            <Trash2 className="w-3 h-3" />
            Clear chat
          </button>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
        {loadingHistory ? (
          <div className="h-full flex items-center justify-center">
            <Loader2 className="w-5 h-5 text-indigo-400 animate-spin" />
          </div>
        ) : messages.length === 0 ? (
          <div className="max-w-lg mx-auto pt-8 text-center space-y-5">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs font-medium">
                <BookOpen className="w-3.5 h-3.5" />
                {document.chunkCount} vector chunks indexed ({document.numPages} pages)
              </span>
              <h3 className="text-base font-semibold text-white mt-3">
                Ask anything about {document.fileName}
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Answers are grounded in MongoDB Atlas Vector Search results with clickable page
                citations.
              </p>
            </div>

            <div className="space-y-2 text-left">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={asking}
                  onClick={() => onAsk(prompt)}
                  className="w-full p-3 rounded-xl bg-slate-900/80 hover:bg-slate-800/80 border border-slate-800 hover:border-indigo-500/40 text-xs text-slate-200 text-left transition"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            const showSources = expandedMsgId === msg.id;

            return (
              <div
                key={msg.id}
                className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {!isUser && (
                  <div className="w-7 h-7 rounded-lg bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="w-4 h-4 text-indigo-400" />
                  </div>
                )}

                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                    isUser
                      ? 'bg-indigo-600 text-white rounded-tr-sm'
                      : 'bg-slate-900 border border-slate-800 text-slate-200 rounded-tl-sm'
                  }`}
                >
                  {isUser ? (
                    <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                  ) : (
                    <>
                      <div className="markdown-body text-sm">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                      </div>

                      {msg.citations && msg.citations.length > 0 && (
                        <div className="mt-3 pt-2.5 border-t border-slate-800/80 space-y-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] text-slate-400 mr-1">Sources:</span>
                            {msg.citations.map((cite, idx) => (
                              <button
                                key={`${msg.id}-cite-${idx}`}
                                type="button"
                                onClick={() => onJumpToPage(cite.pageNumber)}
                                title="Jump PDF viewer to this page"
                                className="px-2 py-0.5 rounded-md bg-slate-800 hover:bg-indigo-600/30 border border-slate-700 hover:border-indigo-500/50 text-[11px] text-indigo-300 transition"
                              >
                                Page {cite.pageNumber} · {Math.round((cite.score || 0) * 100)}%
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => setExpandedMsgId(showSources ? null : msg.id)}
                              className="ml-auto text-[11px] text-slate-400 hover:text-slate-200 inline-flex items-center gap-0.5"
                            >
                              {showSources ? (
                                <>
                                  Hide excerpts <ChevronUp className="w-3 h-3" />
                                </>
                              ) : (
                                <>
                                  View excerpts <ChevronDown className="w-3 h-3" />
                                </>
                              )}
                            </button>
                          </div>

                          {showSources && (
                            <div className="space-y-1.5 pt-1">
                              {msg.citations.map((cite, idx) => (
                                <div
                                  key={`${msg.id}-snippet-${idx}`}
                                  onClick={() => onJumpToPage(cite.pageNumber)}
                                  className="cursor-pointer p-2.5 rounded-lg bg-slate-950/70 border border-slate-800 hover:border-indigo-500/40 text-xs text-slate-400"
                                >
                                  <div className="flex justify-between text-[11px] text-indigo-300 font-medium mb-1">
                                    <span>Page {cite.pageNumber}</span>
                                    <span>Similarity {cite.score}</span>
                                  </div>
                                  <p className="line-clamp-3 leading-relaxed">{cite.snippet}</p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>

                {isUser && (
                  <div className="w-7 h-7 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                    <User className="w-4 h-4 text-slate-300" />
                  </div>
                )}
              </div>
            );
          })
        )}

        {asking && (
          <div className="flex gap-3 items-start">
            <div className="w-7 h-7 rounded-lg bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4 text-indigo-400" />
            </div>
            <div className="px-4 py-3 rounded-2xl rounded-tl-sm bg-slate-900 border border-slate-800 text-xs text-slate-400 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-400" />
              Searching vector chunks & synthesizing grounded answer...
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input Bar */}
      <form
        onSubmit={handleSubmit}
        className="p-3 sm:p-4 border-t border-slate-800 bg-slate-900/40"
      >
        <div className="flex gap-2 items-center bg-slate-900 border border-slate-800 focus-within:border-indigo-500 rounded-xl px-3 py-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={asking}
            placeholder={`Ask a question about ${document.fileName}...`}
            className="flex-1 bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!input.trim() || asking}
            className="p-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-40 transition"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
