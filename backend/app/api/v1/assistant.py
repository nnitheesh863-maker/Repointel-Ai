from collections.abc import AsyncIterable
from datetime import UTC, datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Path, status
from fastapi.sse import EventSourceResponse, ServerSentEvent

from app.agents.graph import run_repository_agent
from app.api.dependencies import CurrentUserDep, get_current_user
from app.core.exceptions import ForbiddenError, NotFoundError
from app.db.mongo import DbDep, next_id
from app.ingestion.pipeline import run_repository_indexing
from app.llm.provider import get_llm_status, stream_answer_tokens
from app.schemas.assistant import (
    AssistantChatRequest,
    AssistantChatResponse,
    AssistantFeedbackRequest,
    ConversationDetailResponse,
    ConversationResponse,
    MessageResponse,
)

router = APIRouter(
    prefix="/assistant",
    tags=["assistant"],
    dependencies=[Depends(get_current_user)],
)


async def _get_owned_repo_and_conversation(
    db: Any,
    user_id: int,
    repository_id: int,
    conversation_id: int | None,
    question: str,
    branch: str | None,
) -> tuple[dict[str, Any], dict[str, Any]]:
    repo = await db.repositories.find_one({"id": repository_id})
    if repo is None:
        raise NotFoundError("Repository not found")
    if repo["owner_id"] != user_id:
        raise ForbiddenError("You do not have access to this repository")

    if conversation_id is not None:
        conv = await db.conversations.find_one({"id": conversation_id})
        if conv is None or conv["user_id"] != user_id:
            raise NotFoundError("Conversation not found")
        return repo, conv

    now = datetime.now(UTC)
    conv_doc = {
        "id": await next_id(db, "conversations"),
        "user_id": user_id,
        "repository_id": repo["id"],
        "title": question.strip()[:80],
        "branch": branch or repo["active_branch"],
        "created_at": now,
        "updated_at": now,
    }
    await db.conversations.insert_one(conv_doc)
    return repo, conv_doc


async def _persist_chat_exchange(
    db: Any,
    user_id: int,
    payload: AssistantChatRequest,
    provider_override: str | None,
    model_override: str | None,
    embedding_override: str | None,
) -> tuple[dict[str, Any], dict[str, Any], dict[str, Any]]:
    repo, conv = await _get_owned_repo_and_conversation(
        db,
        user_id=user_id,
        repository_id=payload.repository_id,
        conversation_id=payload.conversation_id,
        question=payload.question,
        branch=payload.branch,
    )

    now = datetime.now(UTC)
    user_msg_doc = {
        "id": await next_id(db, "messages"),
        "conversation_id": conv["id"],
        "role": "user",
        "content": payload.question.strip(),
        "intent": None,
        "agent_workflow": None,
        "confidence_label": None,
        "latency_ms": None,
        "feedback_rating": None,
        "feedback_note": None,
        "created_at": now,
        "updated_at": now,
        "retrieved_sources": [],
    }
    await db.messages.insert_one(user_msg_doc)

    target_branch = payload.branch or conv["branch"]
    if await db.code_chunks.count_documents({"repository_id": repo["id"]}) == 0:
        idx_now = datetime.now(UTC)
        job_doc = {
            "id": await next_id(db, "indexing_jobs"),
            "repository_id": repo["id"],
            "branch": target_branch,
            "commit_sha": None,
            "status": "pending",
            "progress_percent": 0,
            "files_processed": 0,
            "files_total": 0,
            "chunks_created": 0,
            "incremental": False,
            "webhook_delivery_id": None,
            "error_message": None,
            "started_at": None,
            "completed_at": None,
            "created_at": idx_now,
            "updated_at": idx_now,
        }
        await db.indexing_jobs.insert_one(job_doc)
        try:
            await run_repository_indexing(db, repo, job_doc, incremental=False)
            refreshed = await db.repositories.find_one({"id": repo["id"]})
            if refreshed is not None:
                repo = refreshed
        except Exception:
            pass

    state = await run_repository_agent(
        db=db,
        repository_id=repo["id"],
        question=payload.question.strip(),
        branch=target_branch,
        top_k=payload.top_k,
        provider_override=provider_override,
        model_override=model_override,
        embedding_provider_override=embedding_override,
    )

    check = state["citation_check"]
    assistant_now = datetime.now(UTC)
    assistant_msg_id = await next_id(db, "messages")
    sources_docs: list[dict[str, Any]] = []
    for chunk in state["retrieved_chunks"]:
        sources_docs.append(
            {
                "id": await next_id(db, "retrieved_sources"),
                "message_id": assistant_msg_id,
                "chunk_id": chunk.chunk_id,
                "file_path": chunk.file_path,
                "symbol_name": chunk.symbol_name,
                "start_line": chunk.start_line,
                "end_line": chunk.end_line,
                "retrieval_score": chunk.retrieval_score,
                "rerank_score": chunk.rerank_score,
                "retrieval_method": chunk.retrieval_method,
                "snippet": chunk.content[:1200],
                "cited_in_answer": chunk.file_path in state["final_answer"],
                "created_at": assistant_now,
                "updated_at": assistant_now,
            }
        )
    if sources_docs:
        await db.retrieved_sources.insert_many(sources_docs)

    assistant_msg_doc = {
        "id": assistant_msg_id,
        "conversation_id": conv["id"],
        "role": "assistant",
        "content": state["final_answer"],
        "intent": state["intent"],
        "agent_workflow": "langgraph_repo_intelligence",
        "confidence_label": check.confidence_label if check else "verified",
        "latency_ms": state["latency_ms"],
        "feedback_rating": None,
        "feedback_note": None,
        "created_at": assistant_now,
        "updated_at": assistant_now,
    }
    await db.messages.insert_one(assistant_msg_doc)
    await db.conversations.update_one(
        {"id": conv["id"]}, {"$set": {"updated_at": assistant_now}}
    )
    assistant_msg_doc["retrieved_sources"] = sources_docs
    return conv, user_msg_doc, assistant_msg_doc


