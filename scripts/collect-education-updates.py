#!/usr/bin/env python3
"""Fetch recent items from RSS/Atom feeds published by explicitly allowlisted Moroccan public portals.

The collector never crawls arbitrary links. It discovers feed URLs from the official
homepage's RSS/Atom declarations and accepts entries only from the same allowlisted host.
If no trustworthy feed is exposed, it leaves the existing feed untouched.
"""
import email.utils
import html
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REGISTRY = ROOT / "education-updates-sources.json"
OUTPUT = ROOT / "education-updates.json"
MAX_AGE_DAYS = 60
MAX_ITEMS_PER_SOURCE = 80
USER_AGENT = "GOSVTMaroc-EducationUpdatesBot/1.0 (+https://gosvtmaroc.com/)"
ARABIC_RE = re.compile(r"[\u0600-\u06ff]")
TAG_RE = re.compile(r"<[^>]+>")
SPACE_RE = re.compile(r"\s+")

KEYWORDS = {
    "notes": ("مذكرة", "مذكرات", "بلاغ", "بلاغات", "note", "notes", "communiqué", "communiques"),
    "jobs": ("مباراة", "مباريات", "توظيف", "توظيف", "concours", "recrutement", "emploi"),
    "exams": ("امتحان", "امتحانات", "باكالوريا", "بكالوريا", "examen", "examens", "épreuve", "épreuves"),
    "training": ("تكوين", "تكوين مستمر", "formation", "formations", "formation continue"),
    "school": ("الحياة المدرسية", "مدرسية", "مدرسية", "vie scolaire", "scolaire", "école"),
}

def clean(value):
    value = html.unescape(TAG_RE.sub(" ", value or ""))
    return SPACE_RE.sub(" ", value).strip()[:1200]

def get(url, allowed_hosts):
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme != "https" or parsed.hostname not in allowed_hosts or parsed.username or parsed.password:
        raise ValueError("URL is outside the configured HTTPS source host allowlist")
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml, text/html"})
    with urllib.request.urlopen(request, timeout=25) as response:
        final = urllib.parse.urlparse(response.geturl())
        if final.scheme != "https" or final.hostname not in allowed_hosts:
            raise ValueError("Source redirected outside its allowlist")
        return response.read(3_000_000), response.headers.get_content_type()

def discover_feeds(homepage, hosts):
    body, _ = get(homepage, hosts)
    text = body.decode("utf-8", errors="replace")
    links = re.findall(r'<link\b[^>]*>', text, flags=re.I)
    found = []
    for tag in links:
        rel = re.search(r'rel=["\']([^"\']+)["\']', tag, re.I)
        typ = re.search(r'type=["\']([^"\']+)["\']', tag, re.I)
        href = re.search(r'href=["\']([^"\']+)["\']', tag, re.I)
        if not (rel and typ and href):
            continue
        if "alternate" not in rel.group(1).lower() or not any(x in typ.group(1).lower() for x in ("rss", "atom", "xml")):
            continue
        url = urllib.parse.urljoin(homepage, html.unescape(href.group(1)))
        parsed = urllib.parse.urlparse(url)
        if parsed.scheme == "https" and parsed.hostname in hosts:
            found.append(url)
    return list(dict.fromkeys(found))[:5]

def parse_date(value):
    if not value:
        return None
    try:
        try:
            result = email.utils.parsedate_to_datetime(value)
        except (TypeError, ValueError, OverflowError):
            result = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if result.tzinfo is None:
            result = result.replace(tzinfo=timezone.utc)
        return result.astimezone(timezone.utc)
    except (TypeError, ValueError, OverflowError):
        return None

def local_name(tag):
    return tag.rsplit("}", 1)[-1].lower()

def extract_entries(xml_bytes):
    root = ET.fromstring(xml_bytes)
    entries = []
    for node in root.iter():
        if local_name(node.tag) not in ("item", "entry"):
            continue
        fields = {}
        for child in list(node):
            name = local_name(child.tag)
            if name in ("title", "description", "summary", "content", "pubdate", "published", "updated", "link", "guid"):
                if name == "link" and child.attrib.get("href"):
                    fields[name] = child.attrib["href"]
                elif child.text and name not in fields:
                    fields[name] = child.text
        title = clean(fields.get("title", ""))
        summary = clean(fields.get("description") or fields.get("summary") or fields.get("content") or "")
        link = fields.get("link") or fields.get("guid") or ""
        published = parse_date(fields.get("pubdate") or fields.get("published") or fields.get("updated"))
        if title and summary and link and published:
            entries.append((title, summary, link, published))
    return entries[:MAX_ITEMS_PER_SOURCE]

def category_for(title, summary, allowed):
    text = (title + " " + summary).casefold()
    for category in allowed:
        if any(keyword.casefold() in text for keyword in KEYWORDS[category]):
            return category
    return None

def main():
    config = json.loads(REGISTRY.read_text(encoding="utf-8"))
    current = json.loads(OUTPUT.read_text(encoding="utf-8")) if OUTPUT.exists() else {"items": []}
    items = current.get("items", [])
    seen = {(x.get("date"), x.get("url")) for x in items if isinstance(x, dict)}
    now = datetime.now(timezone.utc)
    added = 0
    for source in config["feeds"]:
        hosts = set(source["allowed_hosts"])
        try:
            feeds = discover_feeds(source["homepage"], hosts)
        except (OSError, ValueError, urllib.error.URLError, TimeoutError) as exc:
            print(f"SKIP {source['name']}: cannot inspect official homepage: {exc}")
            continue
        if not feeds:
            print(f"NO RSS/Atom feed declared by {source['homepage']}; no scraping fallback used")
            continue
        for feed_url in feeds:
            try:
                xml_bytes, _ = get(feed_url, hosts)
                entries = extract_entries(xml_bytes)
            except (OSError, ValueError, ET.ParseError, urllib.error.URLError, TimeoutError) as exc:
                print(f"SKIP feed {feed_url}: {exc}")
                continue
            for title, summary, raw_url, published in entries:
                if published > now + timedelta(days=1) or published < now - timedelta(days=MAX_AGE_DAYS):
                    continue
                url = urllib.parse.urljoin(feed_url, raw_url)
                parsed = urllib.parse.urlparse(url)
                if parsed.scheme != "https" or parsed.hostname not in hosts or parsed.username or parsed.password:
                    continue
                category = category_for(title, summary, source["categories"])
                if not category:
                    continue
                date = published.date().isoformat()
                if (date, url) in seen:
                    continue
                language = "ar" if ARABIC_RE.search(title + summary) else "fr"
                # Keep the publisher's original wording; do not invent a translation.
                items.append({
                    "title_ar": title, "title_fr": title,
                    "summary_ar": summary, "summary_fr": summary,
                    "source": source["name"], "category": category,
                    "date": date, "url": url, "original_language": language
                })
                seen.add((date, url))
                added += 1
    items.sort(key=lambda item: (item.get("date", ""), item.get("url", "")), reverse=True)
    # Retain a bounded history to keep the static feed small and fast.
    payload = {"items": items[:250]}
    OUTPUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Education updates collector: added {added}; total retained {len(payload['items'])}")

if __name__ == "__main__":
    main()
