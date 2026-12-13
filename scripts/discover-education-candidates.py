#!/usr/bin/env python3
"""Discover education-sector notices from Alwadifa RSS into a review-only inbox.

Alwadifa is a discovery index, never an authoritative publisher. This script
never writes to education-updates.json and never turns discovery links into
public announcement links. It extracts only HTTPS links on official hosts
already allowlisted in education-updates-sources.json for human verification.
"""
import email.utils
import html
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REGISTRY = ROOT / "education-updates-sources.json"
OUTPUT = ROOT / "education-updates-candidates.json"
DISCOVERY_RSS = "https://alwadifa-maroc.com/rss"
DISCOVERY_HOSTS = {"alwadifa-maroc.com", "www.alwadifa-maroc.com"}
USER_AGENT = "GOSVTMaroc-EducationDiscovery/1.0 (+https://gosvtmaroc.com/)"
REQUEST_TIMEOUT = 18
MAX_BYTES = 3_000_000
MAX_RSS_ITEMS = 100
MAX_DETAIL_PAGES = 30
MAX_CANDIDATE_AGE_DAYS = 120
MAX_RETAINED_CANDIDATES = 300

# Explicit institution and role signals. General words such as "concours",
# "professeur" or "formation" alone are intentionally insufficient.
EDUCATION_SIGNALS = (
    "وزارة التربية الوطنية",
    "التربية الوطنية والتعليم الأولي",
    "أطر التدريس",
    "تأهيل أطر التدريس",
    "المراكز الجهوية لمهن التربية والتكوين",
    "مركز جهوي لمهن التربية والتكوين",
    "مهن التربية والتكوين",
    "الأطر المختصة",
    "المختصين التربويين",
    "المختصين الاجتماعيين",
    "مختصي الاقتصاد والإدارة",
    "مؤسسة محمد السادس للنهوض بالأعمال الاجتماعية للتربية والتكوين",
    "مؤسسة محمد السادس للنهوض بالأعمال الاجتماعية",
    "مكتب التكوين المهني وإنعاش الشغل",
    "مكتب التكوين المهني",
    "مكونين",
    "مكوّنين",
    "مكون منشط",
    "مكون",
    "مدرسة تكوين",
    "مراكز تكوين الأطر",
    "مركز تكوين مفتشي التعليم",
    "التكوين المستمر للأطر التربوية",
    "المعاهد التربوية",
    "formateur",
    "formateurs",
    "ofppt",
    "formation professionnelle",
    "centres régionaux des métiers de l'éducation",
)

BOILERPLATE = (
    "بوابة الوظيفة",
    "إعلانات التوظيف بالمغرب",
)


def clean_text(value, limit=2000):
    value = html.unescape(re.sub(r"<[^>]+>", " ", value or ""))
    return re.sub(r"\s+", " ", value).strip()[:limit]


def is_https_host(url, allowed_hosts):
    try:
        parsed = urllib.parse.urlparse(url)
        return (
            parsed.scheme == "https"
            and parsed.hostname in allowed_hosts
            and not parsed.username
            and not parsed.password
            and parsed.port in (None, 443)
        )
    except ValueError:
        return False


def bounded_get(url, allowed_hosts, timeout=REQUEST_TIMEOUT):
    if not is_https_host(url, allowed_hosts):
        raise ValueError(f"URL is outside the HTTPS host allowlist: {url}")
    request = urllib.request.Request(url, headers={
        "User-Agent": USER_AGENT,
        "Accept": "application/rss+xml, application/xml, text/xml, text/html",
    })
    with urllib.request.urlopen(request, timeout=timeout) as response:
        final_url = response.geturl()
        if not is_https_host(final_url, allowed_hosts):
            raise ValueError("Redirect left the configured host allowlist")
        body = response.read(MAX_BYTES + 1)
        if len(body) > MAX_BYTES:
            raise ValueError("Response exceeded the configured byte limit")
        return body, response.headers.get_content_type(), final_url


def parse_publication_date(value):
    if not value:
        return None
    try:
        parsed = email.utils.parsedate_to_datetime(value.strip())
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
        return parsed.astimezone(timezone.utc)
    except (TypeError, ValueError, OverflowError):
        try:
            parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
            if parsed.tzinfo is None:
                parsed = parsed.replace(tzinfo=timezone.utc)
            return parsed.astimezone(timezone.utc)
        except (TypeError, ValueError, OverflowError):
            return None


def local_name(tag):
    return tag.rsplit("}", 1)[-1].lower()


def parse_rss_items(body):
    root = ET.fromstring(body)
    items = []
    for node in root.iter():
        if local_name(node.tag) != "item":
            continue
        fields = {}
        for child in node:
            name = local_name(child.tag)
            if name in {"title", "link", "description", "pubdate", "guid"}:
                fields[name] = "".join(child.itertext()).strip()
        title = clean_text(fields.get("title", ""), 500)
        link = fields.get("link") or fields.get("guid", "")
        summary = clean_text(fields.get("description", ""), 1600)
        published = parse_publication_date(fields.get("pubdate", ""))
        if title and link and published:
            items.append({
                "title": title,
                "summary": summary,
                "url": link.strip(),
                "published": published,
            })
    return items[:MAX_RSS_ITEMS]


def is_education_candidate(title, summary=""):
    text = (title + " " + summary).casefold()
    if any(marker.casefold() in text for marker in BOILERPLATE):
        return False
    return any(marker.casefold() in text for marker in EDUCATION_SIGNALS)


class AnchorCollector(HTMLParser):
    """Collect anchor text and hrefs without interpreting page scripts."""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.links = []
        self.current_href = None
        self.current_text = []

    def handle_starttag(self, tag, attrs):
        if tag.lower() == "a":
            attrs = dict(attrs)
            href = attrs.get("href")
            if href:
                self.current_href = href.strip()
                self.current_text = []

    def handle_data(self, data):
        if self.current_href is not None and data:
            self.current_text.append(data)

    def handle_endtag(self, tag):
        if tag.lower() == "a" and self.current_href is not None:
            label = clean_text(" ".join(self.current_text), 300)
            self.links.append((label, self.current_href))
            self.current_href = None
            self.current_text = []


def official_hosts_from_registry(config):
    hosts = set()
    for source in config.get("feeds", []):
        hosts.update(source.get("allowed_hosts", []))
    return hosts


def extract_official_links(detail_html, detail_url, official_hosts):
    parser = AnchorCollector()
    parser.feed(detail_html.decode("utf-8", errors="replace"))
    found = []
    seen = set()
    for label, href in parser.links:
        absolute = urllib.parse.urljoin(detail_url, html.unescape(href))
        if not is_https_host(absolute, official_hosts):
            continue
        parsed = urllib.parse.urlparse(absolute)
        if parsed.path in ("", "/"):
            continue
        canonical = urllib.parse.urlunparse(parsed._replace(fragment=""))
        if canonical in seen:
            continue
        seen.add(canonical)
        found.append({
            "label_ar": label or "رابط رسمي يحتاج إلى مراجعة",
            "url": canonical,
        })
    return found[:40]


def candidate_id(discovery_url):
    match = re.search(r"/id/(\d+)", urllib.parse.urlparse(discovery_url).path)
    return "alwadifa-" + match.group(1) if match else discovery_url


