from asyncer import syncify
from celery import Celery

from app.core.config import get_settings
from app.db.mongo import get_database
from app.ingestion.pipeline import run_repository_indexing

settings = get_settings()

celery_app = Celery(
    "repointel",
    broker=settings.celery_broker_url,
    backend=settings.celery_result_backend,
)
celery_app.conf.task_serializer = "json"
celery_app.conf.result_serializer = "json"
celery_app.conf.accept_content = ["json"]


@celery_app.task(name="repointel.index_repository")
def index_repository_task(repository_id: int, job_id: int, incremental: bool = False) -> dict:
    async def _run() -> dict:
        db = get_database()
        repo = await db.repositories.find_one({"id": repository_id})
        job = await db.indexing_jobs.find_one({"id": job_id})
        if repo is None or job is None:
            return {"status": "missing"}
        finished = await run_repository_indexing(db, repo, job, incremental=incremental)
        return {"status": finished["status"], "chunks": finished["chunks_created"]}

    return syncify(_run)()
