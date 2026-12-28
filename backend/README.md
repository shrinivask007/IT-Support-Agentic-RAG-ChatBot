# IT Support RAG Backend

FastAPI + LangGraph backend for the Enterprise IT Support Agentic RAG Chatbot. It exposes the agentic retrieval pipeline (`/api/chat`), document ingestion (`/api/upload`), and health endpoints to the React frontend.

---

## 📁 Files in this folder

| File | Purpose |
|---|---|
| `api.py` | FastAPI app: `/api/chat`, `/api/upload`, `/health`, `/v1/models`, CORS config. |
| `config.py` | Loads `backend/.env` (resolved relative to `config.py`), reads API keys, Pinecone settings, and the LLM fallback chain. |
| `graph.py` | LangGraph `RAGState`, nodes (`pii_guardrail`, `pinecone`, `web_search`, `generate`), routing, memory checkpointer, LiteLLM caching, and the compiled `rag_graph`. |
| `guardrails.py` | Regex PII detection/redaction (`EMAIL`, `PHONE`, `SSN`, `CREDIT_CARD`, `AADHAAR`, `PAN`). |
| `vector_db.py` | Pinecone index bootstrapping (384-dim, cosine, AWS `us-east-1`) and `search_pinecone()` with % match scores + trace entry. |
| `web_search.py` | Tavily search wrapper `search_tavily()` returning formatted results + trace entry. |
| `ingest.py` | Loads `.pdf` / `.txt` / `.docx`, chunks (800 chars, 150 overlap), embeds, upserts into Pinecone via `ingest_documents()`. |
| `main.py` | CLI helper `ask_rag()` for testing the graph without FastAPI. |
| `.env.example` | Template environment variables. |
| `data/` | Sample policy PDFs used for ingestion. |
| `graph.png` | Compiled workflow diagram (auto-generation is currently commented out in `graph.py`). |

---

## 🚀 Running the Backend

### 1. Install dependencies

From the project root:

```bash
uv sync
```

### 2. Configure environment

```bash
cp backend/.env.example backend/.env
```

Then fill in:

```env
# Pinecone (Vector DB)
PINECONE_API_KEY=your_pinecone_api_key
PINECONE_ENVIRONMENT=us-east-1
PINECONE_INDEX_NAME=rag-index

# Tavily (Web Search)
TAVILY_API_KEY=your_tavily_api_key

# Embeddings & retrieval
DOC_SOURCE_DIR=data
EMBED_MODEL=sentence-transformers/all-MiniLM-L6-v2
RAG_TOP_K=4
DEFAULT_SIMILARITY_THRESHOLD=60

# LLM providers (LiteLLM fallback chain: Gemini -> Groq -> OpenRouter)
GOOGLE_API_KEY=your_google_api_key
GROQ_API_KEY=your_groq_api_key
OPENROUTER_API_KEY=your_openrouter_api_key
```

> `backend/config.py` loads `.env` relative to itself, so it works no matter which directory you launch the server from.

### 3. Ingest sample documents (optional)

From the project root:

```bash
uv run python backend/ingest.py
```

Or from inside `backend/`:

```bash
uv run python ingest.py
```

You can also ingest a single file or another folder programmatically via `ingest_documents(path)`, or upload from the UI which calls `POST /api/upload`.

### 4. Start FastAPI

From the project root:

```bash
uv run uvicorn api:app --reload --app-dir backend
```

From inside `backend/`:

```bash
uv run uvicorn api:app --reload
```

- API base: http://127.0.0.1:8000
- Swagger UI: http://127.0.0.1:8000/docs
- ReDoc: http://127.0.0.1:8000/redoc

### 5. Test the graph without the API

```bash
cd backend
uv run python main.py      # runs ask_rag()
uv run python graph.py     # runs built-in web-search OFF/ON tests
uv run python vector_db.py # test Pinecone retrieval directly
uv run python web_search.py# test Tavily search directly
```

---

## 🧠 Workflow

```text
START → pii_guardrail → pinecone ─┬─(web_search_mode ON, or AUTO & top KB score < similarity_threshold)→ web_search → generate → END
                                  └─(OFF, or AUTO & top KB score >= similarity_threshold)──────────────────────→ generate → END
```

| Node | What it does |
|---|---|
| `pii_guardrail` | Masks PII in the query via `mask_pii()` and records `pii_detected: true/false` in `workflow_trace`. |
| `pinecone` | Embeds the sanitized query and retrieves top-K chunks (`RAG_TOP_K` in `config.py`) with % scores. |
| `web_search` | Calls Tavily with `tavily_max_results` when routing decides web search is needed, and records the routing reason in the trace. |
| `generate` | Builds a numbered-context prompt (`[1]`, `[2]`, …), calls LiteLLM with fallbacks + caching, and returns the answer, citations, and trace. Internal KB chunks are labelled authoritative and web results supplementary; on conflict the internal KB wins and both sources are cited. In Auto mode, KB chunks below `similarity_threshold` are dropped from context once Tavily is routed in. |

State is persisted per `thread_id` with LangGraph's in-memory `MemorySaver`.

### LLM fallback chain

Configured in `config.py` as `LLM_MODELS`:

1. `gemini/gemini-3.5-flash-lite` (Google)
2. `groq/openai/gpt-oss-120b` (Groq)
3. `openrouter/nvidia/nemotron-3.5-super-vl` (OpenRouter)

`litellm.drop_params = True` is set so unsupported params (e.g. `temperature` on some models) are dropped automatically.

### ⚡ Caching

- `graph.py` enables LiteLLM's local in-memory exact-match cache:

  ```python
  litellm.cache = Cache(type="local")
  ```

