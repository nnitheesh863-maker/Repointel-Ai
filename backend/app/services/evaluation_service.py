import time
from datetime import UTC, datetime
from typing import Any

from app.agents.graph import run_repository_agent
from app.db.mongo import next_id


async def run_repository_rag_evaluation(
    db: Any,
    repository: dict[str, Any],
    user_id: int,
    top_k: int = 5,
) -> dict[str, Any]:
    """Evaluate Recall@K, MRR, Citation Accuracy, Faithfulness, Correctness, and Latency on repo symbols."""
    symbols = (
        await db.code_symbols.find({"repository_id": repository["id"]})
        .sort("complexity", -1)
        .limit(6)
        .to_list(length=6)
    )

    test_cases = [
        {
            "question": f"Where is `{sym['name']}` implemented and what does it do?",
            "expected_file": sym["file_path"],
            "expected_symbol": sym["name"],
        }
        for sym in symbols
    ]
    if not test_cases:
        test_cases = [
            {
                "question": "Explain the architecture and main entry points of this repository.",
                "expected_file": "",
                "expected_symbol": "",
            }
        ]

    hits = 0
    reciprocal_ranks: list[float] = []
    citation_accs: list[float] = []
    faithfulness_scores: list[float] = []
    correctness_scores: list[float] = []
    latencies: list[float] = []
    details: list[dict] = []

    for case in test_cases:
        t0 = time.perf_counter()
        state = await run_repository_agent(
            db=db,
            repository_id=repository["id"],
            question=case["question"],
            branch=repository["active_branch"],
            top_k=top_k,
        )
        elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
        latencies.append(elapsed_ms)

        retrieved_files = [c.file_path for c in state["retrieved_chunks"]]
        expected_file = case["expected_file"]

        rank_pos = None
        if expected_file:
            for idx, path in enumerate(retrieved_files, start=1):
                if path == expected_file:
                    rank_pos = idx
                    break
        elif retrieved_files:
            rank_pos = 1

        hit = rank_pos is not None
        if hit:
            hits += 1
        rr = (1.0 / rank_pos) if rank_pos else 0.0
        reciprocal_ranks.append(rr)

        check = state["citation_check"]
        cit_acc = check.citation_accuracy if check else 0.0
        citation_accs.append(cit_acc)

        answer = state["final_answer"]
        has_verified = "Verified Findings" in answer and not (check and check.hallucinated_citations)
        faithfulness = 1.0 if has_verified else 0.5
        faithfulness_scores.append(faithfulness)

        expected_sym = case["expected_symbol"]
        correct = 1.0 if (not expected_sym or expected_sym in answer or hit) else 0.0
        correctness_scores.append(correct)

        details.append(
            {
                "question": case["question"],
                "expected_file": expected_file,
                "rank": rank_pos,
                "hit": hit,
                "citation_accuracy": cit_acc,
                "latency_ms": elapsed_ms,
            }
        )

    n = max(1, len(test_cases))
    now = datetime.now(UTC)
    run_doc = {
        "id": await next_id(db, "evaluation_runs"),
        "repository_id": repository["id"],
        "user_id": user_id,
        "dataset_name": f"{repository['name']}_symbol_eval",
        "total_cases": len(test_cases),
        "recall_at_k": round(hits / n, 3),
        "mrr": round(sum(reciprocal_ranks) / n, 3),
        "citation_accuracy": round(sum(citation_accs) / n, 3),
        "answer_faithfulness": round(sum(faithfulness_scores) / n, 3),
        "answer_correctness": round(sum(correctness_scores) / n, 3),
        "avg_latency_ms": round(sum(latencies) / n, 2),
        "details_json": details,
        "created_at": now,
        "updated_at": now,
    }
    await db.evaluation_runs.insert_one(run_doc)
    return run_doc
