// Static starter data used before live API calls and in Demo Mode
export const STATIC_FILES = [
  {
    "id": 1,
    "name": "HR-Policy.pdf",
    "type": "PDF",
    "size": "1.2 MB",
    "chunks": 24,
    "status": "indexed"
  },
  {
    "id": 2,
    "name": "Remote_Working_Policy.pdf",
    "type": "PDF",
    "size": "910 KB",
    "chunks": 33,
    "status": "indexed"
  },
  {
    "id": 2,
    "name": "IT-Security-Policy-2026.pdf",
    "type": "PDF",
    "size": "925 KB",
    "chunks": 35,
    "status": "indexed"
  }
];

export const STATIC_WORKFLOW = [
  {
    "heading": "Intent & Query Guardrail",
    "text": "Guardrail : PII_Detection"
  },
  {
    "heading": "Pinecone Vector Retrieval",
    "text": "Ready to search index 'rag-index'."
  },
  {
    "heading": "Tavily Web Search",
    "text": "Ready to fetch live web results when enabled."
  },
  {
    "heading": "LLM Synthesis",
    "text": "Synthesizes grounded answer via gemini-3.5-flash-lite."
  },
  {
    "heading": "Citation Verification",
    "text": "Maps [KB-%] and [WB-%] citation match scores."
  }
];

export const SAMPLE_RESPONSE = {
  "answer": "Based on the provided context:\n\n**Leave Policies:**\n* The leave policy is created to give employees a clear picture of the number of leaves they are allowed to take annually, mention public holidays, and state the percentage of a salary cut for unpaid leaves or half-days [1].\n* All regular employees are entitled to 18 Earned Leaves in a calendar year, which are handled on a pro-rata basis if the employee joins in the middle of the year [1].\n* For new joiners or employee transfers who join or are transferred before or on the 10th of the month, 1.5 leaves are credited [1].\n* Organizations employing more than 10 workers are required to follow the Maternity Benefits (Amendment) Act, 2017 [4]. Maternity leave is provided on full pay (not exceeding 60 days) along with any other admissible allowances, or provided by the ESIC for employees covered under it [2].\n\n**Latest LangGraph Updates:**\n* **`langgraph==1.3.4`:** Releases updates for version 1.3.4 and checkpoint 4.4, while deprecating `step_timeout` on `invoke()` and `stream()` [5].\n* **`langgraph-checkpoint==4.4.0`:** Releases version 4.4.0 featuring a new `TranscriptChannel` and transcript storage in the checkpoint saver interface, along with dependency updates and the end of Python 3.10 support [5].\n* **LangGraph SDK 0.4.14:** Released as an incremental update to the agent orchestration framework, continuing small iterative patches without major API surface changes [7].",
  "citations": [
    {
      "id": 1,
      "type": "pinecone",
      "title": "HR-Policy.pdf",
      "score_pct": 53.7,
      "ref": "page 4"
    },
    {
      "id": 2,
      "type": "pinecone",
      "title": "HR-Policy.pdf",
      "score_pct": 46,
      "ref": "page 7"
    },
    {
      "id": 3,
      "type": "pinecone",
      "title": "HR-Policy.pdf",
      "score_pct": 44.3,
      "ref": "page 18"
    },
    {
      "id": 4,
      "type": "pinecone",
      "title": "HR-Policy.pdf",
      "score_pct": 41.8,
      "ref": "page 6"
    },
    {
      "id": 5,
      "type": "tavily",
      "title": "LangChain Release Notes - December 2026 Latest Updates - Releasebot",
      "score_pct": 57.6,
      "ref": "https://releasebot.io/updates/langchain-ai"
    },
    {
      "id": 6,
      "type": "tavily",
      "title": "Leave Management Agent with LangGraph & UiPath | Full Use Case",
      "score_pct": 53.7,
      "ref": "https://www.youtube.com/watch?v=sGMS7WFrees"
    },
    {
      "id": 7,
      "type": "tavily",
      "title": "LangGraph SDK 0.4.14 Released: Agent Orchestration Updates | stuffinsider",
      "score_pct": 52.2,
      "ref": "https://www.stuffinsider.com/posts/langgraph-sdk-0-4-14-agent-orchestration-updates-dc8dc5"
    }
  ],
  "workflow_trace": [
    {
      "heading": "Intent & Query Guardrail",
      "text": "pii_detected: false"
    },
    {
      "heading": "Pinecone Vector Retrieval",
      "text": "Found 4 chunks from index 'rag-index' (top_k=4, avg match: 46.5%)"
    },
    {
      "heading": "Tavily Web Search",
      "text": "Found 3 live results (max_results=3, avg match: 54.5%)"
    },
    {
      "heading": "LLM Synthesis",
      "text": "gemini-3.5-flash-lite grounded response using 7 sources"
    },
    {
      "heading": "Citation Verification",
      "text": "Mapped 4-[KB] and 3-[WB] scores"
    }
  ],
  "thread_id": "session-1"
};
