from typing import Annotated

from fastapi import APIRouter, Depends, Request, status
from fastapi.security import OAuth2PasswordRequestForm

from app.api.dependencies import CurrentUserDep, oauth2_scheme
from app.core.config import get_settings
from app.core.exceptions import AuthenticationError
from app.core.security import generate_oauth_state
from app.db.mongo import DbDep
from app.integrations.github.client import GitHubClient
from app.schemas.auth import (
    AuthTokenResponse,
    GitHubConnectTokenRequest,
    GitHubInstallationResponse,
    GitHubOAuthCallbackRequest,
    GitHubOAuthStartResponse,
    TokenRefreshRequest,
    UserLoginRequest,
    UserRegisterRequest,
    UserResponse,
)
from app.services.auth_service import (
    authenticate_and_create_session,
    refresh_session_token,
    register_user,
    revoke_session_by_access_token,
    upsert_github_installation,
)

router = APIRouter(prefix="/auth", tags=["auth"])

_OAUTH_STATES: dict[str, int] = {}


@router.post("/register", response_model=AuthTokenResponse, status_code=status.HTTP_201_CREATED)
async def register(
    payload: UserRegisterRequest,
    request: Request,
    db: DbDep,
) -> AuthTokenResponse:
    await register_user(db, payload.email, payload.full_name, payload.password)
    return await authenticate_and_create_session(
        db,
        payload.email,
        payload.password,
        user_agent=request.headers.get("User-Agent"),
        ip_address=request.client.host if request.client else None,
    )


@router.post("/login", response_model=AuthTokenResponse)
async def login_json(
    payload: UserLoginRequest,
    request: Request,
    db: DbDep,
) -> AuthTokenResponse:
    return await authenticate_and_create_session(
        db,
        payload.email,
        payload.password,
        user_agent=request.headers.get("User-Agent"),
        ip_address=request.client.host if request.client else None,
    )


@router.post("/token", response_model=AuthTokenResponse)
async def login_oauth2_form(
    form_data: Annotated[OAuth2PasswordRequestForm, Depends()],
    request: Request,
    db: DbDep,
) -> AuthTokenResponse:
    return await authenticate_and_create_session(
        db,
        form_data.username,
        form_data.password,
        user_agent=request.headers.get("User-Agent"),
        ip_address=request.client.host if request.client else None,
    )


@router.post("/refresh", response_model=AuthTokenResponse)
async def refresh_token(
    payload: TokenRefreshRequest,
    db: DbDep,
) -> AuthTokenResponse:
    return await refresh_session_token(db, payload.refresh_token)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(
    token: Annotated[str, Depends(oauth2_scheme)],
    db: DbDep,
) -> None:
    await revoke_session_by_access_token(db, token)


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: CurrentUserDep) -> UserResponse:
    return UserResponse.model_validate(current_user)


@router.get("/github/start", response_model=GitHubOAuthStartResponse)
async def github_oauth_start(current_user: CurrentUserDep) -> GitHubOAuthStartResponse:
    settings = get_settings()
    state = generate_oauth_state()
    _OAUTH_STATES[state] = current_user["id"]
    if len(_OAUTH_STATES) > 1000:
        _OAUTH_STATES.pop(next(iter(_OAUTH_STATES)))
    configured = bool(settings.github_client_id and settings.github_client_secret)
    authorize_url = (
        "https://github.com/login/oauth/authorize"
        f"?client_id={settings.github_client_id}"
        f"&redirect_uri={settings.github_redirect_uri}"
        f"&scope=repo%20read:user&state={state}"
        if configured
        else ""
    )
    return GitHubOAuthStartResponse(
        authorize_url=authorize_url,
        state=state,
        oauth_configured=configured,
    )


@router.post("/github/callback", response_model=GitHubInstallationResponse)
async def github_oauth_callback(
    payload: GitHubOAuthCallbackRequest,
    current_user: CurrentUserDep,
    db: DbDep,
) -> GitHubInstallationResponse:
    expected_user_id = _OAUTH_STATES.pop(payload.state, None)
    if expected_user_id != current_user["id"]:
        raise AuthenticationError("Invalid or expired OAuth state")

    client = GitHubClient()
    access_token = await client.exchange_oauth_code(payload.code)
    authed_client = GitHubClient(access_token=access_token)
    gh_user = await authed_client.get_authenticated_user()
    installation = await upsert_github_installation(
        db=db,
        user=current_user,
        access_token=access_token,
        github_login=str(gh_user["login"]),
        github_id=int(gh_user["id"]),
        provider_type="oauth",
        scopes="repo,read:user",
    )
    return GitHubInstallationResponse.model_validate(installation)


@router.post("/github/connect-token", response_model=GitHubInstallationResponse)
async def connect_github_pat(
    payload: GitHubConnectTokenRequest,
    current_user: CurrentUserDep,
    db: DbDep,
) -> GitHubInstallationResponse:
    client = GitHubClient(access_token=payload.access_token)
    gh_user = await client.get_authenticated_user()
    installation = await upsert_github_installation(
        db=db,
        user=current_user,
        access_token=payload.access_token,
        github_login=str(gh_user.get("login") or payload.github_username or "github-user"),
        github_id=int(gh_user["id"]) if gh_user.get("id") else None,
        provider_type="pat",
        scopes="repo:read",
    )
    return GitHubInstallationResponse.model_validate(installation)


@router.get("/github/status", response_model=GitHubInstallationResponse | None)
async def github_connection_status(
    current_user: CurrentUserDep,
    db: DbDep,
) -> GitHubInstallationResponse | None:
    inst = await db.github_installations.find_one(
        {"user_id": current_user["id"], "is_active": True},
        sort=[("id", -1)],
    )
    return GitHubInstallationResponse.model_validate(inst) if inst else None