- The completion call passes `cache={"ttl": 3600}` (1 hour).

- Identical prompts are served from memory with no provider call; the trace reads:

  ```json
  { "heading": "LLM Synthesis", "text": "gemini/gemini-3.5-flash-lite (cache hit) using 7 sources" }
  ```

- The cache is **per-process** in memory and is cleared on server restart. For shared/persistent caching across workers, switch to a Redis-backed LiteLLM cache.

---

## 🔌 API Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | Returns `{"status": "ok"}`. |
| `GET` | `/v1/models` | Stub endpoint returning `{"status": "ok"}`. |
| `POST` | `/api/chat` | Runs the LangGraph workflow and returns answer + citations + trace. |
| `POST` | `/api/upload` | Uploads and ingests a `.pdf` / `.txt` / `.docx` file into Pinecone. |

### `GET /health`

```json
{ "status": "ok" }
```

### `GET /v1/models`

Model listing stub (static OK response).

```json
{ "status": "ok" }
```

### `POST /api/chat`

Request fields:

| Field | Type | Default | Notes |
|---|---|---|---|
| `query` | string | — | Required. PII is masked before retrieval. |
| `thread_id` | string | `"session-1"` | Used as the LangGraph checkpointer thread. |
| `use_web_search` | bool | `true` | Legacy toggle used only when `web_search_mode` is omitted. |
| `web_search_mode` | `"on"` \| `"off"` \| `"auto"` | derived from `use_web_search` | `on` = always call Tavily, `off` = never, `auto` = call Tavily only when top Pinecone match is below `similarity_threshold`. |
| `similarity_threshold` | float (0–100) | `60` | Auto-mode cutoff on top KB `score_pct`; sub-threshold KB chunks are excluded from context. |
| `tavily_max_results` | int (1–10) | `3` | Passed to Tavily. |
| `pinecone_top_k` | int (1–10) | `4` | Number of top chunks retrieved from Pinecone (overrides `RAG_TOP_K` per request). |

Example:

```bash
curl -X POST http://localhost:8000/api/chat \
  -H "Content-Type: application/json" \
  -d '{
    "query": "What is the remote working policy?",
    "thread_id": "session-1",
    "web_search_mode": "auto",
    "similarity_threshold": 60,
    "tavily_max_results": 3,
    "pinecone_top_k": 4
  }'
```

Response:

```json
{
  "answer": "Grounded answer with inline citations [1] [2] ...",
  "citations": [
    { "id": 1, "type": "pinecone", "title": "HR-Policy.pdf", "score_pct": 53.7, "ref": "page 4" },
    { "id": 5, "type": "tavily", "title": "Example web result", "score_pct": 57.6, "ref": "https://example.com/article" }
  ],
  "workflow_trace": [
    { "heading": "Intent & Query Guardrail", "text": "pii_detected: false" },
    { "heading": "Pinecone Vector Retrieval", "text": "Found 4 chunks from index 'rag-index' (top_k=4, avg match: 46.5%)" },
    { "heading": "Tavily Web Search", "text": "Found 3 live results (max_results=3, avg match: 54.5%)" },
    { "heading": "LLM Synthesis", "text": "gemini/gemini-3.5-flash-lite grounded response using 7 sources" },
    { "heading": "Citation Verification", "text": "Mapped 4-[KB] and 3-[WEB] scores" }
  ],
  "thread_id": "session-1"
}
```

When web search is disabled, the trace includes `Tavily Web Search: Skipped (web search toggle is OFF)`. On a cached repeat, `LLM Synthesis` says `... (cache hit) using N sources`.

### `POST /api/upload`

`multipart/form-data` with field `file` (`.pdf`, `.txt`, or `.docx`). The file is saved temporarily into `backend/data/`, ingested, and deleted afterwards.

```bash
curl -X POST http://localhost:8000/api/upload -F "file=@backend/data/HR-Policy.pdf"
```

Response:

```json
{ "status": "success", "filename": "HR-Policy.pdf", "chunks_ingested": 24 }
```

---

## 🛡️ Guardrails

`guardrails.py` masks matches with `[REDACTED_<TYPE>]` before retrieval:

| Type | Example |
|---|---|
| `EMAIL` | `user@example.com` |
| `PHONE` | `555-123-4567` |
| `SSN` | `123-45-6789` |
| `CREDIT_CARD` | `1234 5678 9012 3456` |
| `AADHAAR` | `1234 5678 9012` |
| `PAN` | `ABCDE1234F` |

Detected types are appended to the guardrail trace text (e.g. `pii_detected: true (EMAIL, PHONE redacted)`) and surfaced as a `pii_detected: true/false` badge in the chat UI.

---

## 🌐 CORS

`api.py` currently allows only the Vite dev origins:

```python
allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"]
```

If you serve the frontend from another host/port, add that origin to `allow_origins`.

---

## 🧯 Troubleshooting

| Issue | Fix |
|---|---|
| `ModuleNotFoundError: config` / `guardrails` | Run uvicorn from the project root with `--app-dir backend`, or run from inside `backend/`. |
| Pinecone index missing | Created automatically on first use (`rag-index`, 384 dims, cosine, `us-east-1`); verify `PINECONE_API_KEY`. |
| CORS error in browser | Add your frontend origin to `allow_origins` in `api.py`. |
| Upload rejected | Only `.pdf`, `.txt`, `.docx` are supported. |
| Stale cached answer | Restart the server (in-memory cache TTL is 1 hour) or adjust the prompt/params. |
| LLM provider error | LiteLLM falls back to the next model in `LLM_MODELS`; ensure the corresponding API key is set. |
