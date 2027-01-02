#!/usr/bin/env python3
"""Tests for the CDN pinning/SRI regression guard in scripts/check-site.py."""
import importlib.util
import sys
import tempfile
import json
import re
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
SPEC = importlib.util.spec_from_file_location(
    "check_site", ROOT / "scripts" / "check-site.py"
)
CHECK_SITE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(CHECK_SITE)

INDEX = """<!doctype html>
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'">
<script src="student-space.js"></script>
<script src="student-account.js"></script>
<script src="student-space-continue.js"></script>
{extra}
"""


def build_tree(extra_index="", app_js="", page_html="", page_relpath="page.html", built_files=False):
    tmp = tempfile.TemporaryDirectory()
    root = Path(tmp.name)
    (root / "index.html").write_text(INDEX.format(extra=extra_index), encoding="utf-8")
    for name in ("student-space.js", "student-account.js", "student-space-continue.js"):
        (root / name).write_text("", encoding="utf-8")
    (root / "app.js").write_text(app_js, encoding="utf-8")
    if page_html:
        target = root / page_relpath
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(page_html, encoding="utf-8")
    if built_files:
        (root / "sitemap.xml").write_text('<?xml version="1.0"?><urlset></urlset>', encoding="utf-8")
        (root / "manifest.json").write_text(
            json.dumps({"tree": {}, "excluded_from_public_manifest": ["fiches"]}), encoding="utf-8")
    return tmp, root