def discover_candidates(existing=None, config=None, now=None, fetch=bounded_get):
    now = now or datetime.now(timezone.utc)
    existing = existing or {"items": []}
    config = config or json.loads(REGISTRY.read_text(encoding="utf-8"))
    official_hosts = official_hosts_from_registry(config)

    rss_body, _, rss_url = fetch(DISCOVERY_RSS, DISCOVERY_HOSTS)
    discovered = parse_rss_items(rss_body)
    discovered = [
        item for item in discovered
        if is_education_candidate(item["title"], item["summary"])
        and is_https_host(item["url"], DISCOVERY_HOSTS)
        and now - timedelta(days=MAX_CANDIDATE_AGE_DAYS) <= item["published"] <= now + timedelta(days=1)
    ]

    old_by_url = {
        item.get("discovery_url"): item
        for item in existing.get("items", [])
        if isinstance(item, dict) and item.get("discovery_url")
    }
    result = dict(old_by_url)
    detail_count = 0

    for item in discovered:
        discovery_url = item["url"]
        key = discovery_url
        previous = result.get(key, {})
        official_links = previous.get("official_links", [])
        fetch_status = previous.get("discovery_detail_status", "not_fetched")

        # Revisit pages without extracted official links on later runs, but cap
        # requests so a large RSS feed cannot exhaust the scheduled job.
        if (not official_links or fetch_status != "fetched") and detail_count < MAX_DETAIL_PAGES:
            detail_count += 1
            try:
                detail_body, _, final_detail_url = fetch(discovery_url, DISCOVERY_HOSTS)
                official_links = extract_official_links(detail_body, final_detail_url, official_hosts)
                fetch_status = "fetched"
            except Exception as exc:
                fetch_status = "fetch_failed"
                print(f"WARN discovery detail unavailable: {discovery_url}: {type(exc).__name__}: {exc}")

        candidate = {
            "candidate_id": candidate_id(discovery_url),
            "title_ar": item["title"],
            "summary_ar": item["summary"],
            "date": item["published"].date().isoformat(),
            "discovery_source": discovery_url,
            "discovery_feed": rss_url,
            "official_links": official_links,
            "discovery_detail_status": fetch_status,
            "review_status": previous.get("review_status", "pending_review"),
            "review_notes": previous.get("review_notes", ""),
            "reviewed_at": previous.get("reviewed_at"),
            "last_seen_at": now.isoformat(timespec="seconds"),
            "verification_status": "pending_manual_verification",
            "verification_note_ar": (
                "عنصر مرصود من موجز RSS؛ روابط المؤسسة الرسمية المستخرجة تحتاج إلى فتح وفحص يدوي. "
                "هذا السجل داخلي للمراجعة ولا يُنشر تلقائياً في صفحة المستجدات."
                if official_links else
                "تعذر استخراج رابط رسمي من صفحة الرصد؛ لا تعتمد هذا العنصر للنشر قبل العثور على وثيقة المؤسسة الأصلية."
            ),
        }
        # Preserve explicit editorial decisions made by a reviewer.
        for field in ("approved_public_url", "approved_summary_ar", "review_notes", "reviewed_at", "review_status"):
            if field in previous:
                candidate[field] = previous[field]
        result[key] = candidate

    cutoff = (now - timedelta(days=MAX_CANDIDATE_AGE_DAYS)).date().isoformat()
    retained = [item for item in result.values() if item.get("date", "") >= cutoff]
    retained.sort(key=lambda item: (item.get("date", ""), item.get("candidate_id", "")), reverse=True)
    return {
        "updated_at": now.isoformat(timespec="seconds"),
        "discovery_source": DISCOVERY_RSS,
        "items": retained[:MAX_RETAINED_CANDIDATES],
    }


def main():
    config = json.loads(REGISTRY.read_text(encoding="utf-8"))
    existing = json.loads(OUTPUT.read_text(encoding="utf-8")) if OUTPUT.exists() else {"items": []}
    payload = discover_candidates(existing=existing, config=config)
    OUTPUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    pending = sum(1 for item in payload["items"] if item.get("review_status") == "pending_review")
    with_links = sum(1 for item in payload["items"] if item.get("official_links"))
    print(f"Education discovery inbox: {len(payload['items'])} candidates; {pending} pending review; {with_links} with official-host links extracted")


if __name__ == "__main__":
    main()
