#!/usr/bin/env python3
"""Check source/built JSON, script syntax, asset paths, mandatory load order and the strict CSP lock-in."""
import argparse
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import subprocess
from urllib.parse import unquote, urlsplit
from site_files import site_files

# Floating jsDelivr versions (@2, @latest) silently upgrade production code.
FLOATING_CDN_RE = re.compile(r"cdn\.jsdelivr\.net/npm/\S+?@(\d+)(?!\.\d+\.\d+)")
SRI_TOKEN_RE = re.compile(r"sha(256|384|512)-[A-Za-z0-9+/]+={0,2}")

# CSP wave-3 lock-in: deployed pages keep a strict policy with no
# executable inline scripts. Exempt basenames: the search-engine
# verification file (its content must stay exact) and the local-only
# test runner.
CSP_EXEMPT_BASENAMES = {"googlea1bf7f405b31cf81.html", "test-runner.html"}
# The lock-in covers deployed application pages (site root, training
# stubs, professional-exam). Content pages generated at build time by
# _tools generators / README sources (svt/, exercices/, resumes/,
# ressources/, ...) are inventoried as a follow-up wave, not yet.
CSP_APP_PARENT_DIRS = {".", "training", "professional-exam"}

class PageParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.assets = []
        self.external_scripts = []
        self.inline_handlers = []
        self.inline = []
        self.csp_metas = []
        self.script = None
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        for attr in attrs:
            if re.fullmatch(r"on[a-zA-Z]+", attr):
                self.inline_handlers.append((tag, attr))
        if tag == "meta" and attrs.get("http-equiv", "").lower() == "content-security-policy":
            self.csp_metas.append(attrs.get("content", ""))
        if tag == "script":
            if attrs.get("src"):
                self.assets.append(("script", attrs["src"]))
                if urlsplit(attrs["src"]).scheme in ("http", "https"):
                    self.external_scripts.append((
                        attrs["src"],
                        attrs.get("integrity") or "",
                        attrs.get("crossorigin") or "",
                    ))
            elif attrs.get("type", "").lower() in ("", "text/javascript", "application/javascript", "module"):
                self.script = [attrs.get("type", ""), ""]
        elif tag == "link" and "stylesheet" in attrs.get("rel", "").split() and attrs.get("href"):
            self.assets.append(("stylesheet", attrs["href"]))
    def handle_data(self, data):
        if self.script is not None:
            self.script[1] += data
    def handle_endtag(self, tag):
        if tag == "script" and self.script is not None:
            self.inline.append(self.script)
            self.script = None