class CdnGuardTests(unittest.TestCase):
    def failures(self, built=False, **kwargs):
        tmp, root = build_tree(built_files=built, **kwargs)
        self.addCleanup(tmp.cleanup)
        # The fixture page (page.html) stands in for an application
        # page; index.html is already in the real set.
        with patch.object(CHECK_SITE, "CSP_APP_PAGES", CHECK_SITE.CSP_APP_PAGES | {"page.html"}):
            return CHECK_SITE.check(root, built=built)

    def test_clean_tree_passes(self):
        self.assertEqual(self.failures(app_js="const x = 1;\n"), [])

    def test_floating_jsdelivr_version_in_js_is_rejected(self):
        failures = self.failures(app_js=(
            "script.src = 'https://cdn.jsdelivr.net/npm/some-lib@2/lib.js';\n"
            "script.integrity = 'sha384-abc';\n"
        ))
        self.assertTrue(any("floating CDN version" in f for f in failures), failures)

    def test_jsdelivr_loader_without_integrity_is_rejected(self):
        failures = self.failures(app_js=(
            "script.src = 'https://cdn.jsdelivr.net/npm/some-lib@1.2.3/lib.js';\n"
        ))
        self.assertTrue(any("without SRI integrity" in f for f in failures), failures)

    def test_external_script_without_sri_is_rejected(self):
        failures = self.failures(page_html=(
            '<script src="https://cdn.jsdelivr.net/npm/some-lib@1.2.3/lib.js"></script>'
        ))
        self.assertTrue(any("without valid SRI integrity" in f for f in failures), failures)

    def test_external_script_without_crossorigin_is_rejected(self):
        failures = self.failures(page_html=(
            '<script src="https://cdn.jsdelivr.net/npm/some-lib@1.2.3/lib.js" '
            'integrity="sha384-abcDEF123+/="></script>'
        ))
        self.assertTrue(any("crossorigin=anonymous" in f for f in failures), failures)

    def test_inline_event_handler_attribute_is_rejected(self):
        failures = self.failures(page_html='<button type="button" onclick="go()">x</button>')
        self.assertTrue(any("inline event handler" in f for f in failures), failures)

    def test_csp_meta_naming_jsdelivr_is_not_a_loader(self):
        failures = self.failures(page_html=(
            '<meta http-equiv="Content-Security-Policy" '
            'content="script-src \'self\' https://cdn.jsdelivr.net">'
        ))
        self.assertEqual(failures, [])

    def test_pinned_script_with_sri_passes(self):
        failures = self.failures(page_html=(
            '<meta http-equiv="Content-Security-Policy" content="script-src \'self\'">'
            '<script src="https://cdn.jsdelivr.net/npm/some-lib@1.2.3/lib.js" '
            'integrity="sha384-abcDEF123+/=" crossorigin="anonymous"></script>'
        ))
        self.assertEqual(failures, [])


    def test_executable_inline_script_is_rejected(self):
        failures = self.failures(page_html="<script>var x = 1;</script>")
        self.assertTrue(any("executable inline script" in f for f in failures), failures)

    def test_missing_csp_meta_is_rejected(self):
        failures = self.failures(page_html="<p>hello</p>")
        self.assertTrue(any("exactly one Content-Security-Policy meta" in f for f in failures), failures)

    def test_csp_unsafe_inline_is_rejected(self):
        failures = self.failures(page_html=(
            '<meta http-equiv="Content-Security-Policy" '
            'content="script-src \'self\' \'unsafe-inline\'">'
        ))
        self.assertTrue(any("must not allow 'unsafe-inline'" in f for f in failures), failures)

    def test_csp_unsafe_eval_is_rejected(self):
        failures = self.failures(page_html=(
            '<meta http-equiv="Content-Security-Policy" '
            'content="script-src \'self\' \'unsafe-eval\'">'
        ))
        self.assertTrue(any("must not allow 'unsafe-eval'" in f for f in failures), failures)

    def test_json_ld_block_is_not_an_executable_inline_script(self):
        failures = self.failures(page_html=(
            '<meta http-equiv="Content-Security-Policy" content="script-src \'self\'">'
            '<script type="application/ld+json">{"@context": "https://schema.org"}</script>'
        ))
        self.assertEqual(failures, [])

    def test_jekyll_converted_page_outside_app_scope_is_not_enforced(self):
        failures = self.failures(
            page_html="<script>var x = 1;</script>",
            page_relpath="exercices/arabe/index.html",
        )
        self.assertEqual(failures, [])

    def test_verification_file_is_exempt_from_lock_in(self):
        failures = self.failures(
            page_html="<script>var x = 1;</script>",
            page_relpath="googlea1bf7f405b31cf81.html",
        )
        self.assertEqual(failures, [])

    def test_app_page_set_matches_browser_gate(self):
        spec = (ROOT / "tests" / "browser" / "csp.spec.cjs").read_text(encoding="utf-8")
        match = re.search(r"const CSP_PAGES = \[(.*?)\];", spec, re.S)
        self.assertIsNotNone(match)
        listed = set(re.findall(r"'([^']+\.html)'", match.group(1)))
        self.assertEqual(listed, set(CHECK_SITE.CSP_APP_PAGES))

    def test_generated_svt_page_is_enforced_by_prefix(self):
        failures = self.failures(
            page_html="<script>var x = 1;</script>",
            page_relpath="svt/quiz/index.html",
        )
        self.assertTrue(any("executable inline script" in f for f in failures), failures)
        self.assertTrue(any("exactly one Content-Security-Policy meta" in f for f in failures), failures)

    def test_built_scan_enforces_converted_pages(self):
        failures = self.failures(
            built=True,
            page_html="<script>var x = 1;</script>",
            page_relpath="docs/example/index.html",
        )
        self.assertTrue(any("executable inline script" in f for f in failures), failures)
        self.assertTrue(any("exactly one Content-Security-Policy meta" in f for f in failures), failures)

    def test_built_scan_allows_compliant_converted_page(self):
        failures = self.failures(
            built=True,
            page_html=(
                '<meta http-equiv="Content-Security-Policy" content="script-src \'self\'">'
                '<script src="/app.js"></script>'
            ),
            page_relpath="docs/example/index.html",
        )
        self.assertEqual(failures, [])

    def test_markdown_sources_have_no_raw_inline_scripts(self):
        excluded = {"design-upgrade-v2", "node_modules", "_tools", "tests",
                    "scripts", "supabase", "documents", "fiches", ".git"}
        offenders = []
        for md in sorted(ROOT.rglob("*.md")):
            if excluded.intersection(md.relative_to(ROOT).parts):
                continue
            in_fence = False
            for line in md.read_text(encoding="utf-8", errors="replace").splitlines():
                if line.lstrip().startswith("```"):
                    in_fence = not in_fence
                    continue
                if in_fence:
                    continue
                if re.search(r"<script[\s>]", re.sub(r"`[^`]*`", "", line), re.I):
                    offenders.append(str(md.relative_to(ROOT)))
                    break
        self.assertEqual(offenders, [])

    def test_prose_jsdelivr_mention_is_not_a_loader(self):
        failures = self.failures(page_html=(
            '<meta http-equiv="Content-Security-Policy" content="script-src \'self\'">'
            "<p>Scripts are loaded from cdn.jsdelivr.net with pinned versions.</p>"
        ))
        self.assertEqual(failures, [])

    def test_floating_jsdelivr_script_in_html_is_rejected(self):
        failures = self.failures(page_html=(
            '<meta http-equiv="Content-Security-Policy" content="script-src \'self\'">'
            '<script src="https://cdn.jsdelivr.net/npm/some-lib@2/lib.js" '
            'integrity="sha384-abcDEF123+/=" crossorigin="anonymous"></script>'
        ))
        self.assertTrue(any("floating CDN version" in f for f in failures), failures)


if __name__ == "__main__":
    unittest.main()
