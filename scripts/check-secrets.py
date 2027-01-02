#!/usr/bin/env python3
"""Reject high-confidence secrets in tracked files.

Only unambiguous patterns are flagged, so publishable client keys
(``sb_publishable_...`` and anon-role JWTs) pass while credentials that
must never be committed fail:

- Supabase secret keys (``sb_secret_...``) and JWTs whose decoded
  ``role`` claim is ``service_role``
- PEM private-key headers
- AWS access-key ids, GitHub tokens, and long ``sk-`` API keys

Findings report file/line/pattern only — matched values are never
printed. The scan covers tracked files (``git ls-files``) when git
metadata is present and falls back to a filtered tree walk otherwise.
"""
import base64
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# Patterns are written so this file does not match itself: every literal
# prefix is immediately followed by a regex character class or a quote.
PATTERNS = [
    ("supabase-secret-key", re.compile(r"sb_secret_[A-Za-z0-9_-]{20,}")),
    ("pem-private-key", re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----")),
    ("aws-access-key-id", re.compile(r"AKIA[0-9A-Z]{16}")),
    ("github-token", re.compile(r"(?:ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})")),
    ("sk-api-key", re.compile(r"\bsk-(?:proj-)?[A-Za-z0-9]{20,}")),
]
JWT_RE = re.compile(r"eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+")

SKIP_EXTENSIONS = {
    ".pdf", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".svgz",
    ".woff", ".woff2", ".ttf", ".otf", ".zip", ".gz", ".tgz", ".7z",
    ".mp3", ".mp4", ".wav", ".docx", ".xlsx", ".pptx", ".bin",
}
SKIP_DIRS = {".git", "node_modules", "_site", "dist", "build", ".next", ".turbo"}
MAX_BYTES = 3_000_000


def jwt_role(token):
    """Return the decoded JWT ``role`` claim, or None when unparsable."""
    try:
        segment = token.split(".")[1]
        segment += "=" * (-len(segment) % 4)
        payload = json.loads(base64.urlsafe_b64decode(segment))
    except Exception:
        return None
    return payload.get("role") if isinstance(payload, dict) else None


def scan_text(text, relpath):
    """Return findings (file/line/pattern) for one text — values excluded."""
    findings = []
    for pattern_name, regex in PATTERNS:
        for match in regex.finditer(text):
            findings.append({
                "file": relpath,
                "line": text.count("\n", 0, match.start()) + 1,
                "pattern": pattern_name,
            })
    for match in JWT_RE.finditer(text):
        if jwt_role(match.group(0)) == "service_role":
            findings.append({
                "file": relpath,
                "line": text.count("\n", 0, match.start()) + 1,
                "pattern": "jwt-service-role",
            })
    return findings


def tracked_files(root):
    try:
        out = subprocess.check_output(
            ["git", "-C", str(root), "ls-files", "-z"],
            stderr=subprocess.DEVNULL, timeout=120,
        )
        return [name.decode("utf-8", "surrogateescape")
                for name in out.split(b"\0") if name]
    except Exception:
        return None


def collect_files(root):
    names = tracked_files(root)
    if names is not None:
        return [root / name for name in names]
    found = []
    for path in sorted(root.rglob("*")):
        if path.is_file() and not any(part in SKIP_DIRS for part in path.parts):
            found.append(path)
    return found


def scan_root(root):
    findings = []
    scanned = 0
    for path in collect_files(root):
        if path.suffix.lower() in SKIP_EXTENSIONS:
            continue
        try:
            if path.stat().st_size > MAX_BYTES:
                continue
            text = path.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        scanned += 1
        try:
            relpath = str(path.relative_to(root))
        except ValueError:
            relpath = str(path)
        findings.extend(scan_text(text, relpath))
    return findings, scanned


def main(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    root = Path(argv[0]).resolve() if argv else ROOT
    findings, scanned = scan_root(root)
    if findings:
        for finding in findings:
            print(f"{finding['file']}:{finding['line']}: {finding['pattern']}", file=sys.stderr)
        print(f"FAIL: {len(findings)} likely secret(s) in tracked files.", file=sys.stderr)
        return 1
    print(f"OK: no high-confidence secrets in {scanned} tracked files.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