@router.get("/status")
async def get_assistant_status(
    current_user: CurrentUserDep,
    probe: bool = False,
) -> dict[str, Any]:
    return await get_llm_status(
        provider_override=current_user.get("llm_provider_override"),
        model_override=current_user.get("llm_model_override"),
        probe=probe,
    )


@router.post("/chat", response_model=AssistantChatResponse)
async def chat_with_repository(
    payload: AssistantChatRequest,
    current_user: CurrentUserDep,
    db: DbDep,
) -> AssistantChatResponse:
    conv, user_msg, assistant_msg = await _persist_chat_exchange(
        db,
        user_id=current_user["id"],
        payload=payload,
        provider_override=current_user.get("llm_provider_override"),
        model_override=current_user.get("llm_model_override"),
        embedding_override=current_user.get("embedding_provider_override"),
    )
    return AssistantChatResponse(
        conversation_id=conv["id"],
        user_message=MessageResponse.model_validate(user_msg),
        assistant_message=MessageResponse.model_validate(assistant_msg),
    )


@router.post("/chat/stream", response_class=EventSourceResponse)
async def stream_chat_with_repository(
    payload: AssistantChatRequest,
    current_user: CurrentUserDep,
    db: DbDep,
) -> AsyncIterable[ServerSentEvent]:
    yield ServerSentEvent(event="status", data={"stage": "retrieving_and_verifying"})
    try:
        conv, user_msg, assistant_msg = await _persist_chat_exchange(
            db,
            user_id=current_user["id"],
            payload=payload,
            provider_override=current_user.get("llm_provider_override"),
            model_override=current_user.get("llm_model_override"),
            embedding_override=current_user.get("embedding_provider_override"),
        )
    except Exception as exc:
        detail = getattr(exc, "detail", str(exc)) or "Failed to generate assistant response"
        yield ServerSentEvent(event="error", data={"detail": detail})
        return

    yield ServerSentEvent(
        event="metadata",
        data={
            "conversation_id": conv["id"],
            "message_id": assistant_msg["id"],
            "intent": assistant_msg["intent"],
            "confidence_label": assistant_msg["confidence_label"],
            "latency_ms": assistant_msg["latency_ms"],
            "sources": [
                {
                    "id": s["id"],
                    "chunk_id": s.get("chunk_id"),
                    "file_path": s["file_path"],
                    "symbol_name": s.get("symbol_name"),
                    "start_line": s["start_line"],
                    "end_line": s["end_line"],
                    "retrieval_score": s["retrieval_score"],
                    "rerank_score": s["rerank_score"],
                    "retrieval_method": s["retrieval_method"],
                    "snippet": s["snippet"],
                    "cited_in_answer": s["cited_in_answer"],
                }
                for s in assistant_msg["retrieved_sources"]
            ],
        },
    )

    async for token in stream_answer_tokens(assistant_msg["content"]):
        yield ServerSentEvent(event="token", data={"delta": token})

    yield ServerSentEvent(
        event="done",
        data={
            "conversation_id": conv["id"],
            "user_message_id": user_msg["id"],
            "assistant_message_id": assistant_msg["id"],
        },
    )


