#!/usr/bin/env python3
"""Tests for manual education notice URL duplicate normalization."""
import importlib.util
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location(
    "manual_education_update", ROOT / "scripts" / "add-manual-education-update.py"
)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class CanonicalNoticeUrlTests(unittest.TestCase):
    def test_ignores_host_case_default_https_port_and_fragment(self):
        self.assertEqual(
            MODULE.canonical_notice_url("https://WWW.MEN.GOV.MA:443/news/item/#top"),
            "https://www.men.gov.ma/news/item",
        )

    def test_trailing_slash_variants_are_equal(self):
        self.assertEqual(
            MODULE.canonical_notice_url("https://www.men.gov.ma/news/item/"),
            MODULE.canonical_notice_url("https://www.men.gov.ma/news/item"),
        )

    def test_keeps_query_parameters_that_may_identify_the_notice(self):
        self.assertNotEqual(
            MODULE.canonical_notice_url("https://www.men.gov.ma/news?id=1"),
            MODULE.canonical_notice_url("https://www.men.gov.ma/news?id=2"),
        )


if __name__ == "__main__":
    unittest.main()
