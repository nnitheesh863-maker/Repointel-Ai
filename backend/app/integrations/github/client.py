import base64
from dataclasses import dataclass
from typing import Any

import httpx

from app.core.config import get_settings
from app.core.exceptions import AppError, AuthenticationError, NotFoundError


@dataclass
class GitHubRepoMetadata:
    github_repo_id: int
    full_name: str
    name: str
    owner: str
    description: str | None
    html_url: str
    default_branch: str
    is_private: bool
    primary_language: str | None
    stars_count: int


class GitHubClient:
    """Typed async GitHub REST API client using HTTPX."""

    def __init__(self, access_token: str | None = None) -> None:
        settings = get_settings()
        self.base_url = settings.github_api_base_url.rstrip("/")
        self.access_token = access_token

    def _headers(self) -> dict[str, str]:
        headers = {
            "Accept": "application/vnd.github+json",
            "User-Agent": "REPOINTEL-AI/0.1",
            "X-GitHub-Api-Version": "2022-11-28",
        }
        if self.access_token:
            headers["Authorization"] = f"Bearer {self.access_token}"
        return headers

    async def _request(self, method: str, path: str, params: dict[str, Any] | None = None) -> Any:
        url = f"{self.base_url}/{path.lstrip('/')}"
        async with httpx.AsyncClient(timeout=20.0, follow_redirects=True) as client:
            response = await client.request(method, url, headers=self._headers(), params=params)
        if response.status_code == 401:
            raise AuthenticationError("GitHub token is invalid or expired")
        if response.status_code == 404:
            if path.startswith("/repos/") and not self.access_token:
                raise NotFoundError(
                    "GitHub repository not found. Check the owner/repo spelling, or connect a GitHub token in Settings if the repository is private."
                )
            raise NotFoundError(f"GitHub resource not found: {path}")
        if response.status_code == 403:
            raise AppError(403, "GitHub API rate limit or permission denied", code="github_forbidden")
        if response.status_code >= 400:
            raise AppError(502, f"GitHub API error ({response.status_code})", code="github_error")
        return response.json()

    async def get_authenticated_user(self) -> dict[str, Any]:
        return await self._request("GET", "/user")

    async def get_repository(self, full_name: str) -> GitHubRepoMetadata:
        data = await self._request("GET", f"/repos/{full_name}")
        return GitHubRepoMetadata(
            github_repo_id=int(data["id"]),
            full_name=str(data["full_name"]),
            name=str(data["name"]),
            owner=str(data["owner"]["login"]),
            description=data.get("description"),
            html_url=str(data["html_url"]),
            default_branch=str(data.get("default_branch") or "main"),
            is_private=bool(data.get("private", False)),
            primary_language=data.get("language"),
            stars_count=int(data.get("stargazers_count", 0)),
        )

    async def list_branches(self, full_name: str) -> list[dict[str, Any]]:
        data = await self._request("GET", f"/repos/{full_name}/branches", params={"per_page": 50})
        return [
            {"name": item["name"], "head_sha": item["commit"]["sha"]}
            for item in data
            if isinstance(item, dict)
        ]

    async def get_tree(self, full_name: str, branch_or_sha: str) -> tuple[str, list[dict[str, Any]]]:
        branch_data = await self._request("GET", f"/repos/{full_name}/branches/{branch_or_sha}")
        commit_sha = str(branch_data["commit"]["sha"])
        tree_sha = str(branch_data["commit"]["commit"]["tree"]["sha"])
        tree_data = await self._request(
            "GET", f"/repos/{full_name}/git/trees/{tree_sha}", params={"recursive": "1"}
        )
        return commit_sha, list(tree_data.get("tree", []))

    async def get_file_content(self, full_name: str, path: str, ref: str) -> str:
        data = await self._request("GET", f"/repos/{full_name}/contents/{path}", params={"ref": ref})
        if isinstance(data, dict) and data.get("encoding") == "base64" and data.get("content"):
            raw = base64.b64decode(data["content"])
            return raw.decode("utf-8", errors="replace")
        return ""

    async def list_commits(self, full_name: str, branch: str, limit: int = 30) -> list[dict[str, Any]]:
        data = await self._request(
            "GET", f"/repos/{full_name}/commits", params={"sha": branch, "per_page": min(limit, 100)}
        )
        return list(data) if isinstance(data, list) else []

    async def get_commit_detail(self, full_name: str, sha: str) -> dict[str, Any]:
        return await self._request("GET", f"/repos/{full_name}/commits/{sha}")

    async def list_pull_requests(
        self, full_name: str, state: str = "all", limit: int = 20
    ) -> list[dict[str, Any]]:
        data = await self._request(
            "GET",
            f"/repos/{full_name}/pulls",
            params={"state": state, "per_page": min(limit, 50), "sort": "updated", "direction": "desc"},
        )
        return list(data) if isinstance(data, list) else []

    async def list_pull_request_files(self, full_name: str, pr_number: int) -> list[dict[str, Any]]:
        data = await self._request(
            "GET", f"/repos/{full_name}/pulls/{pr_number}/files", params={"per_page": 100}
        )
        return list(data) if isinstance(data, list) else []

    async def exchange_oauth_code(self, code: str) -> str:
        settings = get_settings()
        if not settings.github_client_id or not settings.github_client_secret:
            raise AppError(400, "GitHub OAuth is not configured on the server", code="oauth_not_configured")
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.post(
                "https://github.com/login/oauth/access_token",
                headers={"Accept": "application/json"},
                data={
                    "client_id": settings.github_client_id,
                    "client_secret": settings.github_client_secret,
                    "code": code,
                    "redirect_uri": settings.github_redirect_uri,
                },
            )
        payload = response.json()
        token = payload.get("access_token")
        if not token:
            raise AuthenticationError("Failed to exchange GitHub OAuth code")
        return str(token)
