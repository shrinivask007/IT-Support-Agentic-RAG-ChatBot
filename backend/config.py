import os
from pathlib import Path
from dotenv import load_dotenv

# Load backend/.env relative to this file so it works from any working directory
env_path = Path(__file__).resolve().parent / ".env"
load_dotenv(dotenv_path=env_path)

PINECONE_API_KEY = os.getenv("PINECONE_API_KEY")
PINECONE_ENVIRONMENT = os.getenv("PINECONE_ENVIRONMENT", "us-east-1")
PINECONE_INDEX_NAME = os.getenv("PINECONE_INDEX_NAME", "rag-index")

TAVILY_API_KEY = os.getenv("TAVILY_API_KEY")

DOC_SOURCE_DIR = os.getenv("DOC_SOURCE_DIR", "data")
EMBED_MODEL = os.getenv("EMBED_MODEL", "sentence-transformers/all-MiniLM-L6-v2")
RAG_TOP_K = os.getenv("RAG_TOP_K")
DEFAULT_SIMILARITY_THRESHOLD =os.getenv("DEFAULT_SIMILARITY_THRESHOLD")

GROQ_API_KEY = os.getenv("GROQ_API_KEY")
GOOGLE_API_KEY = os.getenv("GOOGLE_API_KEY")
OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY")

# Primary model first, followed by fallbacks in order
LLM_MODELS = [
    "gemini/gemini-3.5-flash-lite",
    "groq/openai/gpt-oss-120b",
    "openrouter/nvidia/nemotron-3.5-super-vl",
]

# Disable LiteLLM's remote cost-map fetch
os.environ["LITELLM_LOCAL_MODEL_COST_MAP"] = "True"

# ------------------------------------------    Testing Current File   -------------------------------------------
if __name__ == "__main__":
    def mask(val: str | None) -> str:
        if not val:
            return "NOT SET (None)"
        return f"{val[:4]}...{val[-4:]} (len={len(val)})" if len(val) > 8 else "SET"

    print(f"\nLoaded .env from: {env_path} (exists: {env_path.exists()})\n")
    print(f"PINECONE_API_KEY             : {mask(PINECONE_API_KEY)}")
    print(f"PINECONE_INDEX_NAME          : {PINECONE_INDEX_NAME}")
    print(f"TAVILY_API_KEY               : {mask(TAVILY_API_KEY)}")
    print(f"GROQ_API_KEY                 : {mask(GROQ_API_KEY)}")
    print(f"GOOGLE_API_KEY               : {mask(GOOGLE_API_KEY)}")
    print(f"OPENROUTER_API_KEY           : {mask(OPENROUTER_API_KEY)}")
    print(f"EMBED_MODEL                  : {EMBED_MODEL}")
    print(f"RAG_TOP_K                    : {RAG_TOP_K}")
    print(f"DEFAULT_SIMILARITY_THRESHOLD : {DEFAULT_SIMILARITY_THRESHOLD}")
    print(f"LLM_MODELS                   : {LLM_MODELS}")
    print(f"LITELLM_LOCAL_MODEL_COST_MAP : {os.getenv('LITELLM_LOCAL_MODEL_COST_MAP')}\n")
