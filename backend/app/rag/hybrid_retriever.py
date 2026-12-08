from dataclasses import dataclass
from typing import Any

from rank_bm25 import BM25Okapi

from app.rag.embeddings import cosine_similarity, generate_embeddings, tokenize_code_text


@dataclass
class RankedChunk:
    chunk_id: int
    file_path: str
    symbol_name: str | None
    start_line: int
    end_line: int
    language: str
    content: str
    vector_score: float
    lexical_score: float
    symbol_score: float
    dependency_boost: float
    retrieval_score: float
    rerank_score: float
    retrieval_method: str


async def hybrid_retrieve(
    db: Any,
    repository_id: int,
    query: str,
    branch: str | None = None,
    top_k: int = 8,
    embedding_provider: str | None = None,
) -> list[RankedChunk]:
    """Combine vector similarity, BM25 lexical search, symbol matching, and dependency expansion."""
    filt: dict[str, Any] = {"repository_id": repository_id}
    if branch:
        filt["branch"] = branch
    chunks = await db.code_chunks.find(filt).to_list(length=5000)
    if not chunks and branch:
        chunks = await db.code_chunks.find({"repository_id": repository_id}).to_list(length=5000)
    if not chunks:
        return []

    query_tokens = tokenize_code_text(query)
    query_vec = (await generate_embeddings([query], provider_override=embedding_provider))[0]

    tokenized_docs = [
        tokenize_code_text(f"{c['file_path']} {c.get('symbol_name') or ''} {c['content']}")
        for c in chunks
    ]
    if query_tokens and any(tokenized_docs):
        bm25 = BM25Okapi(tokenized_docs)
        bm25_raw = bm25.get_scores(query_tokens)
    else:
        bm25_raw = [0.0] * len(chunks)
    max_bm25 = max((max(0.0, float(x)) for x in bm25_raw), default=1.0)
    max_bm25 = max(max_bm25, 1e-6)

    symbols = await db.code_symbols.find({"repository_id": repository_id}).to_list(length=5000)
    matched_symbol_files: set[str] = set()
    matched_symbol_names: set[str] = set()
    q_lower = query.lower()
    for sym in symbols:
        if sym["name"].lower() in q_lower or any(
            tok in sym["name"].lower() for tok in query_tokens if len(tok) >= 3
        ):
            matched_symbol_files.add(sym["file_path"])
            matched_symbol_names.add(sym["qualified_name"])
            matched_symbol_names.add(sym["name"])

    vector_scores: list[tuple[int, float]] = []
    lexical_scores: list[tuple[int, float]] = []
    for idx, chunk in enumerate(chunks):
        v_score = max(0.0, cosine_similarity(query_vec, chunk.get("embedding")))
        l_score = max(0.0, float(bm25_raw[idx])) / max_bm25
        vector_scores.append((idx, v_score))
        lexical_scores.append((idx, l_score))

    vector_rank = {
        idx: rank
        for rank, (idx, _) in enumerate(sorted(vector_scores, key=lambda x: x[1], reverse=True), start=1)
    }
    lexical_rank = {
        idx: rank
        for rank, (idx, _) in enumerate(sorted(lexical_scores, key=lambda x: x[1], reverse=True), start=1)
    }

    seed_files = {
        chunks[idx]["file_path"]
        for idx, _ in sorted(lexical_scores, key=lambda x: x[1], reverse=True)[:4]
    } | matched_symbol_files

    dep_neighbors: set[str] = set()
    if seed_files:
        edges = await db.dependency_edges.find({"repository_id": repository_id}).to_list(length=5000)
        for edge in edges:
            target = edge.get("target_file_path")
            if edge["source_file_path"] in seed_files and target:
                dep_neighbors.add(target)
            if target in seed_files:
                dep_neighbors.add(edge["source_file_path"])

    ranked: list[RankedChunk] = []
    q_token_set = set(query_tokens)
    for idx, chunk in enumerate(chunks):
        v_score = vector_scores[idx][1]
        l_score = lexical_scores[idx][1]
        rrf = (1.0 / (50 + vector_rank[idx])) + (1.0 / (50 + lexical_rank[idx]))
        chunk_sym = chunk.get("symbol_name") or ""
        chunk_sym_short = chunk_sym.rsplit(".", 1)[-1] if chunk_sym else ""
        sym_score = (
            1.0
            if (
                chunk_sym in matched_symbol_names
                or chunk_sym_short in matched_symbol_names
                or chunk["file_path"] in matched_symbol_files
            )
            else 0.0
        )
        dep_boost = 0.25 if chunk["file_path"] in dep_neighbors else 0.0

        path_tokens = set(tokenize_code_text(chunk["file_path"]))
        path_overlap = len(q_token_set & path_tokens) / max(1, len(q_token_set))
        content_tokens = set(tokenized_docs[idx])
        coverage = len(q_token_set & content_tokens) / max(1, len(q_token_set))

        retrieval_score = round(0.45 * v_score + 0.45 * l_score + 0.1 * sym_score + dep_boost * 0.2, 4)
        rerank_score = round(
            (rrf * 18.0) + (0.35 * coverage) + (0.25 * path_overlap) + (0.20 * sym_score) + dep_boost,
            4,
        )

        methods = []
        if v_score > 0.15:
            methods.append("vector")
        if l_score > 0.15:
            methods.append("bm25")
        if sym_score > 0:
            methods.append("symbol")
        if dep_boost > 0:
            methods.append("dependency")
        method_label = "+".join(methods) if methods else "hybrid"

        ranked.append(
            RankedChunk(
                chunk_id=int(chunk["id"]),
                file_path=chunk["file_path"],
                symbol_name=chunk.get("symbol_name"),
                start_line=int(chunk["start_line"]),
                end_line=int(chunk["end_line"]),
                language=chunk["language"],
                content=chunk["content"],
                vector_score=round(v_score, 4),
                lexical_score=round(l_score, 4),
                symbol_score=sym_score,
                dependency_boost=dep_boost,
                retrieval_score=retrieval_score,
                rerank_score=rerank_score,
                retrieval_method=method_label,
            )
        )

    ranked.sort(key=lambda item: item.rerank_score, reverse=True)
    return ranked[:top_k]
