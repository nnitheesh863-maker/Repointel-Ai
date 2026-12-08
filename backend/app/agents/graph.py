import re
import time
from typing import Any, TypedDict

from langgraph.graph import END, START, StateGraph

from app.llm.provider import generate_grounded_answer
from app.rag.citation_builder import CitationCheckResult, validate_response_citations
from app.rag.context_builder import ContextPacket, build_grounded_context
from app.rag.hybrid_retriever import RankedChunk, hybrid_retrieve


class AgentState(TypedDict):
    repository_id: int
    branch: str | None
    question: str
    top_k: int
    provider_override: str | None
    model_override: str | None
    embedding_provider_override: str | None
    intent: str
    rewritten_query: str
    retrieved_chunks: list[RankedChunk]
    context_packet: ContextPacket | None
    specialist_notes: list[str]
    raw_answer: str
    citation_check: CitationCheckResult | None
    final_answer: str
    iterations: int
    latency_ms: float


_NLP_SYNONYM_MAP: dict[str, str] = {
    "login": "auth authenticate token password session user",
    "signin": "auth authenticate token password session user",
    "signup": "register user account create",
    "register": "register user account create",
    "database": "mongo collection database document query insert",
    "db": "mongo collection database document query",
    "api": "router endpoint get post patch delete fastapi",
    "endpoint": "router api fastapi request response",
    "commit": "commit sha author git diff history",
    "history": "commit sha author git timeline",
    "ui": "tsx react component page render",
    "frontend": "tsx react component router page",
    "run": "uvicorn npm vite setup readme env",
    "install": "requirements package readme setup",
}


def classify_question_intent(question: str) -> str:
    q = question.lower()
    if any(w in q for w in ("bug", "error", "fail", "exception", "traceback", "broken", "crash", "why is")):
        return "bug_investigation"
    if any(w in q for w in ("security", "vulnerab", "auth", "jwt", "password", "injection", "xss", "csrf")):
        return "security_analysis"
    if any(w in q for w in ("depend", "import", "affect", "impact", "call", "communicate")):
        return "dependency_analysis"
    if any(
        w in q
        for w in (
            "architecture",
            "overview",
            "structure",
            "layer",
            "how does",
            "what does this",
            "what is this",
            "tell me about",
            "summary",
        )
    ):
        return "repository_understanding"
    if any(w in q for w in ("pull request", "pr ", "diff", "risky change")):
        return "pull_request_review"
    return "code_search"


def rewrite_query_for_code(question: str, intent: str) -> str:
    expansions = {
        "bug_investigation": "error exception handler validation failure",
        "security_analysis": "authentication authorization token hash secret sanitize",
        "dependency_analysis": "import router service model dependency",
        "repository_understanding": "main router app architecture entrypoint service",
        "pull_request_review": "diff modified test risk",
        "code_search": "",
    }
    words = [w.strip("?!.,\"'`") for w in question.lower().split()]
    nlp_terms = [_NLP_SYNONYM_MAP[w] for w in words if w in _NLP_SYNONYM_MAP]
    extra = expansions.get(intent, "")
    return f"{question} {extra} {' '.join(nlp_terms)}".strip()


