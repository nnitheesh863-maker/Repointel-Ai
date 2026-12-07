import secrets
from datetime import UTC, datetime, timedelta
from typing import Any

from app.core.config import get_settings
from app.core.exceptions import AuthenticationError, ConflictError
from app.core.logging import get_logger
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    encrypt_secret,
    hash_password,
    verify_password,
)
from app.db.mongo import next_id
from app.schemas.auth import AuthTokenResponse, UserResponse

logger = get_logger(__name__)


async def register_user(
    db: Any,
    email: str,
    full_name: str,
    password: str,
) -> dict[str, Any]:
    normalized_email = email.strip().lower()
    existing = await db.users.find_one({"email": normalized_email})
    if existing is not None:
        raise ConflictError("An account with this email already exists")

    now = datetime.now(UTC)
    user_id = await next_id(db, "users")
    doc = {
        "id": user_id,
        "email": normalized_email,
        "full_name": full_name.strip(),
        "hashed_password": hash_password(password),
        "role": "user",
        "is_active": True,
        "github_username": None,
        "github_id": None,
        "avatar_url": None,
        "llm_provider_override": None,
        "llm_model_override": None,
        "embedding_provider_override": None,
        "created_at": now,
        "updated_at": now,
    }
    await db.users.insert_one(doc)
    logger.info("user_registered", user_id=user_id)
    return doc


async def authenticate_and_create_session(
    db: Any,
    email: str,
    password: str,
    user_agent: str | None = None,
    ip_address: str | None = None,
) -> AuthTokenResponse:
    normalized_email = email.strip().lower()
    user = await db.users.find_one({"email": normalized_email})
    password_ok = False
    if user is not None and user.get("hashed_password"):
        try:
            password_ok = verify_password(password, user["hashed_password"])
        except Exception:
            password_ok = False
    if user is None or not password_ok:
        logger.warning("login_failed", email=normalized_email)
        raise AuthenticationError("Incorrect email or password")

    if not user.get("is_active", True):
        raise AuthenticationError("Account is disabled")

    return await _issue_session_tokens(db, user, user_agent=user_agent, ip_address=ip_address)


async def _issue_session_tokens(
    db: Any,
    user: dict[str, Any],
    user_agent: str | None = None,
    ip_address: str | None = None,
) -> AuthTokenResponse:
    settings = get_settings()
    access_jti = secrets.token_hex(24)
    refresh_jti = secrets.token_hex(24)
    now = datetime.now(UTC)

    session_doc = {
        "id": await next_id(db, "user_sessions"),
        "user_id": user["id"],
        "jti": access_jti,
        "refresh_jti": refresh_jti,
        "is_revoked": False,
        "expires_at": now + timedelta(days=settings.refresh_token_expire_days),
        "user_agent": (user_agent or "")[:300] or None,
        "ip_address": (ip_address or "")[:64] or None,
        "created_at": now,
        "updated_at": now,
    }
    await db.user_sessions.insert_one(session_doc)

    access_token = create_access_token(str(user["id"]), user["role"], access_jti)
    refresh_token = create_refresh_token(str(user["id"]), refresh_jti)
    return AuthTokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        expires_in=settings.access_token_expire_minutes * 60,
        user=UserResponse.model_validate(user),
    )


async def refresh_session_token(db: Any, refresh_token: str) -> AuthTokenResponse:
    payload = decode_token(refresh_token, expected_type="refresh")
    refresh_jti = str(payload["jti"])
    user_id = int(payload["sub"])

    session = await db.user_sessions.find_one(
        {"refresh_jti": refresh_jti, "is_revoked": False}
    )
    if session is None:
        raise AuthenticationError("Refresh session expired or revoked")

    expires_at = session["expires_at"]
    if isinstance(expires_at, str):
        expires_at = datetime.fromisoformat(expires_at)
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=UTC)
    if expires_at < datetime.now(UTC):
        await db.user_sessions.update_one(
            {"id": session["id"]},
            {"$set": {"is_revoked": True, "updated_at": datetime.now(UTC)}},
        )
        raise AuthenticationError("Refresh session expired")

    user = await db.users.find_one({"id": user_id})
    if user is None or not user.get("is_active", True):
        raise AuthenticationError("User not found or inactive")

    settings = get_settings()
    new_jti = secrets.token_hex(24)
    new_refresh_jti = secrets.token_hex(24)
    await db.user_sessions.update_one(
        {"id": session["id"]},
        {
            "$set": {
                "jti": new_jti,
                "refresh_jti": new_refresh_jti,
                "updated_at": datetime.now(UTC),
            }
        },
    )

    return AuthTokenResponse(
        access_token=create_access_token(str(user["id"]), user["role"], new_jti),
        refresh_token=create_refresh_token(str(user["id"]), new_refresh_jti),
        expires_in=settings.access_token_expire_minutes * 60,
        user=UserResponse.model_validate(user),
    )


async def revoke_session_by_access_token(db: Any, token: str) -> None:
    payload = decode_token(token, expected_type="access")
    jti = str(payload["jti"])
    await db.user_sessions.update_one(
        {"jti": jti},
        {"$set": {"is_revoked": True, "updated_at": datetime.now(UTC)}},
    )


async def upsert_github_installation(
    db: Any,
    user: dict[str, Any],
    access_token: str,
    github_login: str,
    github_id: int | None = None,
    provider_type: str = "pat",
    scopes: str = "repo:read",
) -> dict[str, Any]:
    now = datetime.now(UTC)
    await db.github_installations.update_many(
        {"user_id": user["id"], "is_active": True},
        {"$set": {"is_active": False, "updated_at": now}},
    )

    inst = {
        "id": await next_id(db, "github_installations"),
        "user_id": user["id"],
        "provider_type": provider_type,
        "github_account_login": github_login,
        "github_account_id": github_id,
        "encrypted_access_token": encrypt_secret(access_token),
        "scopes": scopes,
        "is_active": True,
        "created_at": now,
        "updated_at": now,
    }
    await db.github_installations.insert_one(inst)

    user_updates: dict[str, Any] = {"github_username": github_login, "updated_at": now}
    if github_id is not None:
        user_updates["github_id"] = github_id
    await db.users.update_one({"id": user["id"]}, {"$set": user_updates})
    return inst
