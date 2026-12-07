import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_register_login_refresh_and_logout_lifecycle(client: AsyncClient) -> None:
    reg = await client.post(
        "/api/v1/auth/register",
        json={"email": "alice@repointel.dev", "full_name": "Alice Dev", "password": "StrongPassword123!"},
    )
    assert reg.status_code == 201
    tokens = reg.json()
    assert tokens["token_type"] == "bearer"
    assert tokens["user"]["email"] == "alice@repointel.dev"

    # Access protected endpoint
    me = await client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {tokens['access_token']}"},
    )
    assert me.status_code == 200
    assert me.json()["full_name"] == "Alice Dev"

    # Refresh token rotates access token
    refreshed = await client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": tokens["refresh_token"]},
    )
    assert refreshed.status_code == 200
    new_access = refreshed.json()["access_token"]

    # Using a refresh token as an access token must fail
    wrong_type = await client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {refreshed.json()['refresh_token']}"},
    )
    assert wrong_type.status_code == 401

    # Logout revokes session
    logout_resp = await client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {new_access}"},
    )
    assert logout_resp.status_code == 204

    after_logout = await client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {new_access}"},
    )
    assert after_logout.status_code == 401


@pytest.mark.asyncio
async def test_cross_user_repository_isolation_enforced(
    client: AsyncClient, sample_repo_dir
) -> None:
    alice = (
        await client.post(
            "/api/v1/auth/register",
            json={"email": "owner@repointel.dev", "full_name": "Owner", "password": "StrongPassword123!"},
        )
    ).json()
    bob = (
        await client.post(
            "/api/v1/auth/register",
            json={"email": "other@repointel.dev", "full_name": "Other", "password": "StrongPassword123!"},
        )
    ).json()

    connect = await client.post(
        "/api/v1/repositories/connect",
        headers={"Authorization": f"Bearer {alice['access_token']}"},
        json={"full_name": "acme/sample-app", "local_path": str(sample_repo_dir)},
    )
    assert connect.status_code == 201
    repo_id = connect.json()["id"]

    # Bob must not be able to read, index, chat, or delete Alice's repository
    bob_headers = {"Authorization": f"Bearer {bob['access_token']}"}
    assert (await client.get(f"/api/v1/repositories/{repo_id}", headers=bob_headers)).status_code == 403
    assert (await client.post(f"/api/v1/repositories/{repo_id}/index", headers=bob_headers)).status_code == 403
    assert (
        await client.post(
            "/api/v1/assistant/chat",
            headers=bob_headers,
            json={"repository_id": repo_id, "question": "Explain auth"},
        )
    ).status_code == 403
    assert (await client.delete(f"/api/v1/repositories/{repo_id}", headers=bob_headers)).status_code == 403
