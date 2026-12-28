from pinecone import Pinecone, ServerlessSpec
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_pinecone import PineconeVectorStore
from config import PINECONE_API_KEY, PINECONE_INDEX_NAME, EMBED_MODEL, RAG_TOP_K, PINECONE_ENVIRONMENT

embeddings = HuggingFaceEmbeddings(model_name=EMBED_MODEL)

def get_vectorstore() -> PineconeVectorStore:
    pc = Pinecone(api_key=PINECONE_API_KEY)

    existing_indexes = [idx["name"] for idx in pc.list_indexes()]
    if PINECONE_INDEX_NAME not in existing_indexes:
        print(f"Index '{PINECONE_INDEX_NAME}' not found. Creating it...")
        pc.create_index(
            name=PINECONE_INDEX_NAME,
            dimension=384,  # all-MiniLM-L6-v2 output size
            metric="cosine",
            spec=ServerlessSpec(cloud="aws", region=PINECONE_ENVIRONMENT),
        )

    return PineconeVectorStore(
        index_name=PINECONE_INDEX_NAME,
        embedding=embeddings,
        pinecone_api_key=PINECONE_API_KEY,
    )

def search_pinecone(query: str, top_k: int = RAG_TOP_K) -> tuple[list[dict], dict]:
    """Returns (Pinecone chunks with percentage scores, trace dict)."""
    store = get_vectorstore()
    results = store.similarity_search_with_score(query, k=top_k)

    formatted = []
    for doc, score in results:
        pct = round(max(0.0, min(1.0, float(score))) * 100, 1)
        formatted.append({
            "source_type": "pinecone",
            "title": doc.metadata.get("source", "Internal Document"),
            "page": doc.metadata.get("page", "N/A"),
            "content": doc.page_content,
            "score_pct": pct,
        })

    avg_score = round(sum(d["score_pct"] for d in formatted) / len(formatted), 1) if formatted else 0.0
    trace = {
        "heading": "Pinecone Vector Retrieval",
        "text": f"Found {len(formatted)} chunks from index '{PINECONE_INDEX_NAME}' (top_k={top_k}, avg match: {avg_score}%)",
    }

    return formatted, trace



# ------------------------------------------    Testing Current File   -------------------------------------------
if __name__ == "__main__":
    print(f"Testing Pinecone index: '{PINECONE_INDEX_NAME}'")
    print(f"Embedding model: '{EMBED_MODEL}'\n")

    test_query =  "Explain HR leave policy?"
    k = 3
    try:
            hits, trace = search_pinecone(test_query, top_k=k)  # <-- Unpack both values
            print(f"TRACE: {trace}\n")
            print(f"\nFound {len(hits)} result(s):\n")
            for i, h in enumerate(hits, start=1):
                print(f"[{i}] {h['score_pct']}% | {h['title']} (page {h['page']})")
                print(f"    {h['content'][:200].replace(chr(10), ' ')}...\n")
    except Exception as e:
            print(f"\nError: {e}")