async def run_repository_agent(
    db: Any,
    repository_id: int,
    question: str,
    branch: str | None = None,
    top_k: int = 8,
    provider_override: str | None = None,
    model_override: str | None = None,
    embedding_provider_override: str | None = None,
) -> AgentState:
    """Execute the controlled LangGraph repository intelligence workflow with bounded steps."""
    started = time.perf_counter()

    async def node_classify_intent(state: AgentState) -> dict:
        intent = classify_question_intent(state["question"])
        return {"intent": intent, "iterations": state["iterations"] + 1}

    async def node_rewrite_query(state: AgentState) -> dict:
        rewritten = rewrite_query_for_code(state["question"], state["intent"])
        return {"rewritten_query": rewritten}

    async def node_retrieve_evidence(state: AgentState) -> dict:
        chunks = await hybrid_retrieve(
            db=db,
            repository_id=state["repository_id"],
            query=state["rewritten_query"],
            branch=state["branch"],
            top_k=state["top_k"],
            embedding_provider=state["embedding_provider_override"],
        )
        return {"retrieved_chunks": chunks}

    async def node_verify_evidence(state: AgentState) -> dict:
        packet = build_grounded_context(state["retrieved_chunks"])
        return {"context_packet": packet}

    async def node_specialist_tools(state: AgentState) -> dict:
        notes: list[str] = []
        top_files = [c.file_path for c in state["retrieved_chunks"][:3]]
        q_lower = state["question"].lower()

        if state["intent"] == "dependency_analysis" and top_files:
            edges = await db.dependency_edges.find(
                {
                    "repository_id": state["repository_id"],
                    "$or": [
                        {"source_file_path": {"$in": top_files}},
                        {"target_file_path": {"$in": top_files}},
                    ],
                }
            ).to_list(length=5)
            for edge in edges:
                target = edge.get("target_file_path") or edge["target_path_or_module"]
                notes.append(f"- Dependency edge: `{edge['source_file_path']}` -> `{target}` ({edge['edge_type']})")

        if state["intent"] == "security_analysis":
            findings = await db.security_findings.find(
                {"repository_id": state["repository_id"]}
            ).to_list(length=5)
            for f in findings:
                notes.append(
                    f"- Static security finding [{f['severity'].upper()} {f.get('cwe_id')}]: "
                    f"`{f['file_path']}:L{f['line_number']}` — {f['title']}"
                )

        if state["intent"] == "repository_understanding" or not state["retrieved_chunks"]:
            total_files = await db.repository_files.count_documents({"repository_id": state["repository_id"]})
            total_symbols = await db.code_symbols.count_documents({"repository_id": state["repository_id"]})
            total_edges = await db.dependency_edges.count_documents({"repository_id": state["repository_id"]})
            if total_files:
                notes.append(
                    f"- Repository index: **{total_files}** files, **{total_symbols}** symbols, "
                    f"**{total_edges}** dependency edges"
                )
            top_repo_files = (
                await db.repository_files.find({"repository_id": state["repository_id"]})
                .sort("line_count", -1)
                .limit(4)
                .to_list(length=4)
            )
            for rf in top_repo_files:
                rf_path = rf.get("path") or rf.get("file_path") or "unknown"
                notes.append(
                    f"- Key file: `{rf_path}` ({rf.get('language', 'text')}, {rf.get('line_count', 0)} lines)"
                )

        wants_commits = state["intent"] == "pull_request_review" or any(
            k in q_lower for k in ("commit", "author", "contributor", "history", "recent", "who changed", "who made")
        )
        if wants_commits:
            sha_matches = re.findall(r"\b[0-9a-f]{6,40}\b", q_lower)
            recent_commits = (
                await db.commits.find({"repository_id": state["repository_id"]})
                .sort("committed_at", -1)
                .limit(20 if sha_matches else 3)
                .to_list(length=20 if sha_matches else 3)
            )
            if sha_matches:
                matched = [
                    c
                    for c in recent_commits
                    if any(str(c.get("sha") or "").lower().startswith(s) for s in sha_matches)
                ]
                recent_commits = matched[:3] if matched else recent_commits[:2]
            for c in recent_commits:
                msg_head = (c.get("message") or "").splitlines()[0][:100]
                sha_short = str(c.get("sha") or "")[:7] or "unknown"
                notes.append(
                    f"- Commit `{sha_short}` by **{c.get('author_name', 'Unknown')}**: "
                    f"{msg_head} (+{c.get('additions', 0)}/-{c.get('deletions', 0)})"
                )
        return {"specialist_notes": notes}

    async def node_synthesize_answer(state: AgentState) -> dict:
        packet = state["context_packet"] or ContextPacket("", [], 0, 0)
        answer = await generate_grounded_answer(
            question=state["question"],
            intent=state["intent"],
            packet=packet,
            specialist_notes=state["specialist_notes"],
            provider_override=state["provider_override"],
            model_override=state["model_override"],
        )
        return {"raw_answer": answer}

    async def node_validate_citations(state: AgentState) -> dict:
        check = validate_response_citations(state["raw_answer"], state["retrieved_chunks"])
        final = state["raw_answer"]
        if check.hallucinated_citations:
            final += (
                "\n\n> **Citation Verification Notice:** Some references could not be matched to indexed chunks: "
                + ", ".join(f"`{c}`" for c in check.hallucinated_citations)
            )
        elapsed_ms = round((time.perf_counter() - started) * 1000, 2)
        return {"citation_check": check, "final_answer": final, "latency_ms": elapsed_ms}

    graph = StateGraph(AgentState)
    graph.add_node("classify", node_classify_intent)
    graph.add_node("rewrite", node_rewrite_query)
    graph.add_node("retrieve", node_retrieve_evidence)
    graph.add_node("verify", node_verify_evidence)
    graph.add_node("specialist", node_specialist_tools)
    graph.add_node("synthesize", node_synthesize_answer)
    graph.add_node("validate", node_validate_citations)

    graph.add_edge(START, "classify")
    graph.add_edge("classify", "rewrite")
    graph.add_edge("rewrite", "retrieve")
    graph.add_edge("retrieve", "verify")
    graph.add_edge("verify", "specialist")
    graph.add_edge("specialist", "synthesize")
    graph.add_edge("synthesize", "validate")
    graph.add_edge("validate", END)

    compiled = graph.compile()
    initial_state: AgentState = {
        "repository_id": repository_id,
        "branch": branch,
        "question": question,
        "top_k": top_k,
        "provider_override": provider_override,
        "model_override": model_override,
        "embedding_provider_override": embedding_provider_override,
        "intent": "code_search",
        "rewritten_query": question,
        "retrieved_chunks": [],
        "context_packet": None,
        "specialist_notes": [],
        "raw_answer": "",
        "citation_check": None,
        "final_answer": "",
        "iterations": 0,
        "latency_ms": 0.0,
    }
    final_state = await compiled.ainvoke(initial_state)
    return final_state  # type: ignore[return-value]
