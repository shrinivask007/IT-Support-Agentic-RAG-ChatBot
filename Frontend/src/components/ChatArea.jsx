import React, { useEffect, useRef } from 'react';
import {
  ArrowUp,
  Bot,
  GitBranch,
  Globe,
  Laptop,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

// Renders bold (**text**), inline code (`code`), and static [KB-%] / [WB-%] spans
function renderInline(text, citations) {
  const parts = String(text).split(/(\*\*[^*]+\*\*|`[^`]+`|\[\d+\])/g);

  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i}>{renderInline(part.slice(2, -2), citations)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return <code key={i}>{part.slice(1, -1)}</code>;
    }
    const match = part.match(/^\[(\d+)\]$/);
    if (match) {
      const cite = citations.find((c) => String(c.id) === match[1]);
      if (cite) {
        const isKb = cite.type === 'pinecone';
        return (
          <span
            key={i}
            title={cite.title + ' (' + cite.score_pct + '%)'}
            className={isKb ? 'cite-pill kb' : 'cite-pill wb'}
          >
            [{isKb ? 'KB' : 'WB'}-{cite.score_pct}%]
          </span>
        );
      }
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

// Formats plain response lines into headings, bullet lists, and paragraphs
function AnswerText({ answer, citations }) {
  const lines = String(answer || '').split('\n');
  const elements = [];
  let bullets = [];

  const flushBullets = (key) => {
    if (bullets.length === 0) return;
    elements.push(
      <ul key={'ul-' + key} className="answer-list">
        {bullets.map((item, idx) => (
          <li key={idx}>{renderInline(item, citations)}</li>
        ))}
      </ul>
    );
    bullets = [];
  };

  lines.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line) {
      flushBullets(idx);
      return;
    }
    if (line.startsWith('* ') || line.startsWith('- ')) {
      bullets.push(line.slice(2));
      return;
    }
    flushBullets(idx);
    if (line.startsWith('**') && line.replace(/:$/, '').endsWith('**')) {
      elements.push(
        <h3 key={idx} className="answer-heading">
          {line.replace(/\*\*/g, '').replace(/:$/, '')}
        </h3>
      );
      return;
    }
    elements.push(
      <p key={idx} className="answer-p">
        {renderInline(line, citations)}
      </p>
    );
  });
  flushBullets('end');

  return <div className="answer-prose">{elements}</div>;
}

export default function ChatArea({
  messages,
  query,
  setQuery,
  loading,
  pineconeTopK,
  webSearchMode,
  similarityThreshold,
  tavilyMaxResults,
  onSend,
  onInspectTrace,
}) {
  const scrollRef = useRef(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, loading]);

  return (
    <main className="chat-main">
      <div className="chat-scroll" ref={scrollRef}>
        <div className="chat-container">
          {messages.length === 0 ? (
            <div className="empty-state">
              <div className="empty-bot-icon">
                <Bot size={24} />
              </div>
              <h2 className="empty-title">IT Support Knowledge Assistant</h2>
              <p className="empty-subtitle">
                Query internal Pinecone runbooks and live Tavily web sources with full workflow tracing and inline citations.
              </p>

              <div className="starter-grid">
                <button
                  type="button"
                  className="starter-pill"
                  onClick={() => onSend('What are leave policies and what are the latest LangGraph updates?')}
                >
                  <Sparkles size={14} color="#2563eb" />
                  <span>Leave policies &amp; latest LangGraph updates?</span>
                </button>
                <button
                  type="button"
                  className="starter-pill"
                  onClick={() => onSend('What is our remote working policy and eligibility?')}
                >
                  <Laptop size={14} color="#0d9488" />
                  <span>Remote working policy &amp; eligibility?</span>
                </button>
                <button
                  type="button"
                  className="starter-pill"
                  onClick={() => onSend('What are the latest LangChain release updates?')}
                >
                  <Globe size={14} color="#0284c7" />
                  <span>Latest LangChain release updates?</span>
                </button>
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="msg-user-row">
                    <div className="msg-user-bubble">{msg.text}</div>
                  </div>
                );
              }
              if (msg.error) {
                return (
                  <div key={msg.id} className="msg-error-card">
                    {msg.error}
                  </div>
                );
              }

              const kbCount = msg.citations.filter((c) => c.type === 'pinecone').length;
              const wbCount = msg.citations.filter((c) => c.type === 'tavily').length;
              const piiStep = (msg.trace || []).find((s) =>
                String(s.text || '').toLowerCase().includes('pii_detected:')
              );
              const piiDetected = piiStep
                ? String(piiStep.text).toLowerCase().includes('pii_detected: true')
                : false;

              return (
                <div key={msg.id} className="msg-bot-row">
                  <div className="msg-bot-avatar">
                    <Bot size={16} />
                  </div>
                  <div className="msg-bot-body">
                    <div className="msg-bot-card">
                      <AnswerText answer={msg.answer} citations={msg.citations} />
                    </div>
                    <div className="msg-footer">
                      <div className="msg-footer-meta">
                        <span className="mono-strong">{msg.latency}</span>
                        <span>·</span>
                        <span>{kbCount}-[KB] · {wbCount}-[WB]</span>
                        <span className={piiDetected ? 'pii-badge warn' : 'pii-badge safe'}>
                          {piiDetected ? <ShieldAlert size={11} /> : <ShieldCheck size={11} />}
                          pii_detected: {piiDetected ? 'true' : 'false'}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="inspect-btn"
                        onClick={() => onInspectTrace(msg)}
                      >
                        <GitBranch size={12} />
                        <span>Inspect Trace</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}

          {loading && (
            <div className="msg-bot-row typing-row">
              <div className="msg-bot-avatar">
                <Bot size={16} />
              </div>
              <div className="msg-bot-body">
                <div className="msg-bot-card typing-card" aria-live="polite" aria-label="Assistant is typing">
                  <div className="typing-dots">
                    <span className="typing-dot" />
                    <span className="typing-dot" />
                    <span className="typing-dot" />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Input Composer */}
      <div className="composer-wrap">
        <div className="composer-inner">
          <div className="composer-box">
            <textarea
              rows={2}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  onSend();
                }
              }}
              placeholder="Ask an IT support question (e.g., leave policies, VPN errors, LangGraph updates)..."
              className="composer-textarea"
            />
            <div className="composer-bar">
              <div className="composer-pills">
                <span className="composer-pill kb">
                  <span className="pill-dot" />
                  KB top_k={pineconeTopK}
                </span>
                <span className={webSearchMode === 'off' ? 'composer-pill off' : 'composer-pill wb'}>
                  <span className="pill-dot" />
                  {webSearchMode === 'off'
                    ? 'Web: OFF'
                    : webSearchMode === 'auto'
                    ? `Web: AUTO (<${similarityThreshold}%)`
                    : `Web: ON (${tavilyMaxResults})`}
                </span>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => onSend()}
                className="btn-send"
              >
                <span>{loading ? 'Running...' : 'Send'}</span>
                {loading ? <Loader2 size={14} className="spin" /> : <ArrowUp size={14} />}
              </button>
            </div>
          </div>
          <p className="composer-hint">
            Press <kbd className="kbd">Enter</kbd> to send · Responses verified with PII guardrail
          </p>
        </div>
      </div>
    </main>
  );
}
