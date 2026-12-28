#ingest.py
from pathlib import Path
from langchain_community.document_loaders import (
    PyPDFLoader,
    TextLoader,
    Docx2txtLoader,
)
from langchain_text_splitters import RecursiveCharacterTextSplitter
from vector_db import get_vectorstore
from config import DOC_SOURCE_DIR

LOADERS = {
    ".pdf": PyPDFLoader,
    ".txt": lambda path: TextLoader(path, encoding="utf-8"),
    ".docx": Docx2txtLoader,
}

def load_file(file_path: str):
    path = Path(file_path)
    ext = path.suffix.lower()

    if ext not in LOADERS:
        raise ValueError(f"Unsupported file type: {ext} (use .pdf, .txt, or .docx)")

    docs = LOADERS[ext](str(path)).load()

    # Ensure consistent metadata for citations
    for doc in docs:
        doc.metadata["source"] = path.name
        if "page" not in doc.metadata:
            doc.metadata["page"] = 1  # TXT and DOCX don't have pages
        else:
            doc.metadata["page"] = doc.metadata["page"] + 1  # 1-based page number
    return docs

def ingest_documents(target_path: str, chunk_size: int = 800, chunk_overlap: int = 150) -> dict:  # <-- CHANGED: return dict
    path = Path(target_path)
    files = [path] if path.is_file() else [
        p for p in path.rglob("*") if p.suffix.lower() in LOADERS
    ]

    all_docs = []
    for f in files:
        all_docs.extend(load_file(str(f)))

    if not all_docs:
        print("No supported files (.pdf, .txt, .docx) found.")
        return {"files_processed": 0, "chunks_ingested": 0}  # <-- CHANGED

    splitter = RecursiveCharacterTextSplitter(chunk_size=chunk_size,chunk_overlap=chunk_overlap,)
    chunks = splitter.split_documents(all_docs)

    store = get_vectorstore()
    store.add_documents(chunks)
    print(f"\nDone! Ingested {len(chunks)} chunks from {len(files)} file(s) into Pinecone.")
    return {"files_processed": len(files), "chunks_ingested": len(chunks)}  # <-- NEW

# ------------------------------------------    Testing Current File   -------------------------------------------
if __name__ == "__main__":
    # Pass either a single file or a folder path
   #ingest_documents(r".\data")  # If running from inside
   ingest_documents(str(Path(__file__).resolve().parent / DOC_SOURCE_DIR))  # If running from the project root: