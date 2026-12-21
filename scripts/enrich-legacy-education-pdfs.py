#!/usr/bin/env python3
"""Re-extract real text from archived official PDF announcements.

This pass is deliberately conservative: it only visits legacy PDF records on
allowlisted official hosts, and it updates a summary only when pypdf extracts
substantial document text distinct from the archived title.
"""
import importlib.util
import json
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
COLLECTOR_PATH = ROOT / "scripts" / "collect-education-updates.py"
SPEC = importlib.util.spec_from_file_location("education_updates_collector", COLLECTOR_PATH)
COLLECTOR = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(COLLECTOR)

ARCHIVE = ROOT / "education-updates.json"
MIN_EXTRACTED_CHARS = 100


def normalized(value):
    return re.sub(r"\s+", " ", (value or "")).strip().casefold()


def allowed_hosts_for(item, config):
    hosts = set()
    for source in config.get("feeds", []):
        if source.get("name") == item.get("source") and item.get("category") in source.get("categories", []):
            hosts.update(source.get("allowed_hosts", []))
    return hosts


def needs_enrichment(item):
    if not isinstance(item, dict):
        return False
    url = item.get("url", "")
    parsed = urlparse(url)
    if parsed.scheme != "https" or not parsed.path.casefold().endswith(".pdf"):
        return False
    summary = item.get("summary_ar") or item.get("summary_fr") or ""
    title = item.get("title_ar") or item.get("title_fr") or ""
    return bool(item.get("archive_legacy") or not summary.strip() or normalized(summary) == normalized(title))


def enrich_items(items, config, now=None):
    """Mutate only records whose official PDF yields substantial extractable text."""
    now = now or datetime.now(timezone.utc)
    changed = 0
    attempted = 0
    for item in items:
        if not needs_enrichment(item):
            continue
        hosts = allowed_hosts_for(item, config)
        parsed = urlparse(item.get("url", ""))
        if not hosts or parsed.hostname not in hosts:
            print("WARN legacy PDF skipped: source host is not allowlisted: " + item.get("url", ""))
            continue
        attempted += 1
        try:
            body, content_type, final_url = COLLECTOR.get(
                item["url"], hosts,
                deadline=time.monotonic() + COLLECTOR.REQUEST_TIMEOUT * 2,
                max_attempts=2,
            )
            final = urlparse(final_url)
            if final.scheme != "https" or final.hostname not in hosts:
                raise ValueError("PDF redirected outside the registered official hosts")
            if "pdf" not in (content_type or "").casefold() and not body.lstrip().startswith(b"%PDF-"):
                raise ValueError("official URL did not return a PDF document")
            extracted_title, extracted_summary, _, _ = COLLECTOR.pdf_metadata(
                body, final_url, item.get("title_ar") or item.get("title_fr") or ""
            )
            title = item.get("title_ar") or item.get("title_fr") or extracted_title
            summary = (extracted_summary or "").strip()
            if len(summary) < MIN_EXTRACTED_CHARS:
                print("WARN legacy PDF has no substantial extractable text; archive record left unchanged: " + item["url"])
                continue
            if normalized(summary) == normalized(title):
                print("WARN legacy PDF extraction returned only the title; archive record left unchanged: " + item["url"])
                continue
            language = item.get("original_language") or ("ar" if COLLECTOR.ARABIC_RE.search(summary) else "fr")
            if language == "ar":
                item["summary_ar"] = summary
                item["summary_fr"] = ""
            else:
                item["summary_fr"] = summary
                item["summary_ar"] = ""
            item["archive_legacy"] = False
            item.pop("verification_note_ar", None)
            item["content_extraction_status"] = "text_extracted"
            item["content_extracted_at"] = now.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
            item["content_extraction_method"] = "pypdf"
            changed += 1
            print("EXTRACTED official PDF text: " + item["url"] + " (" + str(len(summary)) + " characters)")
        except Exception as exc:
            print("WARN legacy PDF extraction failed; archive record preserved: "
                  + item.get("url", "") + ": " + type(exc).__name__ + ": " + str(exc))
    print("LEGACY_PDF_ENRICHMENT " + json.dumps({
        "attempted": attempted, "updated": changed, "retained_without_text": attempted - changed
    }, ensure_ascii=False, sort_keys=True))
    return changed


def main():
    if not ARCHIVE.is_file():
        raise SystemExit("education-updates.json is missing")
    if COLLECTOR.PdfReader is None:
        raise SystemExit("pypdf is required for legacy PDF text extraction")
    config = json.loads((ROOT / "education-updates-sources.json").read_text(encoding="utf-8"))
    payload = json.loads(ARCHIVE.read_text(encoding="utf-8"))
    items = payload.get("items", [])
    changed = enrich_items(items, config)
    if changed:
        ARCHIVE.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("Legacy PDF enrichment: " + ("archive updated" if changed else "no extractable legacy PDF text found"))


if __name__ == "__main__":
    main()
