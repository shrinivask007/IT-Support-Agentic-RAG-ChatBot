import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { API_BASE_URL, CHAT_ENDPOINT, DEFAULT_QUERY } from './config';
import { SAMPLE_RESPONSE, STATIC_FILES, STATIC_WORKFLOW } from './data';
import { callChatAPI, callUploadAPI } from './api';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import ChatArea from './components/ChatArea';
import RightPanel from './components/RightPanel';
import PayloadModal from './components/PayloadModal';

export default function App() {
  // Set false to start in Live FastAPI mode
  const [demoMode, setDemoMode] = useState(false);
  const [sessionNum, setSessionNum] = useState(1);
  const threadId = 'session-' + sessionNum;

  // Left sidebar state
  const [files, setFiles] = useState(STATIC_FILES);
  const [pineconeTopK, setPineconeTopK] = useState(4);
  const [webSearchMode, setWebSearchMode] = useState('auto'); // 'off' | 'auto' | 'on'
  const [similarityThreshold, setSimilarityThreshold] = useState(60);
  const [tavilyMaxResults, setTavilyMaxResults] = useState(3);

  // Chat state
  const [messages, setMessages] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);

  // Right panel state
  const [rightTab, setRightTab] = useState('workflow');
  const [citeFilter, setCiteFilter] = useState('all');
  const [workflowSteps, setWorkflowSteps] = useState(STATIC_WORKFLOW);
  const [workflowDone, setWorkflowDone] = useState(false);
  const [citations, setCitations] = useState([]);

  // Layout & modal state
  const [showLeft, setShowLeft] = useState(() => window.innerWidth >= 1024);
  const [showRight, setShowRight] = useState(() => window.innerWidth >= 1024);
  const [showPayload, setShowPayload] = useState(false);
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2200);
  };

  const copyText = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(label);
    } catch {
      showToast('Copy failed');
    }
  };

  const chatPayload = {
    query: query.trim() || DEFAULT_QUERY,
    thread_id: threadId,
    web_search_mode: webSearchMode,
    similarity_threshold: Number(similarityThreshold) || 60,
    tavily_max_results: Number(tavilyMaxResults) || 3,
    pinecone_top_k: Number(pineconeTopK) || 4,
  };

  const handlePickFiles = (fileList) => {
    const allowed = ['pdf', 'txt', 'docx'];
    const picked = Array.from(fileList || [])
      .filter((f) => allowed.includes(f.name.split('.').pop().toLowerCase()))
      .map((file) => ({
        id: Date.now() + Math.random(),
        name: file.name,
        type: file.name.split('.').pop().toUpperCase(),
        size: Math.max(1, Math.round(file.size / 1024)) + ' KB',
        chunks: null,
        status: 'staged',
        rawFile: file,
      }));
    if (picked.length > 0) {
      setFiles((prev) => [...picked, ...prev]);
      showToast(picked.length + ' file(s) staged');
    } else {
      showToast('Only PDF, DOCX, and TXT files are supported');
    }
  };

  const handleUpload = async () => {
    const staged = files.filter((f) => f.status === 'staged');
    if (staged.length === 0) return;

    if (demoMode) {
      setFiles((prev) =>
        prev.map((f) => (f.status === 'staged' ? { ...f, status: 'indexed', chunks: 33 } : f))
      );
      showToast('Demo: Indexed ' + staged.length + ' file(s)');
      return;
    }

    for (const fileItem of staged) {
      try {
        const data = await callUploadAPI(fileItem.rawFile);
        setFiles((prev) =>
          prev.map((f) =>
            f.id === fileItem.id
              ? { ...f, status: 'indexed', name: data.filename || f.name, chunks: data.chunks_ingested ?? 0 }
              : f
          )
        );
        showToast('Indexed ' + (data.filename || fileItem.name) + ' (' + data.chunks_ingested + ' chunks)');
      } catch (err) {
        showToast('Upload failed: ' + err.message);
      }
    }
  };

  const handleNewChat = () => {
    if (loading) return;
    setSessionNum((n) => n + 1);
    setMessages([]);
    setQuery('');
    setWorkflowSteps(STATIC_WORKFLOW);
    setWorkflowDone(false);
    setCitations([]);
    setCiteFilter('all');
    setRightTab('workflow');
    showToast('Started new chat: session-' + (sessionNum + 1));
  };

  const handleSend = async (overrideText) => {
    const text = (typeof overrideText === 'string' ? overrideText : query).trim();
    if (!text || loading) return;

    setLoading(true);
    setQuery('');
    setMessages((prev) => [...prev, { id: Date.now(), role: 'user', text }]);
    setRightTab('workflow');

    if (demoMode) {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'assistant',
          answer: SAMPLE_RESPONSE.answer,
          citations: SAMPLE_RESPONSE.citations,
          trace: SAMPLE_RESPONSE.workflow_trace,
          latency: '1.18s',
        },
      ]);
      setWorkflowSteps(SAMPLE_RESPONSE.workflow_trace);
      setWorkflowDone(true);
      setCitations(SAMPLE_RESPONSE.citations);
      setLoading(false);
      return;
    }

    try {
      const start = performance.now();
      const data = await callChatAPI({ ...chatPayload, query: text });
      const latency = ((performance.now() - start) / 1000).toFixed(2) + 's';
      const trace = data.workflow_trace || STATIC_WORKFLOW;
      const cites = data.citations || [];

      setMessages((prev) => [
        ...prev,
        { id: Date.now() + 1, role: 'assistant', answer: data.answer || '', citations: cites, trace, latency },
      ]);
      setWorkflowSteps(trace);
      setWorkflowDone(true);
      setCitations(cites);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'assistant',
          error: 'Request failed (' + err.message + '). Start FastAPI at ' + API_BASE_URL + CHAT_ENDPOINT + ' or toggle Demo Mode.',
        },
      ]);
      showToast('API Error: ' + err.message);
    }

    setLoading(false);
  };

  const mobileDrawerOpen = (showLeft || showRight) && window.innerWidth <= 1024;

  return (
    <div className="app-shell">
      <Header
        demoMode={demoMode}
        onToggleMode={() => {
          setDemoMode((v) => !v);
          showToast('Switched to ' + (demoMode ? 'Live FastAPI' : 'Demo Mode'));
        }}
        threadId={threadId}
        onCopyThread={() => copyText(threadId, 'Copied ' + threadId)}
        onNewChat={handleNewChat}
        onToggleLeft={() => setShowLeft((v) => !v)}
        onToggleRight={() => setShowRight((v) => !v)}
      />

      <div className="workspace">
        {mobileDrawerOpen && (
          <div
            className="drawer-backdrop"
            onClick={() => {
              setShowLeft(false);
              setShowRight(false);
            }}
          />
        )}

        {showLeft && (
          <Sidebar
            files={files}
            onPickFiles={handlePickFiles}
            onDeleteFile={(id) => setFiles((prev) => prev.filter((f) => f.id !== id))}
            onUpload={handleUpload}
            pineconeTopK={pineconeTopK}
            setPineconeTopK={setPineconeTopK}
            webSearchMode={webSearchMode}
            setWebSearchMode={setWebSearchMode}
            similarityThreshold={similarityThreshold}
            setSimilarityThreshold={setSimilarityThreshold}
            tavilyMaxResults={tavilyMaxResults}
            setTavilyMaxResults={setTavilyMaxResults}
            onOpenPayload={() => setShowPayload(true)}
          />
        )}

        <ChatArea
          messages={messages}
          query={query}
          setQuery={setQuery}
          loading={loading}
          pineconeTopK={pineconeTopK}
          webSearchMode={webSearchMode}
          similarityThreshold={similarityThreshold}
          tavilyMaxResults={tavilyMaxResults}
          onSend={handleSend}
          onInspectTrace={(msg) => {
            setWorkflowSteps(msg.trace);
            setCitations(msg.citations);
            setWorkflowDone(true);
            setRightTab('workflow');
            setShowRight(true);
          }}
        />

        {showRight && (
          <RightPanel
            rightTab={rightTab}
            setRightTab={setRightTab}
            citeFilter={citeFilter}
            setCiteFilter={setCiteFilter}
            workflowSteps={workflowSteps}
            workflowDone={workflowDone}
            citations={citations}
          />
        )}
      </div>

      {showPayload && (
        <PayloadModal
          payload={chatPayload}
          onCopy={(text) => copyText(text, 'Payload copied')}
          onClose={() => setShowPayload(false)}
        />
      )}

      {toast && (
        <div className="toast">
          <CheckCircle2 size={14} color="#34d399" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
