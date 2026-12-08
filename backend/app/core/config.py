import json
from functools import lru_cache
from typing import Annotated, Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "REPOINTEL AI"
    environment: Literal["development", "test", "production"] = "development"
    debug: bool = False
    api_v1_prefix: str = "/api/v1"

    # MongoDB Atlas persistence
    mongodb_uri: str = "mongodb://localhost:27017"
    mongodb_db_name: str = "repointel_ai"

    redis_url: str = "redis://localhost:6379/0"
    celery_broker_url: str = "redis://localhost:6379/1"
    celery_result_backend: str = "redis://localhost:6379/2"
    run_tasks_inline: bool = True

    secret_key: str = "dev-only-change-this-secret-key-before-production-32bytes"
    encryption_key: str = ""
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 7
    rate_limit_per_minute: int = 120
    max_request_body_bytes: int = 5 * 1024 * 1024

    cors_origins: Annotated[list[str], NoDecode] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]
    cors_origin_regex: str = r"https://.*\.vercel\.app"

    github_client_id: str = ""
    github_client_secret: str = ""
    github_redirect_uri: str = "http://localhost:5173/oauth/github/callback"
    github_webhook_secret: str = ""
    github_api_base_url: str = "https://api.github.com"

    llm_provider: Literal["vercel_gateway", "openai", "anthropic", "gemini", "ollama", "local_synthesizer"] = "vercel_gateway"
    llm_api_key: str = ""
    ai_gateway_api_key: str = ""
    llm_base_url: str = ""
    llm_model: str = "google/gemini-2.5-flash-lite"
    llm_timeout_seconds: int = 45

    embedding_provider: Literal["local_tfidf", "sentence_transformers", "openai"] = "local_tfidf"
    embedding_model: str = "all-MiniLM-L6-v2"
    embedding_dimension: int = 384

    repo_clone_root: str = "./data/repos"
    max_file_size_bytes: int = 524_288
    max_repo_files: int = 2500

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: str | list[str]) -> list[str]:
        if isinstance(value, str):
            trimmed = value.strip()
            if trimmed.startswith("["):
                try:
                    loaded = json.loads(trimmed)
                    if isinstance(loaded, list):
                        return [str(origin).strip() for origin in loaded if str(origin).strip()]
                except json.JSONDecodeError:
                    pass
            return [origin.strip() for origin in trimmed.split(",") if origin.strip()]
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()
