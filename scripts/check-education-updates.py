#!/usr/bin/env python3
"""Validate the education updates feed and its official source registry."""
import json
import re
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import unquote, urlparse

ROOT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(".")
FEED = ROOT / "education-updates.json"
SOURCES = ROOT / "education-updates-sources.json"
ALLOWED_CATEGORIES = {"notes", "jobs", "exams", "training", "school"}
REQUIRED_TEXT = ("source",)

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

if not SOURCES.is_file():
    fail("education-updates-sources.json is missing")
try:
    source_config = json.loads(SOURCES.read_text(encoding="utf-8"))
except (OSError, json.JSONDecodeError) as exc:
    fail(f"invalid official source registry ({exc})")

categories = source_config.get("categories", {})
if set(categories) != ALLOWED_CATEGORIES:
    fail("official source registry must define all five education categories")
for category, config in categories.items():
    if not isinstance(config.get("sources"), list) or not config["sources"]:
        fail(f"category {category!r} must have at least one official source")
    for source in config["sources"]:
        parsed = urlparse(source.get("url", ""))
        if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
            fail(f"category {category!r} contains an invalid official source URL")

category_hosts = {category: set() for category in ALLOWED_CATEGORIES}
category_source_names = {
    category: {source.get("name", "").strip() for source in config["sources"]}
    for category, config in categories.items()
}
for source in source_config.get("feeds", []):
    hosts = source.get("allowed_hosts", [])
    homepage = urlparse(source.get("homepage", ""))
    if not hosts or homepage.scheme != "https" or homepage.hostname not in hosts:
        fail("each automatic feed source must use an HTTPS homepage on its explicit host allowlist")
    for category in source.get("categories", []):
        if category not in ALLOWED_CATEGORIES:
            fail(f"automatic feed source declares unsupported category {category!r}")
        category_hosts[category].update(hosts)
        category_source_names[category].add(source.get("name", "").strip())

seen = set()
for index, item in enumerate(payload["items"], start=1):
    prefix = f"item #{index}"
    if not isinstance(item, dict):
        fail(f"{prefix} must be an object")
    for field in ("title_ar", "title_fr", "summary_ar", "summary_fr"):
        if not isinstance(item.get(field, ""), str):
            fail(f'{prefix} field "{field}" must be a string (empty when untranslated)')
    if not (item.get("title_ar", "").strip() or item.get("title_fr", "").strip()):
        fail(f"{prefix} requires a title in at least one language")
    if not (item.get("summary_ar", "").strip() or item.get("summary_fr", "").strip()):
        fail(f"{prefix} requires a summary in at least one language")
    if not isinstance(item.get("source"), str) or not item["source"].strip():
        fail(f'{prefix} requires non-empty string "source"')
    for field in ("summary_ar", "summary_fr"):
        summary = item[field].casefold()
        if any(marker in summary for marker in (
            "spark vibe fornet",
            "هذا النموذج مخصص للأسئلة وطلبات المعلومات والشكايات",
            "ce formulaire est réservé aux questions, demandes d'informations et réclamations",
            "this form is reserved for questions, information requests and complaints",
            "نحن نستخدم ملفات تعريف الارتباط",
            "يتم تحميل هذه الخدمة بشكل افتراضي",
            "مع إمكانية إلغاء الاشتراك",
            "this service is loaded by default",
            "with the option to unsubscribe",
            "يرجى اختيار الخدمات والتطبيقات التابعة لجهات خارجية التي نود استخدامها",
            "please select the third-party services and applications you would like to use",
            "مدير ملفات تعريف الارتباط والموافقة يقوم بتخزين حالة موافقتك داخل المتصفح",
            "cookie consent manager stores your consent state in your browser",
            "تخزين البيانات (مثل ملفات تعريف الارتباط لجلسة المستخدم)",
            "ملفات تعريف الارتباط لجلسة المستخدم",
            "cookies (such as session cookies)",
            "stockage des données (telles que les cookies de session)",
            "ملفات تعريف الارتباط لتحسين تجربتك",
            "we use cookies to improve your experience",
            "cookies to improve your experience",
            "nous utilisons des cookies pour améliorer votre expérience",
        )):
            fail(f'{prefix} contains site-wide contact-form boilerplate in "{field}"')
    generic_titles = {"مذكرات", "إعلانات", "اعلانات", "بلاغات", "actualités", "actualites", "annonces", "communiqués", "communiques"}
    title_text = (item.get("title_ar", "") or item.get("title_fr", "")).casefold().strip(" -–—:")
    path_text = unquote(urlparse(item.get("url", "")).path).rstrip("/").split("/")[-1].casefold()
    if title_text in generic_titles or path_text in generic_titles:
        fail(f"{prefix} points to a generic category page, not a specific announcement")
    category = item.get("category")
    if category not in ALLOWED_CATEGORIES:
        fail(f"{prefix} has unsupported category {category!r}")
    raw_date = item.get("date")
    if not isinstance(raw_date, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", raw_date):
        fail(f'{prefix} date must use YYYY-MM-DD')
    try:
        published_date = date.fromisoformat(raw_date)
    except ValueError:
        fail(f"{prefix} has an invalid calendar date")
    today_utc = datetime.now(timezone.utc).date()
    # Historical records are valid archive entries. Only newly collected items
    # are restricted to 90 days by the collector; the feed validator must not
    # reject older verified records retained for the full archive.
    if published_date > today_utc + timedelta(days=1):
        fail(f"{prefix} publication date is more than one day in the future")
    url = item.get("url")
    if not isinstance(url, str):
        fail(f'{prefix} requires an https "url"')
    parsed = urlparse(url)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
        fail(f"{prefix} URL must be an absolute HTTPS URL")
    if not parsed.path.rstrip("/"):
        fail(f"{prefix} URL must point to a direct announcement page, not a homepage")
    if parsed.hostname not in category_hosts[category]:
        fail(f"{prefix} URL host is not allowlisted for category {category!r}")
    if item["source"].strip() not in category_source_names[category]:
        fail(f"{prefix} source name is not registered for category {category!r}")
    language = item.get("original_language")
    if language is not None and language not in {"ar", "fr"}:
        fail(f"{prefix} original_language must be ar or fr")
    official_links = item.get("official_links", [])
    if not isinstance(official_links, list):
        fail(f"{prefix} official_links must be an array")
    for link_index, link in enumerate(official_links, start=1):
        if not isinstance(link, dict) or not isinstance(link.get("label_ar"), str) or not link["label_ar"].strip():
            fail(f"{prefix} official link #{link_index} requires a non-empty Arabic label")
        link_url = link.get("url", "")
        link_parsed = urlparse(link_url)
        if link_parsed.scheme != "https" or not link_parsed.hostname or link_parsed.username or link_parsed.password:
            fail(f"{prefix} official link #{link_index} must be an absolute HTTPS URL")
        if link_parsed.hostname not in category_hosts[category]:
            fail(f"{prefix} official link #{link_index} host is not allowlisted for category {category!r}")
    verification_status = item.get("verification_status")
    if verification_status not in {"official_link_verified", "manual_official_review"}:
        fail(f"{prefix} is not verified from official announcement content or manual official review")
    identity = (raw_date, url)
    if identity in seen:
        fail(f"{prefix} duplicates another item with the same date and URL")
    seen.add(identity)

print(f"Education updates feed: OK ({len(payload['items'])} item(s); empty feed is allowed)")
