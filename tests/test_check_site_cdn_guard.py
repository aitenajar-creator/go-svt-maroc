#!/usr/bin/env python3
"""Tests for the CDN pinning/SRI regression guard in scripts/check-site.py."""
import importlib.util
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
SPEC = importlib.util.spec_from_file_location(
    "check_site", ROOT / "scripts" / "check-site.py"
)
CHECK_SITE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(CHECK_SITE)

INDEX = """<!doctype html>
<script src="student-space.js"></script>
<script src="student-account.js"></script>
<script src="student-space-continue.js"></script>
{extra}
"""


def build_tree(extra_index="", app_js="", page_html=""):
    tmp = tempfile.TemporaryDirectory()
    root = Path(tmp.name)
    (root / "index.html").write_text(INDEX.format(extra=extra_index), encoding="utf-8")
    for name in ("student-space.js", "student-account.js", "student-space-continue.js"):
        (root / name).write_text("", encoding="utf-8")
    (root / "app.js").write_text(app_js, encoding="utf-8")
    if page_html:
        (root / "page.html").write_text(page_html, encoding="utf-8")
    return tmp, root


class CdnGuardTests(unittest.TestCase):
    def failures(self, **kwargs):
        tmp, root = build_tree(**kwargs)
        self.addCleanup(tmp.cleanup)
        return CHECK_SITE.check(root)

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
            '<script src="https://cdn.jsdelivr.net/npm/some-lib@1.2.3/lib.js" '
            'integrity="sha384-abcDEF123+/=" crossorigin="anonymous"></script>'
        ))
        self.assertEqual(failures, [])


if __name__ == "__main__":
    unittest.main()
