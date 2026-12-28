"""
Defines the LangGraph workflow:
START → pii_guardrail → pinecone → (web_search when enabled/needed) → generate → END
Every node appends a {"heading": ..., "text": ...} entry to workflow_trace for the frontend sidebar.
"""
from typing import TypedDict, List, Dict, Any, Annotated
import litellm
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph.message import add_messages
from langchain_core.messages import HumanMessage, AIMessage
from litellm.caching.caching import Cache

from guardrails import mask_pii
from config import LLM_MODELS, RAG_TOP_K,DEFAULT_SIMILARITY_THRESHOLD
from vector_db import search_pinecone
from web_search import search_tavily

# Drop unsupported params automatically (e.g., temperature on certain Gemini models)
litellm.drop_params = True

# Enable in-memory exact-match caching
litellm.cache = Cache(type="local")

# 1. Graph State
class RAGState(TypedDict):
    messages: Annotated[list, add_messages]
    query: str
    use_web_search: bool
    web_search_mode: str
    similarity_threshold: float
    pinecone_top_k: int
    tavily_max_results: int
    pinecone_docs: List[Dict[str, Any]]
    tavily_docs: List[Dict[str, Any]]
    answer: str
    citations: List[Dict[str, Any]]
    workflow_trace: List[Dict[str, str]]


# 2. Nodes
def pii_node(state: RAGState) -> Dict[str, Any]:
    clean_query, found = mask_pii(state["query"])
    if found:
        detail = f"PII_Detection: true ({', '.join(found)} redacted)"
    else:
        detail = "PII_Detection: false"

    return {
        "query": clean_query,
        "workflow_trace": state.get("workflow_trace", []) + [
            {
                "heading": "Intent & Query Guardrail",
                "text": detail,
            }
        ],
    }


def pinecone_node(state: RAGState) -> Dict[str, Any]:
    top_k = state.get("pinecone_top_k", RAG_TOP_K)
    docs, trace = search_pinecone(state["query"], top_k=top_k)
    return {
        "pinecone_docs": docs,
        "workflow_trace": state.get("workflow_trace", []) + [trace],
    }


def decide_web_search(state: RAGState) -> tuple[bool, str]:
    """Return (should_call_tavily, trace_reason). Falls back to legacy use_web_search when no mode is set."""
    mode = state.get("web_search_mode") or (
        "on" if state.get("use_web_search", False) else "off"
    )
    if mode == "on":
        return True, "manual toggle ON"
    if mode == "off":
        return False, "toggle OFF"

    threshold = float(state.get("similarity_threshold", DEFAULT_SIMILARITY_THRESHOLD))
    docs = state.get("pinecone_docs", [])
    top_score = max((d["score_pct"] for d in docs), default=0.0)
    if not docs or top_score < threshold:
        return True, f"auto: top KB match {top_score:.1f}% < {threshold:.1f}% threshold"
    return False, f"auto: top KB match {top_score:.1f}% >= {threshold:.1f}% threshold"


def route_after_pinecone(state: RAGState) -> str:
    use_web_search, _ = decide_web_search(state)
    return "web_search" if use_web_search else "generate"


def tavily_node(state: RAGState) -> Dict[str, Any]:
    max_res = state.get("tavily_max_results", 3)
    docs, trace = search_tavily(state["query"], max_results=max_res)
    _, reason = decide_web_search(state)
    trace["text"] = f"{trace['text']} — {reason}"
    return {
        "tavily_docs": docs,
        "workflow_trace": state.get("workflow_trace", []) + [trace],
    }


