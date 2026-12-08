from fastapi import APIRouter

from app.api.v1.analytics import router as analytics_router
from app.api.v1.assistant import router as assistant_router
from app.api.v1.auth import router as auth_router
from app.api.v1.code_explorer import router as code_explorer_router
from app.api.v1.investigations import router as investigations_router
from app.api.v1.pull_requests import router as pull_requests_router
from app.api.v1.repositories import router as repositories_router
from app.api.v1.repositories import webhook_router

api_v1_router = APIRouter(prefix="/api/v1")


@api_v1_router.get("", tags=["health"])
@api_v1_router.get("/health", tags=["health"])
async def api_v1_health() -> dict[str, str]:
    return {"status": "ok", "version": "v1"}


api_v1_router.include_router(auth_router)
api_v1_router.include_router(repositories_router)
api_v1_router.include_router(webhook_router)
api_v1_router.include_router(assistant_router)
api_v1_router.include_router(code_explorer_router)
api_v1_router.include_router(investigations_router)
api_v1_router.include_router(pull_requests_router)
api_v1_router.include_router(analytics_router)
