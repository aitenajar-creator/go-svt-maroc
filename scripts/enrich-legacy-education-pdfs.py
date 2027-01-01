#!/usr/bin/env python3
"""Re-extract real text from archived official PDF announcements.

This pass is deliberately conservative: it only visits legacy PDF records on
allowlisted official hosts, and it updates a summary only when pypdf extracts
substantial document text distinct from the archived title.
"""
import importlib.util
import json
import os
import re
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlparse

try:
    import fitz
except ImportError:
    fitz = None

ROOT = Path(__file__).resolve().parents[1]
COLLECTOR_PATH = ROOT / "scripts" / "collect-education-updates.py"
SPEC = importlib.util.spec_from_file_location("education_updates_collector", COLLECTOR_PATH)
COLLECTOR = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(COLLECTOR)

ARCHIVE = ROOT / "education-updates.json"
MIN_EXTRACTED_CHARS = 100
OCR_MAX_PAGES = 10  # Keep OCR bounded for long or malformed scanned files.
OCR_RENDER_SCALE = 2.0  # Portable rendering for Windows and Linux OCR workers.


def normalized(value):
    return re.sub(r"\s+", " ", (value or "")).strip().casefold()


def allowed_hosts_for(item, config):
    hosts = set()
    for source in config.get("feeds", []):
        if source.get("name") == item.get("source") and item.get("category") in source.get("categories", []):
            hosts.update(source.get("allowed_hosts", []))
    return hosts


def needs_enrichment(item, now=None):
    if not isinstance(item, dict):
        return False
    current = now or datetime.now(timezone.utc)
    if current.tzinfo is None:
        current = current.replace(tzinfo=timezone.utc)
    retry_after = item.get("content_extraction_retry_after")
    if retry_after:
        try:
            retry_at = datetime.fromisoformat(str(retry_after).replace("Z", "+00:00"))
            if retry_at.tzinfo is None:
                retry_at = retry_at.replace(tzinfo=timezone.utc)
            if current < retry_at:
                return False
        except (TypeError, ValueError):
            pass
    url = item.get("url", "")
    parsed = urlparse(url)
    if parsed.scheme != "https" or not parsed.path.casefold().endswith(".pdf"):
        return False
    summary = item.get("summary_ar") or item.get("summary_fr") or ""
    title = item.get("title_ar") or item.get("title_fr") or ""
    return bool(item.get("archive_legacy") or not summary.strip() or normalized(summary) == normalized(title))



def ocr_pdf_text(body):
    """Render scanned PDF pages and recognize Arabic/English text with Tesseract."""
    if fitz is None:
        raise RuntimeError("PyMuPDF is not installed; scanned-PDF OCR is unavailable")
    executable = os.environ.get("GOSVT_TESSERACT_EXE", "")
    tessdata = os.environ.get("GOSVT_TESSDATA_DIR", "")
    if not executable or not Path(executable).is_file():
        raise RuntimeError("Tesseract OCR executable is not configured on this runner")
    if not tessdata or not (Path(tessdata) / "ara.traineddata").is_file():
        raise RuntimeError("Arabic Tesseract language data is not installed")
    document = fitz.open(stream=body, filetype="pdf")
    extracted = []
    total = 0
    with tempfile.TemporaryDirectory(prefix="gosvt-pdf-ocr-") as temporary:
        for page_index, page in enumerate(document):
            if page_index >= OCR_MAX_PAGES or total >= COLLECTOR.PDF_MAX_TEXT:
                break
            pixmap = page.get_pixmap(matrix=fitz.Matrix(OCR_RENDER_SCALE, OCR_RENDER_SCALE), alpha=False)
            image_path = Path(temporary) / ("page-" + str(page_index + 1) + ".png")
            pixmap.save(str(image_path))
            result = subprocess.run(
                [
                    executable, str(image_path), "stdout", "-l", "ara+eng",
                    "--tessdata-dir", tessdata, "--psm", "6",
                ],
                capture_output=True, text=True, encoding="utf-8", errors="replace",
                timeout=60, check=False,
            )
            if result.returncode != 0:
                detail = (result.stderr or "").strip()[:500]
                raise RuntimeError("Tesseract OCR failed: " + detail)
            page_text = (result.stdout or "").strip()
            if page_text:
                extracted.append(page_text)
                total += len(page_text)
    return COLLECTOR.clean(" ".join(extracted), COLLECTOR.PDF_MAX_TEXT)


def enrich_items(items, config, now=None):
    """Mutate only records whose official PDF yields substantial extractable text."""
    now = now or datetime.now(timezone.utc)
    changed = 0
    attempted = 0
    for item in items:
        if not needs_enrichment(item, now):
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
            extraction_method = "pypdf"
            if len(summary) < MIN_EXTRACTED_CHARS:
                print("INFO legacy PDF has no text layer; attempting Arabic/English OCR: " + item["url"])
                summary = ocr_pdf_text(body).strip()
                extraction_method = "tesseract_ocr"
            if len(summary) < MIN_EXTRACTED_CHARS:
                item["content_extraction_status"] = "ocr_attempted_no_text"
                item["content_extraction_retry_after"] = (now + timedelta(days=7)).astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
                print("WARN legacy PDF OCR returned no substantial text; archive record left unchanged: " + item["url"])
                continue
            if normalized(summary) == normalized(title):
                print("WARN legacy PDF extraction returned only the title; archive record left unchanged: " + item["url"])
                continue
            language = item.get("original_language") or ("ar" if COLLECTOR.ARABIC_RE.search(summary) else "fr")
            if language == "ar":
                item["document_text_ar"] = summary
                item["document_text_fr"] = ""
                item["summary_ar"] = summary[:1800]
                item["summary_fr"] = ""
            else:
                item["document_text_fr"] = summary
                item["document_text_ar"] = ""
                item["summary_fr"] = summary[:1800]
                item["summary_ar"] = ""
            item["archive_legacy"] = False
            item.pop("verification_note_ar", None)
            item["content_extraction_status"] = "text_extracted"
            item["content_extracted_at"] = now.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
            item["content_extraction_method"] = extraction_method
            item.pop("content_extraction_retry_after", None)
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
