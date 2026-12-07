from collections.abc import AsyncGenerator
from typing import Annotated, Any

from fastapi import Depends
from pymongo import ASCENDING, DESCENDING, AsyncMongoClient, ReturnDocument
from pymongo.asynchronous.database import AsyncDatabase

from app.core.config import get_settings

_client: AsyncMongoClient | None = None
_memory_db: Any = None


def set_test_database(db: Any) -> None:
    global _memory_db
    _memory_db = db


def get_mongo_client() -> AsyncMongoClient:
    global _client
    if _client is None:
        settings = get_settings()
        _client = AsyncMongoClient(
            settings.mongodb_uri,
            serverSelectionTimeoutMS=10000,
        )
    return _client


def get_database() -> AsyncDatabase | Any:
    if _memory_db is not None:
        return _memory_db
    settings = get_settings()
    if settings.mongodb_uri.startswith("memory://"):
        raise RuntimeError("Memory database requested but set_test_database() was not initialized")
    return get_mongo_client()[settings.mongodb_db_name]


async def close_mongo_client() -> None:
    global _client
    if _client is not None:
        await _client.close()
        _client = None


async def init_db() -> None:
    """Create MongoDB Atlas collections and indexes idempotently."""
    db = get_database()
    await db.users.create_index([("id", ASCENDING)], unique=True)
    await db.users.create_index([("email", ASCENDING)], unique=True)
    await db.user_sessions.create_index([("jti", ASCENDING)], unique=True)
    await db.user_sessions.create_index([("refresh_jti", ASCENDING)], unique=True)
    await db.user_sessions.create_index([("user_id", ASCENDING), ("is_revoked", ASCENDING)])
    await db.github_installations.create_index([("user_id", ASCENDING), ("is_active", ASCENDING)])
    await db.repositories.create_index([("id", ASCENDING)], unique=True)
    await db.repositories.create_index([("owner_id", ASCENDING), ("full_name", ASCENDING)], unique=True)
    await db.repository_branches.create_index([("repository_id", ASCENDING), ("name", ASCENDING)], unique=True)
    await db.commits.create_index([("repository_id", ASCENDING), ("sha", ASCENDING)], unique=True)
    await db.commits.create_index([("repository_id", ASCENDING), ("committed_at", ASCENDING)])
    await db.repository_files.create_index(
        [("repository_id", ASCENDING), ("branch", ASCENDING), ("path", ASCENDING)], unique=True
    )
    await db.code_chunks.create_index([("repository_id", ASCENDING), ("branch", ASCENDING), ("file_path", ASCENDING)])
    await db.code_symbols.create_index([("repository_id", ASCENDING), ("name", ASCENDING)])
    await db.dependency_edges.create_index([("repository_id", ASCENDING), ("source_file_path", ASCENDING)])
    await db.conversations.create_index([("user_id", ASCENDING), ("repository_id", ASCENDING)])
    await db.messages.create_index([("conversation_id", ASCENDING), ("id", ASCENDING)])
    await db.retrieved_sources.create_index([("message_id", ASCENDING)])
    await db.indexing_jobs.create_index([("repository_id", ASCENDING), ("id", DESCENDING)])
    await db.pull_requests.create_index([("repository_id", ASCENDING), ("pr_number", ASCENDING)], unique=True)
    await db.risk_predictions.create_index([("repository_id", ASCENDING), ("risk_score", DESCENDING)])
    await db.security_findings.create_index([("repository_id", ASCENDING), ("severity", ASCENDING)])
    await db.investigation_reports.create_index([("user_id", ASCENDING), ("repository_id", ASCENDING)])
    await db.evaluation_runs.create_index([("user_id", ASCENDING), ("repository_id", ASCENDING)])


async def next_id(db: Any, sequence_name: str) -> int:
    doc = await db.counters.find_one_and_update(
        {"_id": sequence_name},
        {"$inc": {"seq": 1}},
        upsert=True,
        return_document=ReturnDocument.AFTER,
    )
    return int(doc["seq"])


async def allocate_ids(db: Any, sequence_name: str, count: int) -> list[int]:
    if count <= 0:
        return []
    doc = await db.counters.find_one_and_update(
        {"_id": sequence_name},
        {"$inc": {"seq": count}},
        upsert=True,
        return_document=ReturnDocument.AFTER,
    )
    end = int(doc["seq"])
    return list(range(end - count + 1, end + 1))


async def get_db() -> AsyncGenerator[Any, None]:
    yield get_database()


DbDep = Annotated[Any, Depends(get_db)]