def generate_node(state: RAGState) -> Dict[str, Any]:
    p_docs = state.get("pinecone_docs", [])
    t_docs = state.get("tavily_docs", [])

    # In Auto mode, drop KB chunks below the similarity cutoff so weak local
    # matches don't stay authoritative after routing to Tavily.
    if (state.get("web_search_mode") or "") == "auto":
        threshold = float(state.get("similarity_threshold", DEFAULT_SIMILARITY_THRESHOLD))
        p_docs = [d for d in p_docs if d["score_pct"] >= threshold]

    all_docs = p_docs + t_docs

    context_blocks = []
    citations = []

    for i, doc in enumerate(all_docs, start=1):
        label = f"[{i}]"
        if doc["source_type"] == "pinecone":
            source_info = f"Internal KB (authoritative) | {doc['title']} (page {doc['page']}) | {doc['score_pct']}%"
        else:
            source_info = f"Web (supplementary) | {doc['title']} ({doc['url']}) | {doc['score_pct']}%"

        context_blocks.append(f"{label} ({source_info})\n{doc['content']}")
        citations.append({
            "id": i,
            "type": doc["source_type"],
            "title": doc["title"],
            "score_pct": doc["score_pct"],
            "ref": f"page {doc['page']}" if doc["source_type"] == "pinecone" else doc["url"],
        })

    context_text = "\n\n".join(context_blocks) if context_blocks else "No context found."

    prompt = f"""Answer the user's question using ONLY the context below.
                Cite your sources inline using [1], [2], etc.

                Source precedence rules:
                - Internal KB sources are authoritative for company policies and internal procedures.
                - Web sources are supplementary; use them for external or time-sensitive information.
                - If a web source contradicts an internal KB source, prioritize the internal KB source, briefly note the conflict, and cite both.
                - If the question asks for the latest/current external updates, prefer the web source and say so.

                Context:
                {context_text}

                Question: {state['query']}
                """
    response = litellm.completion(
        model=LLM_MODELS[0],
        fallbacks=LLM_MODELS[1:],
        messages=[{"role": "user", "content": prompt}],
        temperature=0,
        cache={"ttl": 3600},  # Optional: cache identical prompts for 1 hour
    )

    answer_text = response.choices[0].message.content
    used_model = response.model
    cache_hit = bool(response._hidden_params.get("cache_hit"))

    trace = list(state.get("workflow_trace", []))
    use_web_search, routing_reason = decide_web_search(state)
    if not use_web_search:
        trace.append({
            "heading": "Tavily Web Search",
            "text": f"Skipped ({routing_reason})",
        })

    trace.append({
        "heading": "LLM Synthesis",
        "text": (                                                       #That is a Python ternary (one-line) if / else expression
            f"{used_model} (cache hit) using {len(all_docs)} sources"    # value_if_true if condition else value_if_false
            if cache_hit
            else f"{used_model} grounded response using {len(all_docs)} sources"
        ), 
    })
    trace.append({
        "heading": "Citation Verification",
        "text": f"Mapped {len(p_docs)}-[KB] and {len(t_docs)}-[WEB] scores",
    })

    return {
        "answer": answer_text,
        "citations": citations,
        "workflow_trace": trace,
        "messages": [
            HumanMessage(content=state["query"]),
            AIMessage(content=answer_text),
        ],
    }


# 3. Build & Compile Graph
builder = StateGraph(RAGState)
builder.add_node("pii_guardrail", pii_node)
builder.add_node("pinecone", pinecone_node)
builder.add_node("web_search", tavily_node)
builder.add_node("generate", generate_node)

builder.add_edge(START, "pii_guardrail")
builder.add_edge("pii_guardrail", "pinecone")
builder.add_conditional_edges("pinecone",route_after_pinecone,{"web_search": "web_search", "generate": "generate"},)
builder.add_edge("web_search", "generate")
builder.add_edge("generate", END)

memory = MemorySaver()
rag_graph = builder.compile(checkpointer=memory)


# Save visual graph diagram
# png_bytes = rag_graph.get_graph().draw_mermaid_png()
# with open("graph.png", "wb") as f:
#     f.write(png_bytes)

# print("Saved graph to graph.png")


# ------------------------------------------    Testing Current File   -------------------------------------------
if __name__ == "__main__":

    def run_test(label: str, query: str, use_web_search: bool, max_results: int = 2, thread_id: str = "test-1"):
        print(f"\n================ {label} ================")
        config = {"configurable": {"thread_id": thread_id}}
        initial_state = {
            "query": query,
            "use_web_search": use_web_search,
            "tavily_max_results": max_results,
            "pinecone_docs": [],
            "tavily_docs": [],
            "answer": "",
            "citations": [],
            "workflow_trace": [],
        }
        result = rag_graph.invoke(initial_state, config=config)

        print("\n[Workflow Trace]")
        for step in result["workflow_trace"]:
            print(f"  • {step['heading']}: {step['text']}")

        print("\n[Answer]")
        print(result["answer"])

        print("\n[Citations]")
        for c in result["citations"]:
            tag = "PINECONE" if c["type"] == "pinecone" else "TAVILY"
            print(f"  [{c['id']}] ({tag} | {c['score_pct']}%) {c['title']} — {c['ref']}")

    # Test 1: Pinecone only (Tavily OFF)
    run_test(
        label="TEST 1: WEB SEARCH OFF",
        query="What is in the uploaded documents?",
        use_web_search=False,
        thread_id="session-1",
    )

    # Test 2: Pinecone + Tavily (Tavily ON)
    run_test(
        label="TEST 2: WEB SEARCH ON",
        query="What are the latest LangGraph updates in 2026?",
        use_web_search=True,
        max_results=2,
        thread_id="session-2",
    )