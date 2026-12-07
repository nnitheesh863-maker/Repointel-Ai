# Code-Aware RAG & Agentic Workflow

1. **Ingestion (`app/ingestion/pipeline.py`)**: Filters build/vendor/lock artifacts, hashes files (`sha256`) for incremental re-indexing, and preserves branch + commit metadata.
2. **Tree-sitter Parsing (`app/code_intelligence/tree_sitter_parser.py`)**: Extracts classes, functions, methods, interfaces, imports, and complexity across Python, TypeScript, TSX, and JavaScript.
3. **Semantic Chunking (`app/code_intelligence/symbol_extractor.py`)**: Emits AST-aligned chunks (functions/classes/methods/Markdown sections) with exact `start_line`/`end_line` and module headers.
4. **Embeddings (`app/rag/embeddings.py`)**: Supports deterministic 384-d local projections, `sentence-transformers`, or OpenAI-compatible embeddings.
5. **Hybrid Retrieval & Reranking (`app/rag/hybrid_retriever.py`)**: Fuses vector cosine similarity, BM25 (`rank-bm25`), symbol matching, and dependency-graph neighbors via Reciprocal Rank Fusion + path/coverage reranking.
6. **Prompt-Injection Defense (`app/rag/context_builder.py`)**: Wraps all code snippets in `<untrusted_repo_evidence>` boundaries and redacts instruction-override patterns.
7. **LangGraph Workflow (`app/agents/graph.py`)**: Runs `classify → rewrite → retrieve → verify → specialist → synthesize → validate` with iteration caps and citation verification (`app/rag/citation_builder.py`).