def check(root, built=False):
    root = Path(root).resolve()
    failures = []
    if not (root / "index.html").is_file():
        return [f"Missing application entrypoint: {root}/index.html"]
    files = list(site_files(root))
    if built:
        documents_dir = root / "documents"
        if documents_dir.exists():
            failures.append("Built Pages artifact must not contain the documents/ directory")
        fiches_dir = root / "fiches"
        if fiches_dir.exists():
            failures.append("Built Pages artifact must not contain the teacher-only fiches/ directory")
        sitemap_path = root / "sitemap.xml"
        if not sitemap_path.is_file():
            failures.append("Built Pages artifact is missing sitemap.xml")
        elif "/fiches/" in sitemap_path.read_text(encoding="utf-8"):
            failures.append("Built Pages sitemap must not expose teacher-only fiches/ paths")
        manifest_path = root / "manifest.json"
        if not manifest_path.is_file():
            failures.append("Built Pages artifact is missing manifest.json")
        else:
            try:
                manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
                tree = manifest.get("tree", {})
                if not isinstance(tree, dict):
                    failures.append("Built Pages manifest tree must be a JSON object")
                if isinstance(tree, dict) and "documents" in tree:
                    failures.append("Built Pages manifest must not expose the documents/ directory")
                if isinstance(tree, dict) and "fiches" in tree:
                    failures.append("Built Pages manifest must not expose the teacher-only fiches/ directory")
                if manifest.get("excluded_from_public_manifest") != ["fiches"]:
                    failures.append("Built Pages manifest must explicitly declare the excluded teacher-only fiches/ source")
            except (ValueError, UnicodeError) as error:
                failures.append(f"manifest.json: cannot verify private documents exclusion: {error}")
    for path in files:
        if path.suffix == ".json" and (built or path.name != "content.json"):
            try:
                json.loads(path.read_text(encoding="utf-8"))
            except (ValueError, UnicodeError) as error:
                failures.append(f"{path.relative_to(root)}: invalid JSON: {error}")
        if path.suffix == ".js":
            result = subprocess.run(["node", "--check", str(path)], capture_output=True, text=True)
            if result.returncode:
                failures.append(f"{path.relative_to(root)}: {result.stderr.strip()}")
            text = path.read_text(encoding="utf-8", errors="replace")
            if FLOATING_CDN_RE.search(text):
                failures.append(f"{path.relative_to(root)}: floating CDN version; pin exact x.y.z jsDelivr URLs")
            if "cdn.jsdelivr.net" in text and "integrity" not in text:
                failures.append(f"{path.relative_to(root)}: jsDelivr loader without SRI integrity")
    for page in (path for path in files if path.suffix == ".html"):
        parser = PageParser()
        page_text = page.read_text(encoding="utf-8")
        parser.feed(page_text)
        # The CSP meta legitimately names jsDelivr as an allowed source;
        # it is a policy declaration, not a script load, so exclude it.
        scan_text = re.sub(
            r'<meta[^>]*http-equiv\s*=\s*["\']Content-Security-Policy["\'][^>]*>',
            "", page_text, flags=re.I,
        )
        if FLOATING_CDN_RE.search(scan_text):
            failures.append(f"{page.relative_to(root)}: floating CDN version; pin exact x.y.z jsDelivr URLs")
        if "cdn.jsdelivr.net" in scan_text and "integrity" not in scan_text:
            failures.append(f"{page.relative_to(root)}: jsDelivr loader without SRI integrity")
        for tag, attr in parser.inline_handlers:
            failures.append(f"{page.relative_to(root)}: inline event handler <{tag} {attr}=...>; use addEventListener")
        if page.name not in CSP_EXEMPT_BASENAMES and page.parent.relative_to(root).as_posix() in CSP_APP_PARENT_DIRS:
            for kind, code in parser.inline:
                if code.strip():
                    failures.append(f"{page.relative_to(root)}: executable inline script (type={kind or 'classic'}); extract it to a same-origin file")
            if len(parser.csp_metas) != 1:
                failures.append(f"{page.relative_to(root)}: expected exactly one Content-Security-Policy meta, found {len(parser.csp_metas)}")
            else:
                for directive in parser.csp_metas[0].split(";"):
                    tokens = directive.split()
                    if tokens and tokens[0].lower() == "script-src":
                        for bad in ("'unsafe-inline'", "'unsafe-eval'"):
                            if bad in tokens:
                                failures.append(f"{page.relative_to(root)}: CSP script-src must not allow {bad}")
        for src, integrity, crossorigin in parser.external_scripts:
            tokens = integrity.split()
            if not tokens or any(SRI_TOKEN_RE.fullmatch(token) is None for token in tokens):
                failures.append(f"{page.relative_to(root)}: external script without valid SRI integrity: {src}")
            if crossorigin != "anonymous":
                failures.append(f"{page.relative_to(root)}: external script without crossorigin=anonymous: {src}")
        for kind, url in parser.assets:
            parsed = urlsplit(url)
            if parsed.scheme or parsed.netloc or not parsed.path:
                continue
            clean = unquote(parsed.path)
            target = (root / clean.lstrip("/") if clean.startswith("/") else page.parent / clean).resolve()
            if not target.is_relative_to(root) or not target.is_file():
                failures.append(f"{page.relative_to(root)}: missing {kind}: {url}")
        for number, (kind, code) in enumerate(parser.inline, 1):
            command = ["node", "--check"]
            if kind == "module":
                command += ["--input-type=module"]
            result = subprocess.run(command, input=code, text=True, capture_output=True)
            if result.returncode:
                failures.append(f"{page.relative_to(root)}: inline script {number}: {result.stderr.strip()}")
        if page == root / "index.html":
            ordered = [urlsplit(url).path.lstrip("./") for kind, url in parser.assets if kind == "script"]
            for before, after in (("student-space.js", "student-account.js"), ("student-account.js", "student-space-continue.js")):
                if before not in ordered or after not in ordered:
                    failures.append(f"index.html: required scripts missing: {before}, {after}")
                elif ordered.index(before) >= ordered.index(after):
                    failures.append(f"index.html: {before} must precede {after}")
    return failures

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", nargs="?", default=".")
    parser.add_argument("--built", action="store_true")
    args = parser.parse_args()
    failures = check(args.root, args.built)
    if failures:
        raise SystemExit("Site validation failed:\n" + "\n".join(failures))
    print("Site JSON, JavaScript (including inline scripts), asset paths and script order passed.")
