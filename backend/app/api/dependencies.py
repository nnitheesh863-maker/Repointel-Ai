from typing import Annotated, Any

from fastapi import Depends, Path
from fastapi.security import OAuth2PasswordBearer

from app.core.exceptions import AuthenticationError, ForbiddenError, NotFoundError
from app.core.security import decode_token
from app.db.mongo import DbDep

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")


async def get_current_user(
    token: Annotated[str, Depends(oauth2_scheme)],
    db: DbDep,
) -> dict[str, Any]:
    payload = decode_token(token, expected_type="access")
    user_id_raw = payload.get("sub")
    session_jti = payload.get("jti")
    if not user_id_raw or not session_jti:
        raise AuthenticationError("Invalid token claims")

    active_session = await db.user_sessions.find_one(
        {"jti": session_jti, "is_revoked": False}
    )
    if active_session is None:
        raise AuthenticationError("Session expired or revoked")

    user = await db.users.find_one({"id": int(user_id_raw)})
    if user is None or not user.get("is_active", True):
        raise AuthenticationError("User not found or inactive")
    return user


CurrentUserDep = Annotated[dict[str, Any], Depends(get_current_user)]


async def require_admin(current_user: CurrentUserDep) -> dict[str, Any]:
    if current_user.get("role") != "admin":
        raise ForbiddenError("Admin role required")
    return current_user


AdminUserDep = Annotated[dict[str, Any], Depends(require_admin)]


async def get_owned_repository(
    repository_id: Annotated[int, Path(ge=1)],
    current_user: CurrentUserDep,
    db: DbDep,
) -> dict[str, Any]:
    repo = await db.repositories.find_one({"id": repository_id})
    if repo is None:
        raise NotFoundError("Repository not found")
    if repo["owner_id"] != current_user["id"] and current_user.get("role") != "admin":
        raise ForbiddenError("You do not have access to this repository")
    return repo


OwnedRepositoryDep = Annotated[dict[str, Any], Depends(get_owned_repository)]
