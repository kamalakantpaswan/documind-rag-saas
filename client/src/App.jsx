import React, { useEffect, useState } from 'react';
import { Menu, FileText, MessageSquare, PanelLeft, Loader2, AlertCircle } from 'lucide-react';
import { api, getStoredToken, setStoredToken } from './api/client';
import AuthScreen from './components/AuthScreen';
import Sidebar from './components/Sidebar';
import PdfViewer from './components/PdfViewer';
import ChatPanel from './components/ChatPanel';
import PlanModal from './components/PlanModal';
import ArchitectureModal from './components/ArchitectureModal';

export default function App() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState(null);
  const [limits, setLimits] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [selectedDocId, setSelectedDocId] = useState('');
  const [messages, setMessages] = useState([]);
  const [activePage, setActivePage] = useState(1);

  const [uploading, setUploading] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [asking, setAsking] = useState(false);
  const [toastError, setToastError] = useState('');

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState('chat');
  const [showPdfPane, setShowPdfPane] = useState(true);
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [archModalOpen, setArchModalOpen] = useState(false);

  const selectedDoc = documents.find((d) => d.id === selectedDocId) || null;

  useEffect(() => {
    async function restoreSession() {
      const token = getStoredToken();
      if (!token) {
        setBooting(false);
        return;
      }
      try {
        const [meRes, docsRes] = await Promise.all([api.me(), api.listDocuments()]);
        setUser(meRes.user);
        setLimits(meRes.limits);
        setDocuments(docsRes.documents);
        if (docsRes.documents.length > 0) {
          setSelectedDocId(docsRes.documents[0].id);
        }
      } catch {
        setStoredToken('');
      } finally {
        setBooting(false);
      }
    }
    restoreSession();
  }, []);

  useEffect(() => {
    async function loadHistory() {
      if (!selectedDocId) {
        setMessages([]);
        return;
      }
      setLoadingHistory(true);
      setActivePage(1);
      try {
        const res = await api.getChatHistory(selectedDocId);
        setMessages(res.messages || []);
      } catch (err) {
        setToastError(err.message);
      } finally {
        setLoadingHistory(false);
      }
    }
    loadHistory();
  }, [selectedDocId]);

  async function handleAuthenticated({ token, user: authUser, limits: authLimits }) {
    setStoredToken(token);
    setUser(authUser);
    setLimits(authLimits);
    try {
      const docsRes = await api.listDocuments();
      setDocuments(docsRes.documents);
      if (docsRes.documents.length > 0) {
        setSelectedDocId(docsRes.documents[0].id);
      }
    } catch (err) {
      setToastError(err.message);
    }
  }

  function handleLogout() {
    setStoredToken('');
    setUser(null);
    setLimits(null);
    setDocuments([]);
    setSelectedDocId('');
    setMessages([]);
  }

  async function handleUploadFile(file) {
    setToastError('');
    setUploading(true);
    try {
      const res = await api.uploadDocument(file);
      setDocuments((prev) => [res.document, ...prev]);
      setSelectedDocId(res.document.id);
      setMobileSidebarOpen(false);
    } catch (err) {
      setToastError(err.message);
    } finally {
      setUploading(false);
    }
  }

  async function handleLoadSample() {
    setToastError('');
    setUploading(true);
    try {
      const res = await api.loadSampleDocument();
      setDocuments((prev) => [res.document, ...prev]);
      setSelectedDocId(res.document.id);
      setMobileSidebarOpen(false);
    } catch (err) {
      setToastError(err.message);
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteDoc(docId) {
    setToastError('');
    try {
      await api.deleteDocument(docId);
      setDocuments((prev) => {
        const next = prev.filter((d) => d.id !== docId);
        if (selectedDocId === docId) {
          setSelectedDocId(next[0]?.id || '');
        }
        return next;
      });
    } catch (err) {
      setToastError(err.message);
    }
  }

  async function handleAsk(question) {
    if (!selectedDocId) return;
    setToastError('');
    const optimisticId = `temp-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: optimisticId, role: 'user', content: question, citations: [] },
    ]);
    setAsking(true);

    try {
      const res = await api.askQuestion(selectedDocId, question);
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticId),
        res.userMessage,
        res.assistantMessage,
      ]);
      if (res.usage) {
        setUser((prev) => (prev ? { ...prev, queriesToday: res.usage.queriesToday } : prev));
      }
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      setToastError(err.message);
    } finally {
      setAsking(false);
    }
  }

  async function handleClearHistory() {
    if (!selectedDocId) return;
    try {
      await api.clearChatHistory(selectedDocId);
      setMessages([]);
    } catch (err) {
      setToastError(err.message);
    }
  }

  async function handleSwitchPlan(plan) {
    try {
      const res = await api.switchPlan(plan);
      setUser(res.user);
      setLimits(res.limits);
    } catch (err) {
      setToastError(err.message);
    }
  }

  function handleJumpToPage(page) {
    setActivePage(page);
    setShowPdfPane(true);
    setMobileTab('pdf');
  }

  if (booting) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <Loader2 className="w-7 h-7 text-indigo-400 animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="h-screen bg-slate-950 text-slate-100 flex overflow-hidden">
      <Sidebar
        user={user}
        limits={limits}
        documents={documents}
        selectedDocId={selectedDocId}
        uploading={uploading}
        onSelectDoc={setSelectedDocId}
        onUploadFile={handleUploadFile}
        onLoadSample={handleLoadSample}
        onDeleteDoc={handleDeleteDoc}
        onOpenPlanModal={() => setPlanModalOpen(true)}
        onOpenArchModal={() => setArchModalOpen(true)}
        onLogout={handleLogout}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <main className="flex-1 flex flex-col min-w-0">
        {/* Top Toolbar */}
        <header className="h-12 px-4 border-b border-slate-800 bg-slate-900/60 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-xs text-slate-400 truncate">
              Signed in as <strong className="text-slate-200">{user.name}</strong>
              {user.isDemo ? ' (Demo Workspace)' : ''}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Mobile View Toggle */}
            <div className="flex lg:hidden p-0.5 rounded-lg bg-slate-950 border border-slate-800">
              <button
                type="button"
                onClick={() => setMobileTab('chat')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1 ${
                  mobileTab === 'chat' ? 'bg-indigo-600 text-white' : 'text-slate-400'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" /> Chat
              </button>
              <button
                type="button"
                onClick={() => setMobileTab('pdf')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1 ${
                  mobileTab === 'pdf' ? 'bg-indigo-600 text-white' : 'text-slate-400'
                }`}
              >
                <FileText className="w-3.5 h-3.5" /> PDF
              </button>
            </div>

            {/* Desktop Split-Pane Toggle */}
            <button
              type="button"
              onClick={() => setShowPdfPane((v) => !v)}
              className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800/70 hover:bg-slate-800 border border-slate-700 text-xs text-slate-300 transition"
            >
              <PanelLeft className="w-3.5 h-3.5" />
              {showPdfPane ? 'Hide PDF' : 'Show PDF'}
            </button>
          </div>
        </header>

        {/* Error Banner */}
        {toastError && (
          <div className="px-4 py-2.5 bg-rose-500/10 border-b border-rose-500/30 flex items-center justify-between gap-3 text-xs text-rose-300">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{toastError}</span>
            </div>
            <button
              type="button"
              onClick={() => setToastError('')}
              className="text-rose-200 hover:text-white underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Workspace Split Pane */}
        <div className="flex-1 flex min-h-0">
          {showPdfPane && (
            <div
              className={`${
                mobileTab === 'pdf' ? 'flex' : 'hidden'
              } lg:flex w-full lg:w-[46%] border-r border-slate-800 flex-col min-w-0`}
            >
              <PdfViewer document={selectedDoc} activePage={activePage} />
            </div>
          )}

          <div
            className={`${
              mobileTab === 'chat' ? 'flex' : 'hidden'
            } lg:flex flex-1 flex-col min-w-0`}
          >
            <ChatPanel
              document={selectedDoc}
              messages={messages}
              loadingHistory={loadingHistory}
              asking={asking}
              onAsk={handleAsk}
              onClearHistory={handleClearHistory}
              onJumpToPage={handleJumpToPage}
            />
          </div>
        </div>
      </main>

      {planModalOpen && (
        <PlanModal
          currentPlan={user.plan}
          onSwitchPlan={handleSwitchPlan}
          onClose={() => setPlanModalOpen(false)}
        />
      )}

      {archModalOpen && <ArchitectureModal onClose={() => setArchModalOpen(false)} />}
    </div>
  );
}
