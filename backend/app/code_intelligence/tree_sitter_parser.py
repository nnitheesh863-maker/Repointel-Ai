import ast
import re
from dataclasses import dataclass, field

import tree_sitter_javascript as ts_js
import tree_sitter_python as ts_python
import tree_sitter_typescript as ts_ts
from tree_sitter import Language, Node, Parser


@dataclass
class ParsedSymbol:
    name: str
    qualified_name: str
    kind: str  # function | class | method | interface | module
    start_line: int
    end_line: int
    signature: str | None = None
    docstring: str | None = None
    complexity: int = 1


@dataclass
class ParsedImport:
    target: str
    symbol_name: str | None
    line_number: int
    edge_type: str = "import"


@dataclass
class ParsedFileResult:
    language: str
    line_count: int
    complexity_score: float
    symbols: list[ParsedSymbol] = field(default_factory=list)
    imports: list[ParsedImport] = field(default_factory=list)


_EXTENSION_TO_LANGUAGE: dict[str, str] = {
    ".py": "python",
    ".js": "javascript",
    ".jsx": "javascript",
    ".mjs": "javascript",
    ".ts": "typescript",
    ".tsx": "tsx",
    ".go": "go",
    ".rs": "rust",
    ".java": "java",
    ".sql": "sql",
    ".md": "markdown",
    ".json": "json",
    ".yml": "yaml",
    ".yaml": "yaml",
    ".toml": "toml",
    ".css": "css",
    ".html": "html",
    ".sh": "shell",
}


def detect_language(file_path: str) -> str:
    lower = file_path.lower()
    for ext, lang in _EXTENSION_TO_LANGUAGE.items():
        if lower.endswith(ext):
            return lang
    return "text"


def _build_parser(language: str) -> Parser | None:
    try:
        if language == "python":
            return Parser(Language(ts_python.language()))
        if language == "javascript":
            return Parser(Language(ts_js.language()))
        if language == "typescript":
            return Parser(Language(ts_ts.language_typescript()))
        if language == "tsx":
            return Parser(Language(ts_ts.language_tsx()))
    except Exception:
        return None
    return None


def _node_text(source_bytes: bytes, node: Node) -> str:
    return source_bytes[node.start_byte : node.end_byte].decode("utf-8", errors="replace")


def _estimate_complexity(text: str) -> int:
    branch_tokens = re.findall(
        r"\b(if|elif|else|for|while|except|catch|case|switch|&&|\|\||\?)\b",
        text,
    )
    return max(1, 1 + len(branch_tokens))


