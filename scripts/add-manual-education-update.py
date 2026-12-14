#!/usr/bin/env python3
"""Append one manually reviewed announcement from an allowlisted official source."""
import importlib.util
import json
import os
import re
import sys
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import urlparse, urlunparse

ROOT = Path(__file__).resolve().parents[1]
FEED = ROOT / "education-updates.json"
REGISTRY = ROOT / "education-updates-sources.json"
ARABIC_RE = re.compile(r"[\u0600-\u06ff]")

spec = importlib.util.spec_from_file_location(
    "education_collector", ROOT / "scripts" / "collect-education-updates.py"
)
collector = importlib.util.module_from_spec(spec)
spec.loader.exec_module(collector)


def canonical_notice_url(url):
    """Normalize harmless URL differences for duplicate detection."""
    parsed = urlparse(url.strip())
    host = (parsed.hostname or "").lower()
    port = parsed.port
    netloc = host if not port or port == 443 else f"{host}:{port}"
    path = parsed.path.rstrip("/") or "/"
    return urlunparse((parsed.scheme.lower(), netloc, path, "", parsed.query, ""))


def required(name):
    value = os.environ.get(name, "").strip()
    if not value:
        raise ValueError(f"Missing required input: {name}")
    return value


def main():
    category = required("CATEGORY")
    title_ar = os.environ.get("TITLE_AR", "").strip()
    title_fr = os.environ.get("TITLE_FR", "").strip()
    summary_ar = os.environ.get("SUMMARY_AR", "").strip()
    summary_fr = os.environ.get("SUMMARY_FR", "").strip()
    raw_date = required("PUBLISHED_DATE")
    url = required("OFFICIAL_URL")

    config = json.loads(REGISTRY.read_text(encoding="utf-8"))
    if category not in config.get("categories", {}):
        raise ValueError("Unsupported education category")
    if not (title_ar or title_fr) or not (summary_ar or summary_fr):
        raise ValueError("Provide at least one title and one summary (Arabic or French)")
    if len(title_ar) > 500 or len(title_fr) > 500 or len(summary_ar) > 1800 or len(summary_fr) > 1800:
        raise ValueError("Title or summary exceeds the allowed length")
    if any(collector.is_boilerplate_summary(s) for s in (summary_ar, summary_fr)):
        raise ValueError("A generic contact-form text cannot be published as an announcement")

    published = date.fromisoformat(raw_date)
    today = date.today()
    if published < today - timedelta(days=90) or published > today + timedelta(days=1):
        raise ValueError("Publication date must be within the last 90 days and not in the future")

    parsed = urlparse(url)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
        raise ValueError("The announcement URL must be an absolute HTTPS URL")
    if parsed.path.rstrip("/") == "":
        raise ValueError("Use the direct announcement page, not the source homepage")

    matching_sources = [
        source for source in config.get("feeds", [])
        if category in source.get("categories", [])
    ]
    allowed_hosts = {
        host for source in matching_sources for host in source.get("allowed_hosts", [])
    }
    if parsed.hostname not in allowed_hosts:
        raise ValueError("URL host is not allowlisted for this category in education-updates-sources.json")

    title = title_ar or title_fr
    summary = summary_ar or summary_fr
    if category == "jobs" and not collector.is_relevant_candidate(title, summary, "jobs"):
        raise ValueError("This vacancy does not contain verified Moroccan school-sector context")

    payload = json.loads(FEED.read_text(encoding="utf-8")) if FEED.exists() else {"items": []}
    candidate_url = canonical_notice_url(url)
    if any(
        canonical_notice_url(item.get("url", "")) == candidate_url
        for item in payload.get("items", [])
        if item.get("url")
    ):
        raise ValueError("This official announcement is already present in the feed (URL duplicate)")

    source_name = matching_sources[0]["name"] if matching_sources else "مصدر رسمي"
    payload.setdefault("items", []).append({
        "title_ar": title_ar,
        "title_fr": title_fr,
        "summary_ar": summary_ar,
        "summary_fr": summary_fr,
        "source": source_name,
        "category": category,
        "date": published.isoformat(),
        "url": url,
        "original_language": "ar" if ARABIC_RE.search(title) else "fr",
        "verification_status": "manual_official_review"
    })
    payload["items"].sort(key=lambda item: (item.get("date", ""), item.get("url", "")), reverse=True)
    payload["items"] = payload["items"][:250]
    FEED.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Added one manually reviewed {category} announcement from {source_name}")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"Manual education announcement rejected: {exc}", file=sys.stderr)
        raise SystemExit(1)
