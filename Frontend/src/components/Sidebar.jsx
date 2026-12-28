import React, { useRef } from 'react';
import { Braces, Database, FileUp, Trash2, UploadCloud } from 'lucide-react';
import { INDEX_NAME, UPLOAD_ENDPOINT } from '../config';

export default function Sidebar({
  files,
  onPickFiles,
  onDeleteFile,
  onUpload,
  pineconeTopK,
  setPineconeTopK,
  webSearchMode,
  setWebSearchMode,
  similarityThreshold,
  setSimilarityThreshold,
  tavilyMaxResults,
  setTavilyMaxResults,
  onOpenPayload,
}) {
  const fileInputRef = useRef(null);
  const stagedCount = files.filter((f) => f.status === 'staged').length;

  return (
    <aside className="sidebar">
      <div className="sidebar-scroll">
        {/* Knowledge Base Upload */}
        <section className="sidebar-section">
          <div className="section-header">
            <div className="section-title-group">
              <FileUp size={14} />
              <h2 className="section-title">Knowledge Base</h2>
            </div>
            <span className="endpoint-tag">{UPLOAD_ENDPOINT}</span>
          </div>

          <div
            className="dropzone"
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              onPickFiles(e.dataTransfer.files);
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.txt,.docx"
              className="hidden-input"
              onChange={(e) => {
                onPickFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <div className="dropzone-icon">
              <UploadCloud size={16} />
            </div>
            <p className="dropzone-title">
              Drop files or <span className="dropzone-link">browse</span>
            </p>
            <p className="dropzone-sub">PDF, DOCX, TXT supported</p>
          </div>

          <div className="file-list">
            {files.length === 0 ? (
              <p className="file-empty">No documents added yet.</p>
            ) : (
              files.map((file) => {
                const badgeCls =
                  file.type === 'PDF'
                    ? 'file-type-badge pdf'
                    : file.type === 'DOCX'
                    ? 'file-type-badge docx'
                    : 'file-type-badge txt';
                return (
                  <div key={file.id} className="file-card">
                    <div className="file-card-main">
                      <div className="file-card-top">
                        <span className={badgeCls}>{file.type}</span>
                        <span className="file-name" title={file.name}>{file.name}</span>
                      </div>
                      <div className="file-meta">
                        <span>{file.size}</span>
                        <span>·</span>
                        <span>{file.chunks !== null ? file.chunks + ' chunks' : 'pending'}</span>
                        <span>·</span>
                        <span className={file.status === 'indexed' ? 'status-indexed' : 'status-staged'}>
                          {file.status === 'indexed' ? 'Indexed' : 'Staged'}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="delete-file-btn"
                      onClick={() => onDeleteFile(file.id)}
                      title="Remove file"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <button
            type="button"
            disabled={stagedCount === 0}
            onClick={onUpload}
            className={stagedCount > 0 ? 'btn-upload ready' : 'btn-upload disabled'}
          >
            <Database size={14} />
            <span>{stagedCount > 0 ? 'Upload & Index (' + stagedCount + ')' : 'Upload & Index'}</span>
          </button>
        </section>

        {/* Pinecone Retrieval */}
        <section className="sidebar-section">
          <div className="section-header">
            <div className="section-title-group">
              <span className="dot teal" />
              <h2 className="section-title">Pinecone Retrieval</h2>
            </div>
            <span className="kb-badge">Vector KB</span>
          </div>

          <div>
            <div className="control-row">
              <label className="control-label">
                Top-K <span className="control-sub">(pinecone_top_k)</span>
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={pineconeTopK}
                onChange={(e) => setPineconeTopK(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
                className="num-input"
              />
            </div>
          </div>

          <p className="helper-mono">Index: {INDEX_NAME} · configured on server</p>
        </section>

        {/* Tavily Web Search */}
        <section className="sidebar-section">
          <div className="section-header">
            <div className="section-title-group">
              <span className="dot sky" />
              <h2 className="section-title">Web Search (Tavily)</h2>
            </div>
            <span className="kb-badge">web_search_mode</span>
          </div>

          <div className="mode-segment" role="group" aria-label="Web search mode">
            {[
              { id: 'off', label: 'Off' },
              { id: 'auto', label: 'Auto' },
              { id: 'on', label: 'On' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                className={webSearchMode === m.id ? 'mode-btn active' : 'mode-btn'}
                onClick={() => setWebSearchMode(m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>

          {webSearchMode === 'auto' && (
            <div className="auto-threshold-block">
              <div className="control-row">
                <label className="control-label">
                  Similarity Threshold cutoff <span className="control-sub">(%)</span>
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={similarityThreshold}
                  onChange={(e) =>
                    setSimilarityThreshold(
                      Math.max(0, Math.min(100, Number(e.target.value) || 0))
                    )
                  }
                  className="num-input"
                />
              </div>
              <p className="helper-mono">
                Tavily runs when top KB match is below {similarityThreshold}%
              </p>
            </div>
          )}

          <div className={webSearchMode === 'off' ? 'disabled-block' : ''}>
            <div className="control-row">
              <label className="control-label">
                Max Results <span className="control-sub">(tavily_max_results)</span>
              </label>
              <input
                type="number"
                min={1}
                max={10}
                disabled={webSearchMode === 'off'}
                value={tavilyMaxResults}
                onChange={(e) => setTavilyMaxResults(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
                className="num-input"
              />
            </div>
            <p className="helper-mono">
              {webSearchMode === 'auto'
                ? `Auto: Tavily fires below ${similarityThreshold}% similarity`
                : webSearchMode === 'on'
                ? 'Manual override: Tavily always runs'
                : 'Tavily skipped for all queries'}
            </p>
          </div>
        </section>
      </div>

      <div className="sidebar-footer">
        <button type="button" className="btn-payload" onClick={onOpenPayload}>
          <Braces size={14} />
          <span>Preview /api/chat Payload</span>
        </button>
      </div>
    </aside>
  );
}
