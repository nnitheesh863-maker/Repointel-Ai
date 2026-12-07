from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class UserRegisterRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=8, max_length=128)


class UserLoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class TokenRefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=10)


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    full_name: str
    role: str
    is_active: bool
    github_username: str | None = None
    avatar_url: str | None = None
    llm_provider_override: str | None = None
    llm_model_override: str | None = None
    embedding_provider_override: str | None = None
    created_at: datetime


class AuthTokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserResponse


class GitHubConnectTokenRequest(BaseModel):
    access_token: str = Field(min_length=10, max_length=300)
    github_username: str | None = Field(default=None, max_length=120)


class GitHubOAuthStartResponse(BaseModel):
    authorize_url: str
    state: str
    oauth_configured: bool


class GitHubOAuthCallbackRequest(BaseModel):
    code: str = Field(min_length=4, max_length=300)
    state: str = Field(min_length=8, max_length=300)


class GitHubInstallationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    provider_type: str
    github_account_login: str
    scopes: str
    is_active: bool
    created_at: datetime
