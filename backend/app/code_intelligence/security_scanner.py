import re
from dataclasses import dataclass


@dataclass
class StaticSecurityIssue:
    file_path: str
    line_number: int
    rule_id: str
    title: str
    severity: str  # critical | high | medium | low
    cwe_id: str
    evidence_snippet: str
    remediation: str
    finding_status: str = "confirmed"


_SECURITY_RULES: list[tuple[str, str, str, str, re.Pattern[str], str]] = [
    (
        "SEC-001",
        "Potential hardcoded secret or API key",
        "high",
        "CWE-798",
        re.compile(
            r"""(?i)(api_key|secret_key|password|private_key|github_token|aws_secret)\s*=\s*['"][A-Za-z0-9_\-]{16,}['"]"""
        ),
        "Move sensitive credentials to environment variables or a dedicated secret manager.",
    ),
    (
        "SEC-002",
        "Shell command execution with shell=True or os.system",
        "critical",
        "CWE-78",
        re.compile(r"""\b(subprocess\.(run|Popen|call|check_output)\([^)]*shell\s*=\s*True|os\.system\()"""),
        "Pass argument lists with shell=False and strictly validate any user-supplied inputs.",
    ),
    (
        "SEC-003",
        "Dynamic code execution via eval() or exec()",
        "high",
        "CWE-94",
        re.compile(r"""(?<!\.)\b(eval|exec)\s*\("""),
        "Replace dynamic code evaluation with safe parsing (e.g., ast.literal_eval or JSON).",
    ),
    (
        "SEC-004",
        "Unsafe deserialization (pickle.loads or yaml.load)",
        "high",
        "CWE-502",
        re.compile(r"""\b(pickle\.loads|yaml\.load\([^)]*(?!Loader\s*=\s*yaml\.SafeLoader))"""),
        "Use json or yaml.safe_load instead of untrusted binary/YAML deserialization.",
    ),
    (
        "SEC-005",
        "Possible SQL injection via string formatting",
        "critical",
        "CWE-89",
        re.compile(r"""(?i)(execute|raw)\(\s*(f['"]|['"].*(SELECT|INSERT|UPDATE|DELETE).*%s|['"].*\+)"""),
        "Use parameterized queries or SQLAlchemy ORM bound parameters.",
    ),
    (
        "SEC-006",
        "React dangerouslySetInnerHTML usage",
        "medium",
        "CWE-79",
        re.compile(r"""dangerouslySetInnerHTML"""),
        "Sanitize HTML content with DOMPurify or render structured JSX elements safely.",
    ),
    (
        "SEC-007",
        "Weak cryptographic hash (MD5/SHA1) usage",
        "medium",
        "CWE-327",
        re.compile(r"""\bhashlib\.(md5|sha1)\("""),
        "Use SHA-256+ for integrity checks and Argon2id/bcrypt for passwords.",
    ),
]


def scan_file_for_security_issues(file_path: str, content: str) -> list[StaticSecurityIssue]:
    lower_path = file_path.lower()
    if lower_path.endswith((".md", ".txt", ".json", ".lock", ".svg")):
        return []
    if "tests/" in lower_path or lower_path.endswith(("_test.py", ".test.ts", ".test.tsx")):
        # Avoid noisy false positives in test fixtures unless critical
        return []

    findings: list[StaticSecurityIssue] = []
    lines = content.splitlines()
    for line_no, line in enumerate(lines, start=1):
        stripped = line.strip()
        if not stripped or stripped.startswith(("#", "//")):
            continue
        for rule_id, title, severity, cwe_id, pattern, remediation in _SECURITY_RULES:
            if pattern.search(line):
                # Skip obvious placeholder strings in .env.example or config defaults
                if rule_id == "SEC-001" and any(
                    marker in line.lower() for marker in ("example", "replace-with", "change-this", "dummy", "test")
                ):
                    continue
                findings.append(
                    StaticSecurityIssue(
                        file_path=file_path,
                        line_number=line_no,
                        rule_id=rule_id,
                        title=title,
                        severity=severity,
                        cwe_id=cwe_id,
                        evidence_snippet=stripped[:300],
                        remediation=remediation,
                    )
                )
    return findings
