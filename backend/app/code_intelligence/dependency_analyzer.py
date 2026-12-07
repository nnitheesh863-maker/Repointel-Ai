from pathlib import PurePosixPath


def classify_architecture_layer(file_path: str) -> str:
    lower = file_path.lower()
    if any(seg in lower for seg in ("/test", "tests/", "_test.", ".test.", ".spec.")):
        return "tests"
    if any(seg in lower for seg in ("frontend/", "/components/", "/features/", "/pages/", ".tsx", ".jsx", ".css")):
        return "frontend"
    if any(seg in lower for seg in ("/api/", "/routes/", "/routers/", "endpoints", "main.py")):
        return "api"
    if any(seg in lower for seg in ("/models/", "/schemas/", "/db/", "migrations", "alembic")):
        return "data"
    if any(seg in lower for seg in ("/rag/", "/llm/", "/agents/", "/ml/", "/ai/")):
        return "ai_ml"
    if any(seg in lower for seg in ("/services/", "/core/", "/ingestion/", "/integrations/")):
        return "services"
    return "config_docs"


def resolve_import_to_repo_file(
    source_file: str,
    import_target: str,
    all_repo_paths: set[str],
) -> str | None:
    """Resolve Python dotted imports or JS/TS relative/alias imports against indexed repo paths."""
    if not import_target:
        return None

    # 1. JS/TS relative imports (./foo, ../bar, @/services/api)
    if import_target.startswith(".") or import_target.startswith("@/"):
        if import_target.startswith("@/"):
            # Try common frontend src roots
            rel_sub = import_target[2:]
            candidates_base = [f"frontend/src/{rel_sub}", f"src/{rel_sub}", rel_sub]
        else:
            source_dir = PurePosixPath(source_file).parent
            resolved = PurePosixPath(source_dir.joinpath(import_target))
            # Normalize .. manually for PurePosixPath
            parts: list[str] = []
            for p in resolved.parts:
                if p == "..":
                    if parts:
                        parts.pop()
                elif p != ".":
                    parts.append(p)
            candidates_base = ["/".join(parts)]

        extensions = ["", ".ts", ".tsx", ".js", ".jsx", ".py", "/index.ts", "/index.tsx", "/index.js"]
        for base in candidates_base:
            for ext in extensions:
                candidate = f"{base}{ext}"
                if candidate in all_repo_paths:
                    return candidate
        return None

    # 2. Python dotted imports (app.services.auth_service -> backend/app/services/auth_service.py or app/...)
    module_rel = import_target.lstrip(".").replace(".", "/")
    py_candidates = [
        f"{module_rel}.py",
        f"{module_rel}/__init__.py",
        f"backend/{module_rel}.py",
        f"backend/{module_rel}/__init__.py",
        f"src/{module_rel}.py",
        f"src/{module_rel}/__init__.py",
    ]
    for candidate in py_candidates:
        if candidate in all_repo_paths:
            return candidate
    return None
