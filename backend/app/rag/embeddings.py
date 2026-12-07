import hashlib
import math
import re

import httpx
import numpy as np

from app.core.config import get_settings

_TOKEN_RE = re.compile(r"[A-Za-z0-9_]+")
_CAMEL_RE = re.compile(r"(?<!^)(?=[A-Z])")

_ST_MODEL_CACHE: dict[str, object] = {}


def tokenize_code_text(text: str) -> list[str]:
    """Tokenize identifiers cleanly across snake_case and camelCase boundaries."""
    raw_tokens = _TOKEN_RE.findall(text)
    tokens: list[str] = []
    for tok in raw_tokens:
        lower = tok.lower()
        tokens.append(lower)
        split_camel = _CAMEL_RE.sub("_", tok).lower().split("_")
        for part in split_camel:
            if len(part) >= 2 and part != lower:
                tokens.append(part)
    return tokens


def compute_local_embedding(text: str, dimension: int = 384) -> list[float]:
    """Deterministic 384-d hashed unigram+bigram semantic projection normalized to unit L2 norm."""
    vec = np.zeros(dimension, dtype=np.float32)
    tokens = tokenize_code_text(text)
    if not tokens:
        return vec.tolist()

    # Unigrams + adjacent bigrams capture identifier semantics & phrase ordering
    features = list(tokens) + [f"{tokens[i]}::{tokens[i + 1]}" for i in range(len(tokens) - 1)]
    for feat in features:
        digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
        h = int.from_bytes(digest, "little")
        idx = h % dimension
        sign = 1.0 if ((h >> 17) & 1) == 0 else -1.0
        weight = 1.4 if "::" in feat else 1.0
        vec[idx] += sign * weight

    norm = float(np.linalg.norm(vec))
    if norm > 0:
        vec /= norm
    return [round(float(x), 6) for x in vec]


def cosine_similarity(a: list[float] | None, b: list[float] | None) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    va = np.asarray(a, dtype=np.float32)
    vb = np.asarray(b, dtype=np.float32)
    denom = float(np.linalg.norm(va) * np.linalg.norm(vb))
    if denom == 0.0:
        return 0.0
    return float(np.dot(va, vb) / denom)


async def generate_embeddings(
    texts: list[str],
    provider_override: str | None = None,
) -> list[list[float]]:
    settings = get_settings()
    provider = provider_override or settings.embedding_provider
    dim = settings.embedding_dimension

    if provider == "openai" and settings.llm_api_key:
        base_url = (settings.llm_base_url or "https://api.openai.com/v1").rstrip("/")
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                f"{base_url}/embeddings",
                headers={"Authorization": f"Bearer {settings.llm_api_key}"},
                json={"input": texts, "model": settings.embedding_model},
            )
            if resp.status_code == 200:
                data = resp.json().get("data", [])
                return [item["embedding"][:dim] for item in data]

    if provider == "sentence_transformers":
        try:
            from sentence_transformers import SentenceTransformer

            model = _ST_MODEL_CACHE.get(settings.embedding_model)
            if model is None:
                model = SentenceTransformer(settings.embedding_model)
                _ST_MODEL_CACHE[settings.embedding_model] = model
            encoded = model.encode(texts, normalize_embeddings=True)  # type: ignore[attr-defined]
            return [[round(float(x), 6) for x in row[:dim]] for row in encoded]
        except Exception:
            pass

    return [compute_local_embedding(t, dimension=dim) for t in texts]


def bm25_idf_boost(query_tokens: list[str], doc_tokens: list[str]) -> float:
    if not query_tokens or not doc_tokens:
        return 0.0
    q_set = set(query_tokens)
    overlap = sum(1 for t in doc_tokens if t in q_set)
    return overlap / (math.sqrt(len(doc_tokens)) + 1.0)
