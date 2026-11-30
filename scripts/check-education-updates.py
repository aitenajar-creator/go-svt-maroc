#!/usr/bin/env python3
"""Validate the bilingual education updates feed without requiring live news entries."""
import json
import re
import sys
from datetime import date
from pathlib import Path
from urllib.parse import urlparse\n\nSOURCES = ROOT / "education-updates-sources.json"

ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(".")
FEED = ROOT / "education-updates.json"
ALLOWED_CATEGORIES = {"notes", "jobs", "exams", "training", "school"}
REQUIRED_TEXT = ("title_ar", "title_fr", "summary_ar", "summary_fr", "source")

def fail(message):
    print(f"Education updates feed: ERROR: {message}", file=sys.stderr)
    raise SystemExit(1)

if not FEED.is_file():
    fail("education-updates.json is missing")

try:
    payload = json.loads(FEED.read_text(encoding="utf-8"))
except (OSError, json.JSONDecodeError) as exc:
    fail(f"invalid JSON ({exc})")

if not isinstance(payload, dict) or not isinstance(payload.get("items"), list):
    fail('top-level object must contain an "items" array')

seen = set()
for index, item in enumerate(payload["items"], start=1):
    prefix = f"item #{index}"
    if not isinstance(item, dict):
        fail(f"{prefix} must be an object")
    for field in REQUIRED_TEXT:
        if not isinstance(item.get(field), str) or not item[field].strip():
            fail(f'{prefix} requires non-empty string "{field}"')
    category = item.get("category")
    if category not in ALLOWED_CATEGORIES:
        fail(f"{prefix} has unsupported category {category!r}")
    raw_date = item.get("date")
    if not isinstance(raw_date, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", raw_date):
        fail(f'{prefix} date must use YYYY-MM-DD')
    try:
        date.fromisoformat(raw_date)
    except ValueError:
        fail(f"{prefix} has an invalid calendar date")
    url = item.get("url")
    if not isinstance(url, str):
        fail(f'{prefix} requires an https "url"')
    parsed = urlparse(url)
    if parsed.scheme != "https" or not parsed.netloc or parsed.username or parsed.password:
        fail(f"{prefix} URL must be an absolute HTTPS URL")
    language = item.get("original_language")\n    if language is not None and language not in {"ar", "fr"}:\n        fail(f"{prefix} original_language must be ar or fr")\n    identity = (raw_date, url)
    if identity in seen:
        fail(f"{prefix} duplicates another item with the same date and URL")
    seen.add(identity)

print(f"Education updates feed: OK ({len(payload['items'])} item(s); empty feed is allowed)")