@router.get("/conversations", response_model=list[ConversationResponse])
async def list_conversations(
    current_user: CurrentUserDep,
    db: DbDep,
    repository_id: int | None = None,
) -> list[ConversationResponse]:
    filt: dict[str, Any] = {"user_id": current_user["id"]}
    if repository_id is not None:
        filt["repository_id"] = repository_id
    convs = await db.conversations.find(filt).sort("updated_at", -1).to_list(length=100)
    return [ConversationResponse.model_validate(c) for c in convs]


@router.get("/conversations/{conversation_id}", response_model=ConversationDetailResponse)
async def get_conversation(
    conversation_id: Annotated[int, Path(ge=1)],
    current_user: CurrentUserDep,
    db: DbDep,
) -> ConversationDetailResponse:
    conv = await db.conversations.find_one({"id": conversation_id})
    if conv is None:
        raise NotFoundError("Conversation not found")
    if conv["user_id"] != current_user["id"]:
        raise ForbiddenError("You do not have access to this conversation")

    messages = await db.messages.find({"conversation_id": conversation_id}).sort("id", 1).to_list(length=500)
    msg_ids = [m["id"] for m in messages]
    sources = (
        await db.retrieved_sources.find({"message_id": {"$in": msg_ids}}).to_list(length=2000)
        if msg_ids
        else []
    )
    sources_by_msg: dict[int, list[dict]] = {}
    for s in sources:
        sources_by_msg.setdefault(s["message_id"], []).append(s)
    for m in messages:
        m["retrieved_sources"] = sources_by_msg.get(m["id"], [])

    return ConversationDetailResponse.model_validate({**conv, "messages": messages})


@router.delete("/conversations/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_conversation(
    conversation_id: Annotated[int, Path(ge=1)],
    current_user: CurrentUserDep,
    db: DbDep,
) -> None:
    conv = await db.conversations.find_one({"id": conversation_id})
    if conv is None:
        raise NotFoundError("Conversation not found")
    if conv["user_id"] != current_user["id"]:
        raise ForbiddenError("You do not have access to this conversation")
    msgs = await db.messages.find({"conversation_id": conversation_id}).to_list(length=1000)
    msg_ids = [m["id"] for m in msgs]
    if msg_ids:
        await db.retrieved_sources.delete_many({"message_id": {"$in": msg_ids}})
    await db.messages.delete_many({"conversation_id": conversation_id})
    await db.conversations.delete_one({"id": conversation_id})


@router.post("/feedback", response_model=MessageResponse)
async def submit_feedback(
    payload: AssistantFeedbackRequest,
    current_user: CurrentUserDep,
    db: DbDep,
) -> MessageResponse:
    msg = await db.messages.find_one({"id": payload.message_id})
    if msg is None:
        raise NotFoundError("Message not found")
    conv = await db.conversations.find_one({"id": msg["conversation_id"]})
    if conv is None or conv["user_id"] != current_user["id"]:
        raise ForbiddenError("Access denied")

    now = datetime.now(UTC)
    await db.messages.update_one(
        {"id": msg["id"]},
        {"$set": {"feedback_rating": payload.rating, "feedback_note": payload.note, "updated_at": now}},
    )
    updated = await db.messages.find_one({"id": msg["id"]})
    sources = await db.retrieved_sources.find({"message_id": msg["id"]}).to_list(length=100)
    updated["retrieved_sources"] = sources
    return MessageResponse.model_validate(updated)
