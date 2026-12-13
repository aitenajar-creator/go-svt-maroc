#!/usr/bin/env python3
"""Collect verified Moroccan education announcements from official feeds and official HTML pages.

Only HTTPS URLs on explicitly allowlisted official hosts are accepted. HTML discovery is
bounded, same-host only, and requires a publication date plus a category match.
"""
import email.utils
import html
from io import BytesIO
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path

try:
    from pypdf import PdfReader
except ImportError:  # HTML-only test environments may omit the optional PDF extra.
    PdfReader = None

ROOT = Path(__file__).resolve().parents[1]
REGISTRY = ROOT / "education-updates-sources.json"
OUTPUT = ROOT / "education-updates.json"
MAX_AGE_DAYS = 90
MAX_ITEMS_PER_SOURCE = 80
MAX_PAGES_PER_SOURCE = 20
MAX_BYTES = 3_000_000
PDF_MAX_PAGES = 12
PDF_MAX_TEXT = 16_000
REQUEST_TIMEOUT = 12
REQUEST_ATTEMPTS = 3
SOURCE_TIME_BUDGET = 100
# The homepage is only a discovery hint; do not let a slow landing page
# consume the time needed for independent feeds and sitemap fallbacks.
HOMEPAGE_TIME_BUDGET = 15
# Hosts that returned a valid HTTPS response during this collector execution.
# This distinguishes a genuinely empty feed from a total upstream outage.
REACHABLE_HOSTS = set()
USER_AGENT = "GOSVTMaroc-EducationUpdatesBot/2.0 (+https://gosvtmaroc.com/)"
ARABIC_RE = re.compile(r"[\u0600-\u06ff]")
SPACE_RE = re.compile(r"\s+")
DATE_RE = re.compile(r"\b(?:20\d{2}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]20\d{2})\b")

KEYWORDS = {
    "notes": ("مذكرة", "مذكرات", "بلاغ", "بلاغات", "مستجدات", "note", "notes", "communiqué", "communiques", "actualités", "actualites"),
    "jobs": ("مباراة", "مباريات", "توظيف", "concours", "recrutement", "emploi", "annonce", "avis"),
    "exams": ("امتحان", "امتحانات", "باكالوريا", "بكالوريا", "تقويم", "التقويم", "تقويم تربوي", "التقويم التربوي", "امتحانات إشهادية", "examen", "examens", "épreuve", "épreuves", "évaluation", "evaluations"),
    "training": ("تكوين", "تكوين مستمر", "التكوين المستمر", "تدريب", "تداريب", "formation", "formations", "formation continue", "stage", "stages"),
    "school": ("الحياة المدرسية", "أنشطة الحياة المدرسية", "مشروع المؤسسة", "الأندية التربوية", "الأندية المدرسية", "مدرسية", "vie scolaire", "scolaire", "projet d'établissement", "club scolaire", "école", "ecole"),
}
LISTING_WORDS = ("actualite", "actualités", "actualites", "news", "communique", "communiqué",
                 "annonce", "avis", "note", "notes", "concours", "recrutement", "emploi",
                 "exam", "examen", "formation", "scolaire", "بلاغ", "مذكرة", "مباراة", "إعلان", "اعلان")

def clean(value, limit=1800):
    value = html.unescape(re.sub(r"<[^>]+>", " ", value or ""))
    return SPACE_RE.sub(" ", value).strip()[:limit]

def is_boilerplate_summary(value):
    text = (value or "").casefold()
    return any(marker in text for marker in (
        "spark vibe fornet",
        "هذا النموذج مخصص للأسئلة وطلبات المعلومات والشكايات",
        "ce formulaire est réservé aux questions, demandes d'informations et réclamations",
        "this form is reserved for questions, information requests and complaints",
    ))

def safe_official_url(url, hosts):
    parsed = urllib.parse.urlparse(url)
    return (parsed.scheme == "https" and parsed.hostname in hosts
            and not parsed.username and not parsed.password)

def read_bounded_response(response, deadline=None):
    """Read in bounded chunks and re-check the source deadline during the body."""
    chunks = []
    total = 0
    while total < MAX_BYTES:
        remaining = deadline - time.monotonic() if deadline is not None else REQUEST_TIMEOUT
        if remaining <= 0:
            raise TimeoutError("source time budget exhausted while reading response")
        # urllib's timeout is an inactivity timeout. Refresh the underlying
        # socket timeout before every chunk so a slow streaming body cannot
        # silently overrun the collector's overall source budget.
        sock = getattr(getattr(getattr(response, "fp", None), "raw", None), "_sock", None)
        if sock is not None:
            sock.settimeout(min(REQUEST_TIMEOUT, remaining))
        chunk = response.read(min(65536, MAX_BYTES - total))
        if not chunk:
            break
        chunks.append(chunk)
        total += len(chunk)
    return b"".join(chunks)


def get(url, hosts, deadline=None, max_attempts=None):
    if not safe_official_url(url, hosts):
        raise ValueError("URL is outside the configured HTTPS source host allowlist")
    # urllib requires non-ASCII URL path characters to be percent-encoded.
    # Ministry listing slugs are Arabic, so encode them before constructing Request.
    request_url = urllib.parse.quote(url, safe=":/?&=#%+;,@!()*[]")
    request = urllib.request.Request(request_url, headers={
        "User-Agent": USER_AGENT,
        "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml, text/html"
    })
    last_error = None
    attempts = REQUEST_ATTEMPTS if max_attempts is None else max(1, int(max_attempts))
    for attempt in range(attempts):
        request_started = time.monotonic()
        remaining = deadline - time.monotonic() if deadline is not None else REQUEST_TIMEOUT
        if remaining <= 0:
            raise TimeoutError("source time budget exhausted before request")
        try:
            with urllib.request.urlopen(request, timeout=min(REQUEST_TIMEOUT, remaining)) as response:
                final = urllib.parse.urlparse(response.geturl())
                if final.scheme != "https" or final.hostname not in hosts:
                    raise ValueError("Redirected outside the official host allowlist")
                body = read_bounded_response(response, deadline)
                REACHABLE_HOSTS.add(final.hostname)
                return body, response.headers.get_content_type(), response.geturl()
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            elapsed = time.monotonic() - request_started
            print(f"INFO request failed: url={url}; attempt={attempt + 1}/{attempts}; elapsed={elapsed:.2f}s; error={type(exc).__name__}: {exc}")
            last_error = exc
            remaining = deadline - time.monotonic() if deadline is not None else REQUEST_TIMEOUT
            if attempt + 1 < attempts and remaining > 0:
                time.sleep(min(2 ** attempt, remaining))
    raise last_error or TimeoutError("source time budget exhausted")

