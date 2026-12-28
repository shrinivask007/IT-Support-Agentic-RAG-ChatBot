from graph import rag_graph

def ask_rag(
    query: str,
    thread_id: str = "session-1",
    use_web_search: bool = True,
    web_search_mode: str | None = None,
    similarity_threshold: float = 60.0,
    pinecone_top_k: int = 4,
    tavily_max_results: int = 3,
):
    config = {"configurable": {"thread_id": thread_id}}

    initial_state = {
        "query": query,
        "use_web_search": use_web_search,
        "web_search_mode": web_search_mode or ("on" if use_web_search else "off"),
        "similarity_threshold": similarity_threshold,
        "pinecone_top_k": pinecone_top_k,
        "tavily_max_results": tavily_max_results,
        "pinecone_docs": [],
        "tavily_docs": [],   # Cleared each turn so old web results don't persist
        "answer": "",
        "citations": [],
        "workflow_trace": [],
    }

    result = rag_graph.invoke(initial_state, config=config)

    print("\n=== WORKFLOW TRACE ===")
    for step in result["workflow_trace"]:
        print(f"• {step}")

    print("\n=== ANSWER ===")
    print(result["answer"])

    print("\n=== CITATIONS ===")
    for c in result["citations"]:
        tag = "PINECONE" if c["type"] == "pinecone" else "TAVILY"
        print(f"[{c['id']}] ({tag} | {c['score_pct']}%) {c['title']} — {c['ref']}")
    #print(result)


# ------------------------------------------    Testing Current File   -------------------------------------------
if __name__ == "__main__":
    print("--- TEST 1: Web Search ON (Session 1) ---")
    ask_rag(
        query="What are leave policies and what are the latest LangGraph updates?",
        thread_id="session-1",
        use_web_search=True,
        tavily_max_results=3,
    )