def _parse_python_with_treesitter(
    source: str, file_path: str
) -> tuple[list[ParsedSymbol], list[ParsedImport]]:
    parser = _build_parser("python")
    symbols: list[ParsedSymbol] = []
    imports: list[ParsedImport] = []
    lines = source.splitlines()

    if parser is None:
        return _parse_python_ast_fallback(source, file_path)

    source_bytes = source.encode("utf-8", errors="replace")
    tree = parser.parse(source_bytes)
    module_prefix = file_path.rsplit(".", 1)[0].replace("/", ".")

    def visit(node: Node, class_stack: list[str]) -> None:
        node_type = node.type
        if node_type == "class_definition":
            name_node = node.child_by_field_name("name")
            name = _node_text(source_bytes, name_node) if name_node else "AnonymousClass"
            start_line = node.start_point[0] + 1
            end_line = node.end_point[0] + 1
            sig = lines[start_line - 1].strip() if 0 < start_line <= len(lines) else None
            qname = ".".join([module_prefix, *class_stack, name])
            block_text = _node_text(source_bytes, node)
            symbols.append(
                ParsedSymbol(
                    name=name,
                    qualified_name=qname,
                    kind="class",
                    start_line=start_line,
                    end_line=end_line,
                    signature=sig,
                    complexity=_estimate_complexity(block_text),
                )
            )
            for child in node.children:
                visit(child, [*class_stack, name])
            return

        if node_type == "function_definition":
            name_node = node.child_by_field_name("name")
            name = _node_text(source_bytes, name_node) if name_node else "anonymous"
            start_line = node.start_point[0] + 1
            end_line = node.end_point[0] + 1
            sig = lines[start_line - 1].strip() if 0 < start_line <= len(lines) else None
            kind = "method" if class_stack else "function"
            qname = ".".join([module_prefix, *class_stack, name])
            block_text = _node_text(source_bytes, node)
            symbols.append(
                ParsedSymbol(
                    name=name,
                    qualified_name=qname,
                    kind=kind,
                    start_line=start_line,
                    end_line=end_line,
                    signature=sig,
                    complexity=_estimate_complexity(block_text),
                )
            )

        elif node_type == "import_statement":
            stmt_text = _node_text(source_bytes, node).strip()
            line_no = node.start_point[0] + 1
            for part in stmt_text.removeprefix("import ").split(","):
                target = part.strip().split(" as ")[0].strip()
                if target:
                    imports.append(ParsedImport(target=target, symbol_name=None, line_number=line_no))

        elif node_type == "import_from_statement":
            stmt_text = _node_text(source_bytes, node).strip()
            line_no = node.start_point[0] + 1
            match = re.match(r"from\s+([^\s]+)\s+import\s+(.+)", stmt_text)
            if match:
                target = match.group(1).strip()
                imported = match.group(2).strip().split(",")[0].strip().split(" as ")[0].strip()
                imports.append(ParsedImport(target=target, symbol_name=imported, line_number=line_no))

        for child in node.children:
            visit(child, class_stack)

    visit(tree.root_node, [])
    return symbols, imports


def _parse_python_ast_fallback(
    source: str, file_path: str
) -> tuple[list[ParsedSymbol], list[ParsedImport]]:
    symbols: list[ParsedSymbol] = []
    imports: list[ParsedImport] = []
    module_prefix = file_path.rsplit(".", 1)[0].replace("/", ".")
    try:
        tree = ast.parse(source)
    except SyntaxError:
        return symbols, imports

    lines = source.splitlines()
    for node in ast.walk(tree):
        if isinstance(node, ast.ClassDef):
            sig = lines[node.lineno - 1].strip() if node.lineno <= len(lines) else None
            symbols.append(
                ParsedSymbol(
                    name=node.name,
                    qualified_name=f"{module_prefix}.{node.name}",
                    kind="class",
                    start_line=node.lineno,
                    end_line=node.end_lineno or node.lineno,
                    signature=sig,
                    docstring=ast.get_docstring(node),
                )
            )
        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            sig = lines[node.lineno - 1].strip() if node.lineno <= len(lines) else None
            symbols.append(
                ParsedSymbol(
                    name=node.name,
                    qualified_name=f"{module_prefix}.{node.name}",
                    kind="function",
                    start_line=node.lineno,
                    end_line=node.end_lineno or node.lineno,
                    signature=sig,
                    docstring=ast.get_docstring(node),
                )
            )
        elif isinstance(node, ast.Import):
            for alias in node.names:
                imports.append(ParsedImport(target=alias.name, symbol_name=None, line_number=node.lineno))
        elif isinstance(node, ast.ImportFrom) and node.module:
            imports.append(
                ParsedImport(
                    target=node.module,
                    symbol_name=node.names[0].name if node.names else None,
                    line_number=node.lineno,
                )
            )
    return symbols, imports