def parse_date(value):
    if not value:
        return None
    value = value.strip().translate(str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789"))
    try:
        try:
            result = email.utils.parsedate_to_datetime(value)
        except (TypeError, ValueError, OverflowError):
            result = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if result.tzinfo is None:
            result = result.replace(tzinfo=timezone.utc)
        return result.astimezone(timezone.utc)
    except (TypeError, ValueError, OverflowError):
        match = DATE_RE.search(value)
        if match:
            raw = match.group(0).replace("/", "-").replace(".", "-")
            for fmt in ("%Y-%m-%d", "%d-%m-%Y"):
                try:
                    return datetime.strptime(raw, fmt).replace(tzinfo=timezone.utc)
                except ValueError:
                    continue
        return None


ARABIC_MONTHS = {
    "يناير": 1, "فبراير": 2, "مارس": 3, "أبريل": 4, "ابريل": 4,
    "ماي": 5, "يونيو": 6, "يوليوز": 7, "غشت": 8, "شتنبر": 9,
    "سبتمبر": 9, "أكتوبر": 10, "اكتوبر": 10, "نونبر": 11,
    "نوفمبر": 11, "دجنبر": 12, "ديسمبر": 12,
    "janvier": 1, "février": 2, "fevrier": 2, "mars": 3,
    "avril": 4, "mai": 5, "juin": 6, "juillet": 7,
    "août": 8, "aout": 8, "septembre": 9, "octobre": 10,
    "novembre": 11, "décembre": 12, "decembre": 12,
}


def explicit_publication_date(text):
    """Extract only dates explicitly labeled as issue/publication dates, never deadlines."""
    normalized = (text or "").translate(str.maketrans(
        "٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789"
    ))
    markers = (
        r"بتاريخ", r"تاريخ\s+النشر", r"صدر\s+في", r"حرر\s+في",
        r"date\s+de\s+publication", r"publié\s+le", r"publie\s+le",
        r"dated", r"issued\s+on",
    )
    marker_re = re.compile(r"(?:" + "|".join(markers) + r")\s*[:：]?\s*", re.I)
    month_pattern = "|".join(sorted(map(re.escape, ARABIC_MONTHS), key=len, reverse=True))
    for marker in marker_re.finditer(normalized):
        tail = normalized[marker.end():marker.end() + 55]
        parsed = parse_date(tail)
        if parsed:
            return parsed
        match = re.search(rf"(\d{{1,2}})\s+({month_pattern})\s+(20\d{{2}})", tail, re.I)
        if match:
            month = ARABIC_MONTHS.get(match.group(2).casefold())
            if month:
                try:
                    return datetime(int(match.group(3)), month, int(match.group(1)),
                                    tzinfo=timezone.utc)
                except ValueError:
                    pass
    return None


def pdf_metadata(body, url, anchor_title=""):
    """Extract a concise, dated notice from an official PDF attachment."""
    if PdfReader is None:
        raise RuntimeError("pypdf is required to inspect official PDF attachments")
    reader = PdfReader(BytesIO(body), strict=False)
    if reader.is_encrypted and not reader.decrypt(""):
        raise ValueError("official PDF is encrypted and cannot be inspected")
    page_text = []
    for page in reader.pages[:PDF_MAX_PAGES]:
        value = page.extract_text() or ""
        if value:
            page_text.append(value)
        if sum(len(part) for part in page_text) >= PDF_MAX_TEXT:
            break
    full_text = clean(" ".join(page_text), PDF_MAX_TEXT)
    metadata_title = clean(getattr(reader.metadata, "title", "") or "", 500)
    title = clean(anchor_title or metadata_title, 500)
    if not title:
        title = clean(full_text[:240], 500)
    summary = clean(full_text, 1800)
    if len(summary) < 100 or is_boilerplate_summary(summary):
        summary = ""
    published = explicit_publication_date((anchor_title or "") + " " + full_text)
    return title, summary, published, url

def category_for(title, summary, allowed):
    text = (title + " " + summary).casefold()
    # Specific educational subjects must win over generic bulletin words such
    # as "مستجدات" or "annonce" that can appear in any category.
    priority = ("exams", "training", "school", "jobs", "notes")
    ordered = [category for category in priority if category in allowed]
    ordered.extend(category for category in allowed if category not in ordered)
    for category in ordered:
        if any(word.casefold() in text for word in KEYWORDS[category]):
            return category
    return None

# The public-employment portal aggregates vacancies from many sectors. Keep
# its jobs feed focused on education roles and education institutions relevant
# to the Moroccan teaching community.
# Keep the jobs category specific to Morocco's school education system.
# Generic "professeur/enseignant/education" terms are insufficient: the
# employment portal also publishes university and unrelated higher-ed vacancies.
SCHOOL_CONTEXT_TERMS = (
    "وزارة التربية الوطنية", "وزارة التعليم", "التربية الوطنية",
    "الأكاديمية الجهوية", "أكاديمية التربية", "المديرية الإقليمية",
    "التعليم الابتدائي", "التعليم الثانوي", "التعليم الإعدادي", "التعليم التأهيلي",
    "التعليم الأولي", "الثانويات", "الثانوية", "المدارس", "مدرسة", "مؤسسة تعليمية",
    "أستاذ التعليم", "أساتذة التعليم", "حارس عام", "ملحق تربوي", "مفتش تربوي",
    "المراكز الجهوية لمهن التربية والتكوين", "مركز جهوي لمهن التربية والتكوين",
    "الأطر المختصة", "المختصين الاجتماعيين", "المختصين التربويين",
    "مختصي الاقتصاد والإدارة", "مختصو الاقتصاد والإدارة", "أطر الدعم التربوي",
    "cadres spécialisés", "centres régionaux des métiers de l'éducation et de la formation",
    "enseignement primaire", "enseignement secondaire", "enseignement collégial",
    "enseignement qualifiant", "enseignement préscolaire", "éducation nationale",
    "académie régionale", "académie d'éducation", "direction provinciale",
    "établissement scolaire", "établissements scolaires", "école primaire",
    "collège", "lycée", "professeur des écoles", "enseignant du primaire",
    "enseignant du secondaire", "surveillant général", "inspecteur pédagogique",
)
TRAINING_INSTITUTION_TERMS = (
    "مكتب التكوين المهني وإنعاش الشغل",
    "مكتب التكوين المهني",
    "ofppt",
)
TRAINING_ROLE_TERMS = (
    "مكون", "مكونين", "مكون منشط", "مكونين منشطين",
    "formateur", "formateurs",
    "مستشار في التوجيه", "مستشاري التوجيه", "conseiller en orientation",
)
RELATED_EDUCATION_INSTITUTION_TERMS = (
    "مؤسسة محمد السادس للنهوض بالأعمال الاجتماعية للتربية والتكوين",
    "fondation mohammed vi de promotion des oeuvres sociales de l'education",
)
RELATED_EDUCATION_ROLE_TERMS = (
    "مسؤول المركز الثقافي",
    "responsable du centre culturel",
)
HIGHER_ED_TERMS = (
    "enseignement supérieur", "université", "universite", "universitaire",
    "universitaires", "faculté", "faculte", "maître de conférences",
    "maitre de conferences", "professeur universitaire", "école supérieure",
    "ecole superieure", "institut supérieur", "institut superieur",
    "école nationale de commerce", "encg", "est ",
)


def is_relevant_candidate(title, summary, category):
    """Accept school-system jobs and explicit vocational-training teaching roles."""
    if category != "jobs":
        return True
    text = re.sub(r"[\u064b-\u065f\u0670]", "", (title + " " + summary).casefold())
    has_school_context = any(term.casefold() in text for term in SCHOOL_CONTEXT_TERMS)
    has_higher_ed_context = any(term.casefold() in text for term in HIGHER_ED_TERMS)
    has_training_institution = any(term.casefold() in text for term in TRAINING_INSTITUTION_TERMS)
    has_training_role = any(term.casefold() in text for term in TRAINING_ROLE_TERMS)
    has_related_institution = any(term.casefold() in text for term in RELATED_EDUCATION_INSTITUTION_TERMS)
    has_related_role = (
        any(term.casefold() in text for term in RELATED_EDUCATION_ROLE_TERMS)
        or ("مسؤول" in text and ("مركز ثقافي" in text or "مراكز ثقافية" in text))
    )
    # Explicit school-system context takes precedence. For vocational training,
    # require a named institution plus an instructional/guidance role. For the
    # education-sector social foundation, only cultural-centre leadership roles
    # are included; unrelated office and technical vacancies remain excluded.
    if has_higher_ed_context and not has_school_context:
        return False
    return (
        has_school_context
        or (has_training_institution and has_training_role)
        or (has_related_institution and has_related_role)
    )

class PageParser(HTMLParser):
    def __init__(self, base_url):
        super().__init__(convert_charrefs=True)
        self.base_url = base_url
        self.links = []
        self.meta = {}
        self.times = []
        self.title_parts = []
        self.h1_parts = []
        self.paragraphs = []
        self.article_paragraphs = []
        self.semantic_depth = 0
        self.semantic_text_parts = []
        self.semantic_container_stack = []
        self.text_parts = []
        self._capture = None
        self._buf = []

    def handle_starttag(self, tag, attrs):
        a = {k.lower(): (v or "") for k, v in attrs}
        if tag.lower() in ("article", "main"):
            self.semantic_depth += 1
        elif tag.lower() in ("div", "section"):
            container_hint = " ".join((a.get("id", ""), a.get("class", ""), a.get("itemprop", ""))).casefold()
            is_notice_container = bool(re.search(
                r"(?:article|notice|announcement|content|detail|description|body|concours|avis|contenu|actualit|publication)",
                container_hint
            ))
            self.semantic_container_stack.append(is_notice_container)
            if is_notice_container:
                self.semantic_depth += 1
        if tag.lower() == "a" and a.get("href"):
            url = urllib.parse.urljoin(self.base_url, html.unescape(a["href"]).strip())
            self.links.append((clean(a.get("aria-label") or a.get("title") or ""), url))
            self._capture = "a"
            self._buf = []
        elif tag.lower() == "meta":
            key = (a.get("property") or a.get("name") or a.get("itemprop") or "").lower()
            val = a.get("content", "").strip()
            if key and val:
                self.meta[key] = val
        elif tag.lower() == "time":
            if a.get("datetime"):
                self.times.append(a["datetime"])
            self._capture = "time"
            self._buf = []
        elif tag.lower() in ("title", "h1", "p"):
            self._capture = tag.lower()
            self._buf = []

    def handle_data(self, data):
        if data and data.strip():
            self.text_parts.append(data.strip())
            # Some official portals render notice bodies as nested div/span
            # elements rather than paragraphs. Preserve text inside semantic
            # content containers so those pages still yield a real summary.
            if self.semantic_depth > 0:
                self.semantic_text_parts.append(data.strip())
        if self._capture:
            self._buf.append(data)

    def handle_endtag(self, tag):
        tag = tag.lower()
        if self._capture == tag:
            value = clean(" ".join(self._buf))
            if value:
                if tag == "title": self.title_parts.append(value)
                elif tag == "h1": self.h1_parts.append(value)
                elif tag == "p":
                    self.paragraphs.append(value)
                    if self.semantic_depth > 0:
                        self.article_paragraphs.append(value)
                elif tag == "a" and self.links:
                    label, url = self.links[-1]
                    self.links[-1] = (clean(label + " " + value, 500), url)
                elif tag == "time" and value:
                    self.times.append(value)
            self._capture = None
            self._buf = []
        if tag in ("div", "section") and self.semantic_container_stack:
            if self.semantic_container_stack.pop() and self.semantic_depth > 0:
                self.semantic_depth -= 1
        elif tag in ("article", "main") and self.semantic_depth > 0:
            self.semantic_depth -= 1

def structured_summary(raw_html):
    """Read explicit summary/body fields from JSON-LD and embedded JSON metadata."""
    values = []
    wanted = {"description", "articlebody", "article_body", "summary",
              "shortdescription", "abstract"}
    def visit(value):
        if isinstance(value, dict):
            for key, child in value.items():
                if key.casefold() in wanted and isinstance(child, str):
                    candidate = clean(child, 1800)
                    if len(candidate) >= 40 and not is_boilerplate_summary(candidate):
                        values.append(candidate)
                elif isinstance(child, (dict, list)):
                    visit(child)
        elif isinstance(value, list):
            for child in value:
                visit(child)
    for match in re.finditer(r"<script\b[^>]*>(.*?)</script\s*>", raw_html, re.I | re.S):
        source = html.unescape(match.group(1)).strip()
        if not source or not (source.startswith("{") or source.startswith("[")):
            continue
        try:
            visit(json.loads(source))
        except (ValueError, TypeError):
            continue
    # Prefer the most substantial explicit article description/body, not page-wide text.
    return max(values, key=len, default="")[:1800]


def page_metadata(body, url):
    parser = PageParser(url)
    parser.feed(body.decode("utf-8", errors="replace"))
    meta = parser.meta
    raw_html = body.decode("utf-8", errors="replace")
    title = clean(meta.get("og:title") or meta.get("twitter:title") or
                  (parser.h1_parts[0] if parser.h1_parts else "") or
                  (parser.title_parts[0] if parser.title_parts else ""), 500)
    # Prefer paragraphs inside semantic article/main containers. Many public
    # portals omit description meta tags but still render the actual notice body.
    body_paragraphs = parser.article_paragraphs or parser.paragraphs
    semantic_text = clean(" ".join(parser.semantic_text_parts), 1800)
    summary = clean(meta.get("description") or meta.get("og:description") or
                    meta.get("twitter:description") or structured_summary(raw_html) or
                    (" ".join(body_paragraphs[:4]) if body_paragraphs else semantic_text), 1800)
    # Some official notice pages expose their text only as generic nested elements
    # (without article/main, paragraphs, or recognizable semantic container names).
    # Use a cautious fallback from page text only when it contains substantial,
    # notice-specific wording; filter common navigation labels first.
    if not summary:
        navigation_noise = {
            "الرئيسية", "اتصل بنا", "اطرح سؤالا", "إستطلاع للرأي",
            "أسئلة متداولة", "الجدول الزمني للمباريات", "تسجيل", "دخول",
            "accueil", "contact", "faq", "connexion", "inscription",
            "menu", "recherche", "search", "home",
        }
        # Notice content can be split across many short span/div text nodes.
        # Filter navigation labels individually, then aggregate fragments before
        # measuring length so markup segmentation does not discard the notice body.
        fallback_parts = [
            part for part in parser.text_parts
            if len(clean(part, 500)) >= 3
            and clean(part, 500).casefold() not in navigation_noise
            and not is_boilerplate_summary(part)
        ]
        fallback_text = clean(" ".join(fallback_parts), 1800)
        notice_signal = re.search(
            r"(?:مباراة|توظيف|ترشيح|المترشح|شروط|ملف|منصب|concours|recrutement|candidat|"
            r"conditions|dossier|poste|examen|épreuve|formation)",
            fallback_text, re.I
        )
        if len(fallback_text) >= 120 and notice_signal:
            summary = fallback_text
    # Reject global contact-form boilerplate accidentally exposed as article metadata.
    if is_boilerplate_summary(summary):
        summary = ""
    date_value = (meta.get("article:published_time") or meta.get("datepublished") or
                  meta.get("datecreated") or meta.get("dc.date") or meta.get("pubdate") or
                  meta.get("date") or (parser.times[0] if parser.times else ""))
    if not date_value:
        # Structured metadata used by common government publishing systems.
        match = re.search(r'"(?:datePublished|datePosted|dateCreated)"\s*:\s*"([^"]+)"', raw_html, re.I)
        if match:
            date_value = match.group(1)
    if not date_value:
        # Only explicitly labelled publication dates count; closing dates do not.
        visible = clean(" ".join(parser.text_parts), 30000)
        labelled = re.search(
            r'(?:تاريخ\s+(?:النشر|الإعلان|الإصدار)|نشر\s+بتاريخ|date\s+de\s+publication|publié\s+le|mise\s+en\s+ligne|published\s+on|date\s+posted)\s*[:：-]?\s*((?:20\d{2}[-/.]\d{1,2}[-/.]\d{1,2})|(?:\d{1,2}[-/.]\d{1,2}[-/.]20\d{2}))',
            visible, re.I
        )
        if labelled:
            date_value = labelled.group(1)
    return title, summary, parse_date(date_value), parser.links

def extract_feed_entries(xml_bytes):
    root = ET.fromstring(xml_bytes)
    entries = []
    for node in root.iter():
        if node.tag.rsplit("}", 1)[-1].lower() not in ("item", "entry"):
            continue
        fields = {}
        for child in list(node):
            name = child.tag.rsplit("}", 1)[-1].lower()
            if name in ("title", "description", "summary", "content", "pubdate", "published", "updated", "link", "guid"):
                if name == "link" and child.attrib.get("href"):
                    fields[name] = child.attrib["href"]
                elif child.text and name not in fields:
                    fields[name] = child.text
        title = clean(fields.get("title", ""), 500)
        summary = clean(fields.get("description") or fields.get("summary") or fields.get("content") or "")
        link = fields.get("link") or fields.get("guid") or ""
        published = parse_date(fields.get("pubdate") or fields.get("published") or fields.get("updated"))
        if title and summary and link and published:
            entries.append((title, summary, link, published))
    return entries[:MAX_ITEMS_PER_SOURCE]

def discover_feeds(homepage, hosts, deadline=None):
    # One bounded attempt only: feeds and sitemap discovery provide independent fallbacks.
    body, _, final_url = get(homepage, hosts, deadline, max_attempts=1)
    parser = PageParser(final_url)
    parser.feed(body.decode("utf-8", errors="replace"))
    feeds = []
    # Parse feed declarations separately to keep this tolerant of attribute ordering.
    for tag in re.findall(r"<link\b[^>]*>", body.decode("utf-8", errors="replace"), re.I):
        rel = re.search(r'rel=["\']([^"\']+)', tag, re.I)
        typ = re.search(r'type=["\']([^"\']+)', tag, re.I)
        href = re.search(r'href=["\']([^"\']+)', tag, re.I)
        if rel and typ and href and "alternate" in rel.group(1).lower() and any(x in typ.group(1).lower() for x in ("rss", "atom", "xml")):
            candidate = urllib.parse.urljoin(final_url, html.unescape(href.group(1)))
            if safe_official_url(candidate, hosts):
                feeds.append(candidate)
    return body, final_url, list(dict.fromkeys(feeds))[:5]

def discover_sitemaps(homepage, hosts, deadline=None):
    # Probe the conventional sitemap first. robots.txt is optional metadata and
    # must never consume the source's remaining crawl budget on a slow host.
    conventional = urllib.parse.urljoin(homepage, "/sitemap.xml")
    urls = [conventional]
    found = []

    def inspect_sitemap(sitemap, request_deadline):
        body, _, _ = get(sitemap, hosts, request_deadline, max_attempts=1)
        root = ET.fromstring(body)
        matches = []
        for node in root.iter():
            if node.tag.rsplit("}", 1)[-1].lower() == "loc" and node.text:
                candidate = node.text.strip()
                path = urllib.parse.urlparse(candidate).path.casefold()
                if safe_official_url(candidate, hosts) and any(word in path for word in LISTING_WORDS):
                    matches.append(candidate)
        return matches

    if deadline is None or time.monotonic() < deadline:
        try:
            probe_deadline = min(deadline, time.monotonic() + 8) if deadline is not None else time.monotonic() + 8
            found.extend(inspect_sitemap(conventional, probe_deadline))
        except Exception as exc:
            print(f"INFO sitemap unavailable {conventional}: {exc}")

    # Only consult robots.txt if the conventional sitemap yielded no useful
    # listing URLs. Cap this optional request separately, including its retries.
    if not found and (deadline is None or time.monotonic() < deadline):
        robots = urllib.parse.urljoin(homepage, "/robots.txt")
        try:
            robots_deadline = min(deadline, time.monotonic() + 5) if deadline is not None else time.monotonic() + 5
            body, _, _ = get(robots, hosts, robots_deadline, max_attempts=1)
            for line in body.decode("utf-8", errors="replace").splitlines():
                if line.lower().startswith("sitemap:"):
                    candidate = line.split(":", 1)[1].strip()
                    if safe_official_url(candidate, hosts) and candidate not in urls:
                        urls.append(candidate)
        except Exception as exc:
            print(f"INFO robots.txt unavailable for {homepage}: {exc}")

    for sitemap in urls[1:]:
        if deadline is not None and time.monotonic() >= deadline:
            print(f"INFO sitemap discovery budget exhausted for {homepage}")
            break
        try:
            probe_deadline = min(deadline, time.monotonic() + 8) if deadline is not None else time.monotonic() + 8
            found.extend(inspect_sitemap(sitemap, probe_deadline))
        except Exception as exc:
            print(f"INFO sitemap unavailable {sitemap}: {exc}")
    return list(dict.fromkeys(found))

def prioritize_article_candidates(candidates):
    """Prefer official notice detail pages and discard account/navigation links."""
    account_markers = (
        "/المترشح/", "/المترشحين/", "/candidat/", "/candidats/",
        "/login", "/connexion", "/register", "/inscription", "/compte",
    )
    detail_markers = ("/details/", "/detail/", "/تفاصيل/")
    detail_labels = ("détails", "details", "تفاصيل")
    eligible = []
    for candidate in dict.fromkeys(candidates):
        url, label, hinted_category = candidate
        path = urllib.parse.urlparse(url).path.casefold()
        if any(marker in path for marker in account_markers):
            continue
        is_detail = (any(marker in path for marker in detail_markers)
                     or any(marker in (label or "").casefold() for marker in detail_labels))
        eligible.append((0 if is_detail else 1, candidate))
    eligible.sort(key=lambda item: (item[0], item[1][0]))
    return [candidate for _, candidate in eligible]


def homepage_candidates(homepage, hosts):
    """Try only the configured www/non-www aliases for the same official host."""
    parsed = urllib.parse.urlparse(homepage)
    current = (parsed.hostname or "").casefold()
    root = current[4:] if current.startswith("www.") else current
    candidates = [homepage]
    for host in sorted(hosts):
        normalized = host.casefold()
        normalized_root = normalized[4:] if normalized.startswith("www.") else normalized
        if normalized_root == root and normalized != current:
            candidates.append(parsed._replace(netloc=host).geturl())
    return list(dict.fromkeys(candidates))


def listing_link_count(body, base_url, hosts):
    parser = PageParser(base_url)
    parser.feed(body.decode("utf-8", errors="replace"))
    count = 0
    for label, url in parser.links:
        signal = (label + " " + urllib.parse.urlparse(url).path).casefold()
        if safe_official_url(url, hosts) and any(word in signal for word in LISTING_WORDS):
            count += 1
    return count


def collect_source(source, now):
    hosts = set(source["allowed_hosts"])
    categories = source["categories"]
    items = []
    seen_urls = set()
    deadline = time.monotonic() + SOURCE_TIME_BUDGET
    home_body, home_url, feeds = b"", source["homepage"], []
    sitemap_urls = []
    selected_host = None
    first_successful_homepage = None

    # The configured www/non-www aliases are independent entry points. If
    # one host stalls or exposes no listing paths, probe its explicitly
    # allowlisted sibling before declaring the source empty.
    candidates = homepage_candidates(source["homepage"], hosts)
    for candidate in candidates:
        if time.monotonic() >= deadline:
            print(f"WARN {source['name']}: source budget exhausted before probing {candidate}")
            break
        candidate_sitemaps = discover_sitemaps(candidate, hosts, deadline)
        candidate_body, candidate_url, candidate_feeds = b"", candidate, []
        try:
            homepage_deadline = min(deadline, time.monotonic() + HOMEPAGE_TIME_BUDGET)
            candidate_body, candidate_url, candidate_feeds = discover_feeds(
                candidate, hosts, homepage_deadline
            )
        except Exception as exc:
            print(f"WARN {source['name']}: homepage probe failed host={urllib.parse.urlparse(candidate).hostname}: {type(exc).__name__}: {exc}")

        links_found = listing_link_count(candidate_body, candidate_url, hosts) if candidate_body else 0
        print(
            f"INFO source probe: name={source['name']}; host={urllib.parse.urlparse(candidate).hostname}; "
            f"sitemap_listings={len(candidate_sitemaps)}; feeds={len(candidate_feeds)}; "
            f"listing_links={links_found}"
        )
        sitemap_urls.extend(candidate_sitemaps)
        sitemap_urls = list(dict.fromkeys(sitemap_urls))
        if candidate_body and first_successful_homepage is None:
            first_successful_homepage = (candidate_body, candidate_url)
        if candidate_feeds or candidate_sitemaps or links_found:
            home_body, home_url, feeds = candidate_body, candidate_url, candidate_feeds
            selected_host = candidate
            break

    if selected_host is None and first_successful_homepage is not None:
        home_body, home_url = first_successful_homepage
        print(f"WARN {source['name']}: no listing discovery on configured aliases; using first reachable homepage for bounded link inspection")
    elif selected_host:
        print(f"INFO {source['name']}: selected official entry point {selected_host}")
    else:
        print(f"WARN {source['name']}: no configured official homepage alias was reachable")

    # Prefer official feeds when available.
    for feed_url in feeds:
        if time.monotonic() >= deadline:
            print(f"INFO source time budget exhausted before feed inspection: {source['name']}")
            break
        try:
            body, _, final_url = get(feed_url, hosts, deadline)
            for title, summary, raw_url, published in extract_feed_entries(body):
                url = urllib.parse.urljoin(final_url, raw_url)
                category = category_for(title, summary, categories)
                if (category and is_relevant_candidate(title, summary, category) and
                    safe_official_url(url, hosts) and
                    now - timedelta(days=MAX_AGE_DAYS) <= published <= now + timedelta(days=1)):
                    items.append((title, summary, url, published, category))
                    seen_urls.add(url)
        except Exception as exc:
            print(f"SKIP official feed {feed_url}: {exc}")

    # HTML fallback: discover official news/listing pages from homepage and sitemap.
    candidate_pages = []
    home_parser = PageParser(home_url)
    home_parser.feed(home_body.decode("utf-8", errors="replace"))
    for label, url in home_parser.links:
        path = urllib.parse.urlparse(url).path.casefold()
        signal = (label + " " + path).casefold()
        if safe_official_url(url, hosts) and any(word in signal for word in LISTING_WORDS):
            hint = category_for(label, path, categories)
            candidate_pages.append((url, hint))
    for url in sitemap_urls:
        candidate_pages.append((url, category_for("", url, categories)))
    unique_pages = {}
    for url, hint in candidate_pages:
        unique_pages.setdefault(url, hint)
        if not unique_pages[url] and hint:
            unique_pages[url] = hint
    candidate_pages = list(unique_pages.items())[:8]
    article_candidates = []
    document_candidates = []

    # Category-specific official listing pages are explicit discovery entry points.
    # They are validated against the same HTTPS host allowlist as every other URL.
    for page in source.get("listing_pages", []):
        page_url = page.get("url", "") if isinstance(page, dict) else ""
        page_category = page.get("category", "") if isinstance(page, dict) else ""
        if page_category in categories and safe_official_url(page_url, hosts):
            candidate_pages.append((page_url, page_category))

    for listing_url, navigation_category in candidate_pages:
        if time.monotonic() >= deadline:
            print(f"INFO source time budget exhausted during listing discovery: {source['name']}")
            break
        try:
            body, _, final_url = get(listing_url, hosts, deadline)
            title, summary, published, links = page_metadata(body, final_url)
            category = category_for(title, summary, categories)
            if category and is_relevant_candidate(title, summary, category) and published and summary and final_url not in seen_urls:
                items.append((title, summary, final_url, published, category))
                seen_urls.add(final_url)
            listing_category = (navigation_category or category or
                                category_for("", listing_url, categories))
            eligible_links = sum(
                1 for _, link_url in links
                if safe_official_url(link_url, hosts)
                and link_url != final_url
                and not urllib.parse.urlparse(link_url).path.casefold().endswith(
                    (".doc", ".docx", ".xls", ".xlsx", ".zip", ".jpg", ".png")
                )
                and urllib.parse.urlparse(link_url).path.casefold() not in ("", "/", "/fr", "/ar", "/en")
            )
            print(f"INFO listing {final_url}: title={title[:100]!r}; category={listing_category!r}; links={len(links)}; eligible_same_host_links={eligible_links}")
            for label, url in links:
                parsed_path = urllib.parse.urlparse(url).path.casefold()
                is_pdf = parsed_path.endswith(".pdf")
                is_other_document = parsed_path.endswith((".doc", ".docx", ".xls", ".xlsx", ".zip", ".jpg", ".png"))
                is_navigation = parsed_path in ("", "/", "/fr", "/ar", "/en")
                hinted = listing_category or category_for(label, "", categories)
                if safe_official_url(url, hosts) and url != final_url and not is_navigation:
                    if is_pdf:
                        document_candidates.append((url, label, hinted))
                    elif not is_other_document:
                        article_candidates.append((url, label, hinted))
        except Exception as exc:
            print(f"SKIP official listing {listing_url}: {exc}")

    for url, anchor_title, hinted_category in prioritize_article_candidates(article_candidates)[:MAX_PAGES_PER_SOURCE]:
        if time.monotonic() >= deadline:
            print(f"INFO source time budget exhausted during article inspection: {source['name']}")
            break
        if url in seen_urls:
            continue
        try:
            body, content_type, final_url = get(url, hosts, deadline)
            if "html" not in content_type and not body.lstrip().lower().startswith((b"<!doctype html", b"<html")):
                continue
            title, summary, published, _ = page_metadata(body, final_url)
            title = title or anchor_title
            category = hinted_category or category_for(title, summary, categories)
            in_window = bool(published and now - timedelta(days=MAX_AGE_DAYS) <= published <= now + timedelta(days=1))
            accepted = bool(title and summary and published and category and
                            is_relevant_candidate(title, summary, category) and
                            in_window and final_url not in seen_urls)
            if accepted:
                items.append((title, summary, final_url, published, category))
                seen_urls.add(final_url)
            else:
                missing = []
                if not title: missing.append("title")
                if not summary: missing.append("summary")
                if not published: missing.append("publication_date")
                if published and not in_window: missing.append("date_outside_90_day_window")
                if not category: missing.append("category")
                if final_url in seen_urls: missing.append("duplicate")
                print(f"INFO article rejected: url={final_url}; title={title[:100]!r}; date={published.isoformat() if published else None}; category={category!r}; missing={','.join(missing)}")
        except Exception as exc:
            print(f"SKIP official article {url}: {exc}")

    for url, anchor_title, hinted_category in document_candidates[:MAX_PAGES_PER_SOURCE]:
        if time.monotonic() >= deadline:
            print(f"INFO source time budget exhausted during PDF inspection: {source['name']}")
            break
        if url in seen_urls:
            continue
        try:
            body, content_type, final_url = get(url, hosts, deadline)
            if "pdf" not in content_type and not body.lstrip().startswith(b"%PDF"):
                continue
            title, summary, published, _ = pdf_metadata(body, final_url, anchor_title)
            category = hinted_category or category_for(title, summary, categories)
            in_window = bool(published and now - timedelta(days=MAX_AGE_DAYS) <= published <= now + timedelta(days=1))
            accepted = bool(title and summary and published and category and
                            is_relevant_candidate(title, summary, category) and
                            in_window and final_url not in seen_urls)
            if accepted:
                items.append((title, summary, final_url, published, category))
                seen_urls.add(final_url)
            else:
                print(
                    f"INFO PDF rejected: url={final_url}; title={title[:100]!r}; "
                    f"date={published.isoformat() if published else None}; "
                    f"category={category!r}; text_chars={len(summary)}"
                )
        except Exception as exc:
            print(f"SKIP official PDF {url}: {type(exc).__name__}: {exc}")

    print(f"SOURCE {source['name']}: {len(items)} verified candidate(s); feeds={len(feeds)}, listing_pages={len(candidate_pages)}, pdf_links={len(document_candidates)}; probed_hosts={len(candidates)}")
    return items

def is_valid_publication_date(value):
    """Return whether an archived publication date is a real ISO calendar date."""
    try:
        date.fromisoformat(str(value))
        return True
    except (TypeError, ValueError):
        return False


def is_within_publication_window(value, now):
    """Accept newly discovered announcements within 90 days, not future-dated items."""
    try:
        published = date.fromisoformat(str(value))
    except (TypeError, ValueError):
        return False
    today = now.astimezone(timezone.utc).date()
    return today - timedelta(days=MAX_AGE_DAYS) <= published <= today + timedelta(days=1)


def field_language(value):
    return "ar" if ARABIC_RE.search(value or "") else "fr" if value else ""


def normalize_item_languages(item):
    """Assign each original title/summary to its actual script, not page locale."""
    for field in ("title", "summary"):
        arabic_key, french_key = f"{field}_ar", f"{field}_fr"
        values = [item.get(arabic_key, ""), item.get(french_key, "")]
        item[arabic_key] = next((v for v in values if v and field_language(v) == "ar"), "")
        item[french_key] = next((v for v in values if v and field_language(v) == "fr"), "")
    parts = [p.casefold() for p in urllib.parse.urlparse(item.get("url", "")).path.split("/") if p]
    locale = next((p for p in parts if p in ("ar", "fr")), "")
    if locale:
        item["original_language"] = locale
    elif item.get("original_language") not in ("ar", "fr"):
        item["original_language"] = field_language(item.get("title_ar") or item.get("title_fr")) or "fr"
    return item


def merge_bilingual_items(records):
    """Merge same-notice language URLs while preserving each field's real language."""
    uuid_re = re.compile(
        r"(?i)([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})"
    )
    groups = {}
    for raw_item in records:
        item = normalize_item_languages(dict(raw_item))
        match = uuid_re.search(urllib.parse.urlparse(item.get("url", "")).path)
        identity = (item.get("date"), item.get("source"),
                    match.group(1).lower() if match else item.get("url"))
        groups.setdefault(identity, []).append(item)

    merged = []
    for group in groups.values():
        item = dict(group[0])
        for field in ("title", "summary"):
            for language in ("ar", "fr"):
                key = f"{field}_{language}"
                candidates = [x.get(key, "") for x in group if x.get(key)]
                item[key] = max(candidates, key=len, default="")
        # Prefer an Arabic URL when it exists, otherwise retain the French URL.
        preferred = next((x for x in group if x.get("original_language") == "ar"), group[0])
        item["url"] = preferred.get("url", item.get("url", ""))
        item["original_language"] = preferred.get("original_language", "fr")
        merged.append(item)
    return merged

def validate_source_connectivity(config):
    """Fail only when every configured official source is unreachable."""
    sources = config.get("feeds", [])
    unavailable = [
        source["name"] for source in sources
        if not (set(source.get("allowed_hosts", [])) & REACHABLE_HOSTS)
    ]
    if unavailable:
        print("WARN official sources unreachable: " + "; ".join(unavailable))
    if sources and len(unavailable) == len(sources):
        raise RuntimeError(
            "All configured official education sources are unreachable; "
            "the existing feed was left untouched."
        )


def main():
    config = json.loads(REGISTRY.read_text(encoding="utf-8"))
    REACHABLE_HOSTS.clear()
    now = datetime.now(timezone.utc)
    current = json.loads(OUTPUT.read_text(encoding="utf-8")) if OUTPUT.exists() else {"items": []}
    # Drop previously retained records whose descriptions were actually site-wide
    # contact-form boilerplate, not summaries of the announcements.
    # The 90-day window limits discovery of new notices; it must not erase
    # older verified records from the full archive on every scheduled run.
    items = [
        x for x in current.get("items", [])
        if isinstance(x, dict) and is_valid_publication_date(x.get("date"))
        and not is_boilerplate_summary(x.get("summary_ar", ""))
        and not is_boilerplate_summary(x.get("summary_fr", ""))
        and (x.get("category") != "jobs" or is_relevant_candidate(
            x.get("title_ar", "") or x.get("title_fr", ""),
            x.get("summary_ar", "") or x.get("summary_fr", ""),
            "jobs"
        ))
    ]
    removed = len(current.get("items", [])) - len(items)
    if removed:
        print(f"Education updates collector: removed {removed} item(s) with boilerplate summaries")
    seen = {(x.get("date"), x.get("url")) for x in items if isinstance(x, dict)}
    added = 0
    for source in config["feeds"]:
        for title, summary, url, published, category in collect_source(source, now):
            date = published.date().isoformat()
            if (date, url) in seen:
                continue
            path_parts = [part.casefold() for part in urllib.parse.urlparse(url).path.split("/") if part]
            locale = next((part for part in path_parts if part in ("ar", "fr")), "")
            language = locale or ("ar" if ARABIC_RE.search(title) else "fr")
            # Classify title and summary independently: official pages may mix languages.
            items.append({
                "title_ar": title if ARABIC_RE.search(title) else "",
                "title_fr": title if title and not ARABIC_RE.search(title) else "",
                "summary_ar": summary if ARABIC_RE.search(summary) else "",
                "summary_fr": summary if summary and not ARABIC_RE.search(summary) else "",
                "source": source["name"], "category": category,
                "date": date, "url": url, "original_language": language
            })
            seen.add((date, url))
            added += 1
    validate_source_connectivity(config)
    items = merge_bilingual_items(items)
    items.sort(key=lambda item: (item.get("date", ""), item.get("url", "")), reverse=True)
    payload = {"items": items[:250]}
    OUTPUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Education updates collector: added {added}; total retained {len(payload['items'])}")

if __name__ == "__main__":
    main()
()*[]")
    request = urllib.request.Request(request_url, headers={
        "User-Agent": USER_AGENT,
        "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml, text/html"
    })
    last_error = None
    attempts = REQUEST_ATTEMPTS if max_attempts is None else max(1, int(max_attempts))
    for attempt in range(attempts):
        request_started = time.monotonic()
        remaining = deadline - time.monotonic() if deadline is not None else REQUEST_TIMEOUT
        if remaining <= 0:
            raise TimeoutError("source time budget exhausted before request")
        try:
            with urllib.request.urlopen(request, timeout=min(REQUEST_TIMEOUT, remaining)) as response:
                final = urllib.parse.urlparse(response.geturl())
                if final.scheme != "https" or final.hostname not in hosts:
                    raise ValueError("Redirected outside the official host allowlist")
                body = read_bounded_response(response, deadline)
                REACHABLE_HOSTS.add(final.hostname)
                return body, response.headers.get_content_type(), response.geturl()
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            elapsed = time.monotonic() - request_started
            print(f"INFO request failed: url={url}; attempt={attempt + 1}/{attempts}; elapsed={elapsed:.2f}s; error={type(exc).__name__}: {exc}")
            last_error = exc
            remaining = deadline - time.monotonic() if deadline is not None else REQUEST_TIMEOUT
            if attempt + 1 < attempts and remaining > 0:
                time.sleep(min(2 ** attempt, remaining))
    raise last_error or TimeoutError("source time budget exhausted")

def parse_date(value):
    if not value:
        return None
    value = value.strip().translate(str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789"))
    try:
        try:
            result = email.utils.parsedate_to_datetime(value)
        except (TypeError, ValueError, OverflowError):
            result = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if result.tzinfo is None:
            result = result.replace(tzinfo=timezone.utc)
        return result.astimezone(timezone.utc)
    except (TypeError, ValueError, OverflowError):
        match = DATE_RE.search(value)
        if match:
            raw = match.group(0).replace("/", "-").replace(".", "-")
            for fmt in ("%Y-%m-%d", "%d-%m-%Y"):
                try:
                    return datetime.strptime(raw, fmt).replace(tzinfo=timezone.utc)
                except ValueError:
                    continue
        return None


ARABIC_MONTHS = {
    "يناير": 1, "فبراير": 2, "مارس": 3, "أبريل": 4, "ابريل": 4,
    "ماي": 5, "يونيو": 6, "يوليوز": 7, "غشت": 8, "شتنبر": 9,
    "سبتمبر": 9, "أكتوبر": 10, "اكتوبر": 10, "نونبر": 11,
    "نوفمبر": 11, "دجنبر": 12, "ديسمبر": 12,
    "janvier": 1, "février": 2, "fevrier": 2, "mars": 3,
    "avril": 4, "mai": 5, "juin": 6, "juillet": 7,
    "août": 8, "aout": 8, "septembre": 9, "octobre": 10,
    "novembre": 11, "décembre": 12, "decembre": 12,
}


def explicit_publication_date(text):
    """Extract only dates explicitly labeled as issue/publication dates, never deadlines."""
    normalized = (text or "").translate(str.maketrans(
        "٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789"
    ))
    markers = (
        r"بتاريخ", r"تاريخ\s+النشر", r"صدر\s+في", r"حرر\s+في",
        r"date\s+de\s+publication", r"publié\s+le", r"publie\s+le",
        r"dated", r"issued\s+on",
    )
    marker_re = re.compile(r"(?:" + "|".join(markers) + r")\s*[:：]?\s*", re.I)
    month_pattern = "|".join(sorted(map(re.escape, ARABIC_MONTHS), key=len, reverse=True))
    for marker in marker_re.finditer(normalized):
        tail = normalized[marker.end():marker.end() + 55]
        parsed = parse_date(tail)
        if parsed:
            return parsed
        match = re.search(rf"(\d{{1,2}})\s+({month_pattern})\s+(20\d{{2}})", tail, re.I)
        if match:
            month = ARABIC_MONTHS.get(match.group(2).casefold())
            if month:
                try:
                    return datetime(int(match.group(3)), month, int(match.group(1)),
                                    tzinfo=timezone.utc)
                except ValueError:
                    pass
    return None


def pdf_metadata(body, url, anchor_title=""):
    """Extract a concise, dated notice from an official PDF attachment."""
    if PdfReader is None:
        raise RuntimeError("pypdf is required to inspect official PDF attachments")
    reader = PdfReader(BytesIO(body), strict=False)
    if reader.is_encrypted and not reader.decrypt(""):
        raise ValueError("official PDF is encrypted and cannot be inspected")
    page_text = []
    for page in reader.pages[:PDF_MAX_PAGES]:
        value = page.extract_text() or ""
        if value:
            page_text.append(value)
        if sum(len(part) for part in page_text) >= PDF_MAX_TEXT:
            break
    full_text = clean(" ".join(page_text), PDF_MAX_TEXT)
    metadata_title = clean(getattr(reader.metadata, "title", "") or "", 500)
    title = clean(anchor_title or metadata_title, 500)
    if not title:
        title = clean(full_text[:240], 500)
    summary = clean(full_text, 1800)
    if len(summary) < 100 or is_boilerplate_summary(summary):
        summary = ""
    published = explicit_publication_date((anchor_title or "") + " " + full_text)
    return title, summary, published, url

def category_for(title, summary, allowed):
    text = (title + " " + summary).casefold()
    # Specific educational subjects must win over generic bulletin words such
    # as "مستجدات" or "annonce" that can appear in any category.
    priority = ("exams", "training", "school", "jobs", "notes")
    ordered = [category for category in priority if category in allowed]
    ordered.extend(category for category in allowed if category not in ordered)
    for category in ordered:
        if any(word.casefold() in text for word in KEYWORDS[category]):
            return category
    return None

# The public-employment portal aggregates vacancies from many sectors. Keep
# its jobs feed focused on education roles and education institutions relevant
# to the Moroccan teaching community.
# Keep the jobs category specific to Morocco's school education system.
# Generic "professeur/enseignant/education" terms are insufficient: the
# employment portal also publishes university and unrelated higher-ed vacancies.
SCHOOL_CONTEXT_TERMS = (
    "وزارة التربية الوطنية", "وزارة التعليم", "التربية الوطنية",
    "الأكاديمية الجهوية", "أكاديمية التربية", "المديرية الإقليمية",
    "التعليم الابتدائي", "التعليم الثانوي", "التعليم الإعدادي", "التعليم التأهيلي",
    "التعليم الأولي", "الثانويات", "الثانوية", "المدارس", "مدرسة", "مؤسسة تعليمية",
    "أستاذ التعليم", "أساتذة التعليم", "حارس عام", "ملحق تربوي", "مفتش تربوي",
    "المراكز الجهوية لمهن التربية والتكوين", "مركز جهوي لمهن التربية والتكوين",
    "الأطر المختصة", "المختصين الاجتماعيين", "المختصين التربويين",
    "مختصي الاقتصاد والإدارة", "مختصو الاقتصاد والإدارة", "أطر الدعم التربوي",
    "cadres spécialisés", "centres régionaux des métiers de l'éducation et de la formation",
    "enseignement primaire", "enseignement secondaire", "enseignement collégial",
    "enseignement qualifiant", "enseignement préscolaire", "éducation nationale",
    "académie régionale", "académie d'éducation", "direction provinciale",
    "établissement scolaire", "établissements scolaires", "école primaire",
    "collège", "lycée", "professeur des écoles", "enseignant du primaire",
    "enseignant du secondaire", "surveillant général", "inspecteur pédagogique",
)
TRAINING_INSTITUTION_TERMS = (
    "مكتب التكوين المهني وإنعاش الشغل",
    "مكتب التكوين المهني",
    "ofppt",
)
TRAINING_ROLE_TERMS = (
    "مكون", "مكونين", "مكون منشط", "مكونين منشطين",
    "formateur", "formateurs",
    "مستشار في التوجيه", "مستشاري التوجيه", "conseiller en orientation",
)
RELATED_EDUCATION_INSTITUTION_TERMS = (
    "مؤسسة محمد السادس للنهوض بالأعمال الاجتماعية للتربية والتكوين",
    "fondation mohammed vi de promotion des oeuvres sociales de l'education",
)
RELATED_EDUCATION_ROLE_TERMS = (
    "مسؤول المركز الثقافي",
    "responsable du centre culturel",
)
HIGHER_ED_TERMS = (
    "enseignement supérieur", "université", "universite", "universitaire",
    "universitaires", "faculté", "faculte", "maître de conférences",
    "maitre de conferences", "professeur universitaire", "école supérieure",
    "ecole superieure", "institut supérieur", "institut superieur",
    "école nationale de commerce", "encg", "est ",
)


def is_relevant_candidate(title, summary, category):
    """Accept school-system jobs and explicit vocational-training teaching roles."""
    if category != "jobs":
        return True
    text = re.sub(r"[\u064b-\u065f\u0670]", "", (title + " " + summary).casefold())
    has_school_context = any(term.casefold() in text for term in SCHOOL_CONTEXT_TERMS)
    has_higher_ed_context = any(term.casefold() in text for term in HIGHER_ED_TERMS)
    has_training_institution = any(term.casefold() in text for term in TRAINING_INSTITUTION_TERMS)
    has_training_role = any(term.casefold() in text for term in TRAINING_ROLE_TERMS)
    has_related_institution = any(term.casefold() in text for term in RELATED_EDUCATION_INSTITUTION_TERMS)
    has_related_role = (
        any(term.casefold() in text for term in RELATED_EDUCATION_ROLE_TERMS)
        or ("مسؤول" in text and ("مركز ثقافي" in text or "مراكز ثقافية" in text))
    )
    # Explicit school-system context takes precedence. For vocational training,
    # require a named institution plus an instructional/guidance role. For the
    # education-sector social foundation, only cultural-centre leadership roles
    # are included; unrelated office and technical vacancies remain excluded.
    if has_higher_ed_context and not has_school_context:
        return False
    return (
        has_school_context
        or (has_training_institution and has_training_role)
        or (has_related_institution and has_related_role)
    )

class PageParser(HTMLParser):
    def __init__(self, base_url):
        super().__init__(convert_charrefs=True)
        self.base_url = base_url
        self.links = []
        self.meta = {}
        self.times = []
        self.title_parts = []
        self.h1_parts = []
        self.paragraphs = []
        self.article_paragraphs = []
        self.semantic_depth = 0
        self.semantic_text_parts = []
        self.semantic_container_stack = []
        self.text_parts = []
        self._capture = None
        self._buf = []

    def handle_starttag(self, tag, attrs):
        a = {k.lower(): (v or "") for k, v in attrs}
        if tag.lower() in ("article", "main"):
            self.semantic_depth += 1
        elif tag.lower() in ("div", "section"):
            container_hint = " ".join((a.get("id", ""), a.get("class", ""), a.get("itemprop", ""))).casefold()
            is_notice_container = bool(re.search(
                r"(?:article|notice|announcement|content|detail|description|body|concours|avis|contenu|actualit|publication)",
                container_hint
            ))
            self.semantic_container_stack.append(is_notice_container)
            if is_notice_container:
                self.semantic_depth += 1
        if tag.lower() == "a" and a.get("href"):
            url = urllib.parse.urljoin(self.base_url, html.unescape(a["href"]).strip())
            self.links.append((clean(a.get("aria-label") or a.get("title") or ""), url))
            self._capture = "a"
            self._buf = []
        elif tag.lower() == "meta":
            key = (a.get("property") or a.get("name") or a.get("itemprop") or "").lower()
            val = a.get("content", "").strip()
            if key and val:
                self.meta[key] = val
        elif tag.lower() == "time":
            if a.get("datetime"):
                self.times.append(a["datetime"])
            self._capture = "time"
            self._buf = []
        elif tag.lower() in ("title", "h1", "p"):
            self._capture = tag.lower()
            self._buf = []

    def handle_data(self, data):
        if data and data.strip():
            self.text_parts.append(data.strip())
            # Some official portals render notice bodies as nested div/span
            # elements rather than paragraphs. Preserve text inside semantic
            # content containers so those pages still yield a real summary.
            if self.semantic_depth > 0:
                self.semantic_text_parts.append(data.strip())
        if self._capture:
            self._buf.append(data)

    def handle_endtag(self, tag):
        tag = tag.lower()
        if self._capture == tag:
            value = clean(" ".join(self._buf))
            if value:
                if tag == "title": self.title_parts.append(value)
                elif tag == "h1": self.h1_parts.append(value)
                elif tag == "p":
                    self.paragraphs.append(value)
                    if self.semantic_depth > 0:
                        self.article_paragraphs.append(value)
                elif tag == "a" and self.links:
                    label, url = self.links[-1]
                    self.links[-1] = (clean(label + " " + value, 500), url)
                elif tag == "time" and value:
                    self.times.append(value)
            self._capture = None
            self._buf = []
        if tag in ("div", "section") and self.semantic_container_stack:
            if self.semantic_container_stack.pop() and self.semantic_depth > 0:
                self.semantic_depth -= 1
        elif tag in ("article", "main") and self.semantic_depth > 0:
            self.semantic_depth -= 1

def structured_summary(raw_html):
    """Read explicit summary/body fields from JSON-LD and embedded JSON metadata."""
    values = []
    wanted = {"description", "articlebody", "article_body", "summary",
              "shortdescription", "abstract"}
    def visit(value):
        if isinstance(value, dict):
            for key, child in value.items():
                if key.casefold() in wanted and isinstance(child, str):
                    candidate = clean(child, 1800)
                    if len(candidate) >= 40 and not is_boilerplate_summary(candidate):
                        values.append(candidate)
                elif isinstance(child, (dict, list)):
                    visit(child)
        elif isinstance(value, list):
            for child in value:
                visit(child)
    for match in re.finditer(r"<script\b[^>]*>(.*?)</script\s*>", raw_html, re.I | re.S):
        source = html.unescape(match.group(1)).strip()
        if not source or not (source.startswith("{") or source.startswith("[")):
            continue
        try:
            visit(json.loads(source))
        except (ValueError, TypeError):
            continue
    # Prefer the most substantial explicit article description/body, not page-wide text.
    return max(values, key=len, default="")[:1800]


def page_metadata(body, url):
    parser = PageParser(url)
    parser.feed(body.decode("utf-8", errors="replace"))
    meta = parser.meta
    raw_html = body.decode("utf-8", errors="replace")
    title = clean(meta.get("og:title") or meta.get("twitter:title") or
                  (parser.h1_parts[0] if parser.h1_parts else "") or
                  (parser.title_parts[0] if parser.title_parts else ""), 500)
    # Prefer paragraphs inside semantic article/main containers. Many public
    # portals omit description meta tags but still render the actual notice body.
    body_paragraphs = parser.article_paragraphs or parser.paragraphs
    semantic_text = clean(" ".join(parser.semantic_text_parts), 1800)
    summary = clean(meta.get("description") or meta.get("og:description") or
                    meta.get("twitter:description") or structured_summary(raw_html) or
                    (" ".join(body_paragraphs[:4]) if body_paragraphs else semantic_text), 1800)
    # Some official notice pages expose their text only as generic nested elements
    # (without article/main, paragraphs, or recognizable semantic container names).
    # Use a cautious fallback from page text only when it contains substantial,
    # notice-specific wording; filter common navigation labels first.
    if not summary:
        navigation_noise = {
            "الرئيسية", "اتصل بنا", "اطرح سؤالا", "إستطلاع للرأي",
            "أسئلة متداولة", "الجدول الزمني للمباريات", "تسجيل", "دخول",
            "accueil", "contact", "faq", "connexion", "inscription",
            "menu", "recherche", "search", "home",
        }
        # Notice content can be split across many short span/div text nodes.
        # Filter navigation labels individually, then aggregate fragments before
        # measuring length so markup segmentation does not discard the notice body.
        fallback_parts = [
            part for part in parser.text_parts
            if len(clean(part, 500)) >= 3
            and clean(part, 500).casefold() not in navigation_noise
            and not is_boilerplate_summary(part)
        ]
        fallback_text = clean(" ".join(fallback_parts), 1800)
        notice_signal = re.search(
            r"(?:مباراة|توظيف|ترشيح|المترشح|شروط|ملف|منصب|concours|recrutement|candidat|"
            r"conditions|dossier|poste|examen|épreuve|formation)",
            fallback_text, re.I
        )
        if len(fallback_text) >= 120 and notice_signal:
            summary = fallback_text
    # Reject global contact-form boilerplate accidentally exposed as article metadata.
    if is_boilerplate_summary(summary):
        summary = ""
    date_value = (meta.get("article:published_time") or meta.get("datepublished") or
                  meta.get("datecreated") or meta.get("dc.date") or meta.get("pubdate") or
                  meta.get("date") or (parser.times[0] if parser.times else ""))
    if not date_value:
        # Structured metadata used by common government publishing systems.
        match = re.search(r'"(?:datePublished|datePosted|dateCreated)"\s*:\s*"([^"]+)"', raw_html, re.I)
        if match:
            date_value = match.group(1)
    if not date_value:
        # Only explicitly labelled publication dates count; closing dates do not.
        visible = clean(" ".join(parser.text_parts), 30000)
        labelled = re.search(
            r'(?:تاريخ\s+(?:النشر|الإعلان|الإصدار)|نشر\s+بتاريخ|date\s+de\s+publication|publié\s+le|mise\s+en\s+ligne|published\s+on|date\s+posted)\s*[:：-]?\s*((?:20\d{2}[-/.]\d{1,2}[-/.]\d{1,2})|(?:\d{1,2}[-/.]\d{1,2}[-/.]20\d{2}))',
            visible, re.I
        )
        if labelled:
            date_value = labelled.group(1)
    return title, summary, parse_date(date_value), parser.links

def extract_feed_entries(xml_bytes):
    root = ET.fromstring(xml_bytes)
    entries = []
    for node in root.iter():
        if node.tag.rsplit("}", 1)[-1].lower() not in ("item", "entry"):
            continue
        fields = {}
        for child in list(node):
            name = child.tag.rsplit("}", 1)[-1].lower()
            if name in ("title", "description", "summary", "content", "pubdate", "published", "updated", "link", "guid"):
                if name == "link" and child.attrib.get("href"):
                    fields[name] = child.attrib["href"]
                elif child.text and name not in fields:
                    fields[name] = child.text
        title = clean(fields.get("title", ""), 500)
        summary = clean(fields.get("description") or fields.get("summary") or fields.get("content") or "")
        link = fields.get("link") or fields.get("guid") or ""
        published = parse_date(fields.get("pubdate") or fields.get("published") or fields.get("updated"))
        if title and summary and link and published:
            entries.append((title, summary, link, published))
    return entries[:MAX_ITEMS_PER_SOURCE]

def discover_feeds(homepage, hosts, deadline=None):
    # One bounded attempt only: feeds and sitemap discovery provide independent fallbacks.
    body, _, final_url = get(homepage, hosts, deadline, max_attempts=1)
    parser = PageParser(final_url)
    parser.feed(body.decode("utf-8", errors="replace"))
    feeds = []
    # Parse feed declarations separately to keep this tolerant of attribute ordering.
    for tag in re.findall(r"<link\b[^>]*>", body.decode("utf-8", errors="replace"), re.I):
        rel = re.search(r'rel=["\']([^"\']+)', tag, re.I)
        typ = re.search(r'type=["\']([^"\']+)', tag, re.I)
        href = re.search(r'href=["\']([^"\']+)', tag, re.I)
        if rel and typ and href and "alternate" in rel.group(1).lower() and any(x in typ.group(1).lower() for x in ("rss", "atom", "xml")):
            candidate = urllib.parse.urljoin(final_url, html.unescape(href.group(1)))
            if safe_official_url(candidate, hosts):
                feeds.append(candidate)
    return body, final_url, list(dict.fromkeys(feeds))[:5]

def discover_sitemaps(homepage, hosts, deadline=None):
    # Probe the conventional sitemap first. robots.txt is optional metadata and
    # must never consume the source's remaining crawl budget on a slow host.
    conventional = urllib.parse.urljoin(homepage, "/sitemap.xml")
    urls = [conventional]
    found = []

    def inspect_sitemap(sitemap, request_deadline):
        body, _, _ = get(sitemap, hosts, request_deadline, max_attempts=1)
        root = ET.fromstring(body)
        matches = []
        for node in root.iter():
            if node.tag.rsplit("}", 1)[-1].lower() == "loc" and node.text:
                candidate = node.text.strip()
                path = urllib.parse.urlparse(candidate).path.casefold()
                if safe_official_url(candidate, hosts) and any(word in path for word in LISTING_WORDS):
                    matches.append(candidate)
        return matches

    if deadline is None or time.monotonic() < deadline:
        try:
            probe_deadline = min(deadline, time.monotonic() + 8) if deadline is not None else time.monotonic() + 8
            found.extend(inspect_sitemap(conventional, probe_deadline))
        except Exception as exc:
            print(f"INFO sitemap unavailable {conventional}: {exc}")

    # Only consult robots.txt if the conventional sitemap yielded no useful
    # listing URLs. Cap this optional request separately, including its retries.
    if not found and (deadline is None or time.monotonic() < deadline):
        robots = urllib.parse.urljoin(homepage, "/robots.txt")
        try:
            robots_deadline = min(deadline, time.monotonic() + 5) if deadline is not None else time.monotonic() + 5
            body, _, _ = get(robots, hosts, robots_deadline, max_attempts=1)
            for line in body.decode("utf-8", errors="replace").splitlines():
                if line.lower().startswith("sitemap:"):
                    candidate = line.split(":", 1)[1].strip()
                    if safe_official_url(candidate, hosts) and candidate not in urls:
                        urls.append(candidate)
        except Exception as exc:
            print(f"INFO robots.txt unavailable for {homepage}: {exc}")

    for sitemap in urls[1:]:
        if deadline is not None and time.monotonic() >= deadline:
            print(f"INFO sitemap discovery budget exhausted for {homepage}")
            break
        try:
            probe_deadline = min(deadline, time.monotonic() + 8) if deadline is not None else time.monotonic() + 8
            found.extend(inspect_sitemap(sitemap, probe_deadline))
        except Exception as exc:
            print(f"INFO sitemap unavailable {sitemap}: {exc}")
    return list(dict.fromkeys(found))

def prioritize_article_candidates(candidates):
    """Prefer official notice detail pages and discard account/navigation links."""
    account_markers = (
        "/المترشح/", "/المترشحين/", "/candidat/", "/candidats/",
        "/login", "/connexion", "/register", "/inscription", "/compte",
    )
    detail_markers = ("/details/", "/detail/", "/تفاصيل/")
    detail_labels = ("détails", "details", "تفاصيل")
    eligible = []
    for candidate in dict.fromkeys(candidates):
        url, label, hinted_category = candidate
        path = urllib.parse.urlparse(url).path.casefold()
        if any(marker in path for marker in account_markers):
            continue
        is_detail = (any(marker in path for marker in detail_markers)
                     or any(marker in (label or "").casefold() for marker in detail_labels))
        eligible.append((0 if is_detail else 1, candidate))
    eligible.sort(key=lambda item: (item[0], item[1][0]))
    return [candidate for _, candidate in eligible]


def homepage_candidates(homepage, hosts):
    """Try only the configured www/non-www aliases for the same official host."""
    parsed = urllib.parse.urlparse(homepage)
    current = (parsed.hostname or "").casefold()
    root = current[4:] if current.startswith("www.") else current
    candidates = [homepage]
    for host in sorted(hosts):
        normalized = host.casefold()
        normalized_root = normalized[4:] if normalized.startswith("www.") else normalized
        if normalized_root == root and normalized != current:
            candidates.append(parsed._replace(netloc=host).geturl())
    return list(dict.fromkeys(candidates))


def listing_link_count(body, base_url, hosts):
    parser = PageParser(base_url)
    parser.feed(body.decode("utf-8", errors="replace"))
    count = 0
    for label, url in parser.links:
        signal = (label + " " + urllib.parse.urlparse(url).path).casefold()
        if safe_official_url(url, hosts) and any(word in signal for word in LISTING_WORDS):
            count += 1
    return count


def collect_source(source, now):
    hosts = set(source["allowed_hosts"])
    categories = source["categories"]
    items = []
    seen_urls = set()
    deadline = time.monotonic() + SOURCE_TIME_BUDGET
    home_body, home_url, feeds = b"", source["homepage"], []
    sitemap_urls = []
    selected_host = None
    first_successful_homepage = None

    # The configured www/non-www aliases are independent entry points. If
    # one host stalls or exposes no listing paths, probe its explicitly
    # allowlisted sibling before declaring the source empty.
    candidates = homepage_candidates(source["homepage"], hosts)
    for candidate in candidates:
        if time.monotonic() >= deadline:
            print(f"WARN {source['name']}: source budget exhausted before probing {candidate}")
            break
        candidate_sitemaps = discover_sitemaps(candidate, hosts, deadline)
        candidate_body, candidate_url, candidate_feeds = b"", candidate, []
        try:
            homepage_deadline = min(deadline, time.monotonic() + HOMEPAGE_TIME_BUDGET)
            candidate_body, candidate_url, candidate_feeds = discover_feeds(
                candidate, hosts, homepage_deadline
            )
        except Exception as exc:
            print(f"WARN {source['name']}: homepage probe failed host={urllib.parse.urlparse(candidate).hostname}: {type(exc).__name__}: {exc}")

        links_found = listing_link_count(candidate_body, candidate_url, hosts) if candidate_body else 0
        print(
            f"INFO source probe: name={source['name']}; host={urllib.parse.urlparse(candidate).hostname}; "
            f"sitemap_listings={len(candidate_sitemaps)}; feeds={len(candidate_feeds)}; "
            f"listing_links={links_found}"
        )
        sitemap_urls.extend(candidate_sitemaps)
        sitemap_urls = list(dict.fromkeys(sitemap_urls))
        if candidate_body and first_successful_homepage is None:
            first_successful_homepage = (candidate_body, candidate_url)
        if candidate_feeds or candidate_sitemaps or links_found:
            home_body, home_url, feeds = candidate_body, candidate_url, candidate_feeds
            selected_host = candidate
            break

    if selected_host is None and first_successful_homepage is not None:
        home_body, home_url = first_successful_homepage
        print(f"WARN {source['name']}: no listing discovery on configured aliases; using first reachable homepage for bounded link inspection")
    elif selected_host:
        print(f"INFO {source['name']}: selected official entry point {selected_host}")
    else:
        print(f"WARN {source['name']}: no configured official homepage alias was reachable")

    # Prefer official feeds when available.
    for feed_url in feeds:
        if time.monotonic() >= deadline:
            print(f"INFO source time budget exhausted before feed inspection: {source['name']}")
            break
        try:
            body, _, final_url = get(feed_url, hosts, deadline)
            for title, summary, raw_url, published in extract_feed_entries(body):
                url = urllib.parse.urljoin(final_url, raw_url)
                category = category_for(title, summary, categories)
                if (category and is_relevant_candidate(title, summary, category) and
                    safe_official_url(url, hosts) and
                    now - timedelta(days=MAX_AGE_DAYS) <= published <= now + timedelta(days=1)):
                    items.append((title, summary, url, published, category))
                    seen_urls.add(url)
        except Exception as exc:
            print(f"SKIP official feed {feed_url}: {exc}")

    # HTML fallback: discover official news/listing pages from homepage and sitemap.
    candidate_pages = []
    home_parser = PageParser(home_url)
    home_parser.feed(home_body.decode("utf-8", errors="replace"))
    for label, url in home_parser.links:
        path = urllib.parse.urlparse(url).path.casefold()
        signal = (label + " " + path).casefold()
        if safe_official_url(url, hosts) and any(word in signal for word in LISTING_WORDS):
            hint = category_for(label, path, categories)
            candidate_pages.append((url, hint))
    for url in sitemap_urls:
        candidate_pages.append((url, category_for("", url, categories)))
    unique_pages = {}
    for url, hint in candidate_pages:
        unique_pages.setdefault(url, hint)
        if not unique_pages[url] and hint:
            unique_pages[url] = hint
    candidate_pages = list(unique_pages.items())[:8]
    article_candidates = []
    document_candidates = []

    # Category-specific official listing pages are explicit discovery entry points.
    # They are validated against the same HTTPS host allowlist as every other URL.
    for page in source.get("listing_pages", []):
        page_url = page.get("url", "") if isinstance(page, dict) else ""
        page_category = page.get("category", "") if isinstance(page, dict) else ""
        if page_category in categories and safe_official_url(page_url, hosts):
            candidate_pages.append((page_url, page_category))

    for listing_url, navigation_category in candidate_pages:
        if time.monotonic() >= deadline:
            print(f"INFO source time budget exhausted during listing discovery: {source['name']}")
            break
        try:
            body, _, final_url = get(listing_url, hosts, deadline)
            title, summary, published, links = page_metadata(body, final_url)
            category = category_for(title, summary, categories)
            if category and is_relevant_candidate(title, summary, category) and published and summary and final_url not in seen_urls:
                items.append((title, summary, final_url, published, category))
                seen_urls.add(final_url)
            listing_category = (navigation_category or category or
                                category_for("", listing_url, categories))
            eligible_links = sum(
                1 for _, link_url in links
                if safe_official_url(link_url, hosts)
                and link_url != final_url
                and not urllib.parse.urlparse(link_url).path.casefold().endswith(
                    (".doc", ".docx", ".xls", ".xlsx", ".zip", ".jpg", ".png")
                )
                and urllib.parse.urlparse(link_url).path.casefold() not in ("", "/", "/fr", "/ar", "/en")
            )
            print(f"INFO listing {final_url}: title={title[:100]!r}; category={listing_category!r}; links={len(links)}; eligible_same_host_links={eligible_links}")
            for label, url in links:
                parsed_path = urllib.parse.urlparse(url).path.casefold()
                is_pdf = parsed_path.endswith(".pdf")
                is_other_document = parsed_path.endswith((".doc", ".docx", ".xls", ".xlsx", ".zip", ".jpg", ".png"))
                is_navigation = parsed_path in ("", "/", "/fr", "/ar", "/en")
                hinted = listing_category or category_for(label, "", categories)
                if safe_official_url(url, hosts) and url != final_url and not is_navigation:
                    if is_pdf:
                        document_candidates.append((url, label, hinted))
                    elif not is_other_document:
                        article_candidates.append((url, label, hinted))
        except Exception as exc:
            print(f"SKIP official listing {listing_url}: {exc}")

    for url, anchor_title, hinted_category in prioritize_article_candidates(article_candidates)[:MAX_PAGES_PER_SOURCE]:
        if time.monotonic() >= deadline:
            print(f"INFO source time budget exhausted during article inspection: {source['name']}")
            break
        if url in seen_urls:
            continue
        try:
            body, content_type, final_url = get(url, hosts, deadline)
            if "html" not in content_type and not body.lstrip().lower().startswith((b"<!doctype html", b"<html")):
                continue
            title, summary, published, _ = page_metadata(body, final_url)
            title = title or anchor_title
            category = hinted_category or category_for(title, summary, categories)
            in_window = bool(published and now - timedelta(days=MAX_AGE_DAYS) <= published <= now + timedelta(days=1))
            accepted = bool(title and summary and published and category and
                            is_relevant_candidate(title, summary, category) and
                            in_window and final_url not in seen_urls)
            if accepted:
                items.append((title, summary, final_url, published, category))
                seen_urls.add(final_url)
            else:
                missing = []
                if not title: missing.append("title")
                if not summary: missing.append("summary")
                if not published: missing.append("publication_date")
                if published and not in_window: missing.append("date_outside_90_day_window")
                if not category: missing.append("category")
                if final_url in seen_urls: missing.append("duplicate")
                print(f"INFO article rejected: url={final_url}; title={title[:100]!r}; date={published.isoformat() if published else None}; category={category!r}; missing={','.join(missing)}")
        except Exception as exc:
            print(f"SKIP official article {url}: {exc}")

    for url, anchor_title, hinted_category in document_candidates[:MAX_PAGES_PER_SOURCE]:
        if time.monotonic() >= deadline:
            print(f"INFO source time budget exhausted during PDF inspection: {source['name']}")
            break
        if url in seen_urls:
            continue
        try:
            body, content_type, final_url = get(url, hosts, deadline)
            if "pdf" not in content_type and not body.lstrip().startswith(b"%PDF"):
                continue
            title, summary, published, _ = pdf_metadata(body, final_url, anchor_title)
            category = hinted_category or category_for(title, summary, categories)
            in_window = bool(published and now - timedelta(days=MAX_AGE_DAYS) <= published <= now + timedelta(days=1))
            accepted = bool(title and summary and published and category and
                            is_relevant_candidate(title, summary, category) and
                            in_window and final_url not in seen_urls)
            if accepted:
                items.append((title, summary, final_url, published, category))
                seen_urls.add(final_url)
            else:
                print(
                    f"INFO PDF rejected: url={final_url}; title={title[:100]!r}; "
                    f"date={published.isoformat() if published else None}; "
                    f"category={category!r}; text_chars={len(summary)}"
                )
        except Exception as exc:
            print(f"SKIP official PDF {url}: {type(exc).__name__}: {exc}")

    print(f"SOURCE {source['name']}: {len(items)} verified candidate(s); feeds={len(feeds)}, listing_pages={len(candidate_pages)}, pdf_links={len(document_candidates)}; probed_hosts={len(candidates)}")
    return items

def is_valid_publication_date(value):
    """Return whether an archived publication date is a real ISO calendar date."""
    try:
        date.fromisoformat(str(value))
        return True
    except (TypeError, ValueError):
        return False


def is_within_publication_window(value, now):
    """Accept newly discovered announcements within 90 days, not future-dated items."""
    try:
        published = date.fromisoformat(str(value))
    except (TypeError, ValueError):
        return False
    today = now.astimezone(timezone.utc).date()
    return today - timedelta(days=MAX_AGE_DAYS) <= published <= today + timedelta(days=1)


def field_language(value):
    return "ar" if ARABIC_RE.search(value or "") else "fr" if value else ""


def normalize_item_languages(item):
    """Assign each original title/summary to its actual script, not page locale."""
    for field in ("title", "summary"):
        arabic_key, french_key = f"{field}_ar", f"{field}_fr"
        values = [item.get(arabic_key, ""), item.get(french_key, "")]
        item[arabic_key] = next((v for v in values if v and field_language(v) == "ar"), "")
        item[french_key] = next((v for v in values if v and field_language(v) == "fr"), "")
    parts = [p.casefold() for p in urllib.parse.urlparse(item.get("url", "")).path.split("/") if p]
    locale = next((p for p in parts if p in ("ar", "fr")), "")
    if locale:
        item["original_language"] = locale
    elif item.get("original_language") not in ("ar", "fr"):
        item["original_language"] = field_language(item.get("title_ar") or item.get("title_fr")) or "fr"
    return item


def merge_bilingual_items(records):
    """Merge same-notice language URLs while preserving each field's real language."""
    uuid_re = re.compile(
        r"(?i)([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})"
    )
    groups = {}
    for raw_item in records:
        item = normalize_item_languages(dict(raw_item))
        match = uuid_re.search(urllib.parse.urlparse(item.get("url", "")).path)
        identity = (item.get("date"), item.get("source"),
                    match.group(1).lower() if match else item.get("url"))
        groups.setdefault(identity, []).append(item)

    merged = []
    for group in groups.values():
        item = dict(group[0])
        for field in ("title", "summary"):
            for language in ("ar", "fr"):
                key = f"{field}_{language}"
                candidates = [x.get(key, "") for x in group if x.get(key)]
                item[key] = max(candidates, key=len, default="")
        # Prefer an Arabic URL when it exists, otherwise retain the French URL.
        preferred = next((x for x in group if x.get("original_language") == "ar"), group[0])
        item["url"] = preferred.get("url", item.get("url", ""))
        item["original_language"] = preferred.get("original_language", "fr")
        merged.append(item)
    return merged

def validate_source_connectivity(config):
    """Fail only when every configured official source is unreachable."""
    sources = config.get("feeds", [])
    unavailable = [
        source["name"] for source in sources
        if not (set(source.get("allowed_hosts", [])) & REACHABLE_HOSTS)
    ]
    if unavailable:
        print("WARN official sources unreachable: " + "; ".join(unavailable))
    if sources and len(unavailable) == len(sources):
        raise RuntimeError(
            "All configured official education sources are unreachable; "
            "the existing feed was left untouched."
        )


def main():
    config = json.loads(REGISTRY.read_text(encoding="utf-8"))
    REACHABLE_HOSTS.clear()
    now = datetime.now(timezone.utc)
    current = json.loads(OUTPUT.read_text(encoding="utf-8")) if OUTPUT.exists() else {"items": []}
    # Drop previously retained records whose descriptions were actually site-wide
    # contact-form boilerplate, not summaries of the announcements.
    # The 90-day window limits discovery of new notices; it must not erase
    # older verified records from the full archive on every scheduled run.
    items = [
        x for x in current.get("items", [])
        if isinstance(x, dict) and is_valid_publication_date(x.get("date"))
        and not is_boilerplate_summary(x.get("summary_ar", ""))
        and not is_boilerplate_summary(x.get("summary_fr", ""))
        and (x.get("category") != "jobs" or is_relevant_candidate(
            x.get("title_ar", "") or x.get("title_fr", ""),
            x.get("summary_ar", "") or x.get("summary_fr", ""),
            "jobs"
        ))
    ]
    removed = len(current.get("items", [])) - len(items)
    if removed:
        print(f"Education updates collector: removed {removed} item(s) with boilerplate summaries")
    seen = {(x.get("date"), x.get("url")) for x in items if isinstance(x, dict)}
    added = 0
    for source in config["feeds"]:
        for title, summary, url, published, category in collect_source(source, now):
            date = published.date().isoformat()
            if (date, url) in seen:
                continue
            path_parts = [part.casefold() for part in urllib.parse.urlparse(url).path.split("/") if part]
            locale = next((part for part in path_parts if part in ("ar", "fr")), "")
            language = locale or ("ar" if ARABIC_RE.search(title) else "fr")
            # Classify title and summary independently: official pages may mix languages.
            items.append({
                "title_ar": title if ARABIC_RE.search(title) else "",
                "title_fr": title if title and not ARABIC_RE.search(title) else "",
                "summary_ar": summary if ARABIC_RE.search(summary) else "",
                "summary_fr": summary if summary and not ARABIC_RE.search(summary) else "",
                "source": source["name"], "category": category,
                "date": date, "url": url, "original_language": language
            })
            seen.add((date, url))
            added += 1
    validate_source_connectivity(config)
    items = merge_bilingual_items(items)
    items.sort(key=lambda item: (item.get("date", ""), item.get("url", "")), reverse=True)
    payload = {"items": items[:250]}
    OUTPUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Education updates collector: added {added}; total retained {len(payload['items'])}")

if __name__ == "__main__":
    main()