def _parse_js_ts_with_treesitter(
    source: str, file_path: str, language: str
) -> tuple[list[ParsedSymbol], list[ParsedImport]]:
    parser = _build_parser(language)
    symbols: list[ParsedSymbol] = []
    imports: list[ParsedImport] = []
    lines = source.splitlines()
    if parser is None:
        return symbols, imports

    source_bytes = source.encode("utf-8", errors="replace")
    tree = parser.parse(source_bytes)
    module_prefix = file_path.rsplit(".", 1)[0].replace("/", ".")

    def visit(node: Node, class_stack: list[str]) -> None:
        nt = node.type
        if nt in {"class_declaration", "interface_declaration", "type_alias_declaration"}:
            name_node = node.child_by_field_name("name")
            name = _node_text(source_bytes, name_node) if name_node else "AnonymousType"
            kind = "interface" if "interface" in nt or "type_alias" in nt else "class"
            start_line = node.start_point[0] + 1
            end_line = node.end_point[0] + 1
            sig = lines[start_line - 1].strip() if 0 < start_line <= len(lines) else None
            symbols.append(
                ParsedSymbol(
                    name=name,
                    qualified_name=".".join([module_prefix, *class_stack, name]),
                    kind=kind,
                    start_line=start_line,
                    end_line=end_line,
                    signature=sig,
                    complexity=_estimate_complexity(_node_text(source_bytes, node)),
                )
            )
            for child in node.children:
                visit(child, [*class_stack, name])
            return

        if nt in {"function_declaration", "method_definition"}:
            name_node = node.child_by_field_name("name")
            name = _node_text(source_bytes, name_node) if name_node else "anonymous"
            start_line = node.start_point[0] + 1
            end_line = node.end_point[0] + 1
            sig = lines[start_line - 1].strip() if 0 < start_line <= len(lines) else None
            kind = "method" if nt == "method_definition" or class_stack else "function"
            symbols.append(
                ParsedSymbol(
                    name=name,
                    qualified_name=".".join([module_prefix, *class_stack, name]),
                    kind=kind,
                    start_line=start_line,
                    end_line=end_line,
                    signature=sig,
                    complexity=_estimate_complexity(_node_text(source_bytes, node)),
                )
            )

        elif nt == "variable_declarator":
            name_node = node.child_by_field_name("name")
            value_node = node.child_by_field_name("value")
            if name_node and value_node and value_node.type in {"arrow_function", "function_expression"}:
                name = _node_text(source_bytes, name_node)
                start_line = node.start_point[0] + 1
                end_line = node.end_point[0] + 1
                sig = lines[start_line - 1].strip() if 0 < start_line <= len(lines) else None
                symbols.append(
                    ParsedSymbol(
                        name=name,
                        qualified_name=".".join([module_prefix, name]),
                        kind="function",
                        start_line=start_line,
                        end_line=end_line,
                        signature=sig,
                        complexity=_estimate_complexity(_node_text(source_bytes, value_node)),
                    )
                )

        elif nt == "import_statement":
            stmt_text = _node_text(source_bytes, node)
            match = re.search(r"from\s+['\"]([^'\"]+)['\"]", stmt_text)
            if not match:
                match = re.search(r"import\s+['\"]([^'\"]+)['\"]", stmt_text)
            if match:
                imports.append(
                    ParsedImport(
                        target=match.group(1),
                        symbol_name=None,
                        line_number=node.start_point[0] + 1,
                    )
                )

        for child in node.children:
            visit(child, class_stack)

    visit(tree.root_node, [])
    return symbols, imports


def parse_source_file(file_path: str, content: str) -> ParsedFileResult:
    language = detect_language(file_path)
    lines = content.splitlines()
    line_count = max(1, len(lines))

    if language == "python":
        symbols, imports = _parse_python_with_treesitter(content, file_path)
    elif language in {"javascript", "typescript", "tsx"}:
        symbols, imports = _parse_js_ts_with_treesitter(content, file_path, language)
    else:
        symbols, imports = [], []

    avg_complexity = (
        sum(s.complexity for s in symbols) / len(symbols)
        if symbols
        else float(_estimate_complexity(content))
    )
    return ParsedFileResult(
        language=language,
        line_count=line_count,
        complexity_score=round(avg_complexity, 2),
        symbols=symbols,
        imports=imports,
    )
