#!/usr/bin/env python3
"""Tests for the review-only education announcement discovery inbox."""
import importlib.util
import unittest
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location(
    "discover_education_candidates",
    ROOT / "scripts" / "discover-education-candidates.py",
)
DISCOVERY = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(DISCOVERY)


class EducationDiscoveryTests(unittest.TestCase):
    def setUp(self):
        self.now = datetime(2026, 12, 13, 12, tzinfo=timezone.utc)
        self.config = {
            "feeds": [
                {"allowed_hosts": ["www.men.gov.ma", "men.gov.ma", "www.emploi-public.ma", "emploi-public.ma"]}
            ]
        }

    def test_rss_parser_reads_arabic_title_date_summary_and_link(self):
        xml = """<?xml version="1.0"?>
        <rss><channel><item>
          <title><![CDATA[مكتب التكوين المهني: توظيف مكونين]]></title>
          <link>https://alwadifa-maroc.com/offre/show/id/23943</link>
          <pubDate>Sat, 12 Dec 2026 12:00:00 +0100</pubDate>
          <description><![CDATA[مباريات توظيف مكونين في عدة تخصصات]]></description>
        </item></channel></rss>""".encode("utf-8").encode("utf-8")
        items = DISCOVERY.parse_rss_items(xml)
        self.assertEqual(len(items), 1)
        self.assertIn("مكتب التكوين المهني", items[0]["title"])
        self.assertEqual(items[0]["published"].date().isoformat(), "2026-12-12")
        self.assertEqual(items[0]["url"], "https://alwadifa-maroc.com/offre/show/id/23943")

    def test_candidate_filter_accepts_school_and_training_institutions_only(self):
        self.assertTrue(DISCOVERY.is_education_candidate(
            "وزارة التربية الوطنية: لوائح أطر التدريس", ""
        ))
        self.assertTrue(DISCOVERY.is_education_candidate(
            "مكتب التكوين المهني: مباريات توظيف مكونين", ""
        ))
        self.assertTrue(DISCOVERY.is_education_candidate(
            "Formateurs OFPPT", "Formation professionnelle"
        ))
        self.assertFalse(DISCOVERY.is_education_candidate(
            "وزارة الاقتصاد والمالية: توظيف تقنيين", "مباراة توظيف"
        ))
        self.assertFalse(DISCOVERY.is_education_candidate(
            "مباراة توظيف أستاذ محاضر", "جامعة وكلية"
        ))

    def test_only_https_links_on_registry_allowlisted_official_hosts_are_extracted(self):
        page = """
        <html><body>
          <a href="https://www.emploi-public.ma/ar/download/notice.pdf"><span>الإعلان الرسمي</span></a>
          <a href="https://alwadifa-maroc.com/offre/show/id/23943">صفحة الرصد</a>
          <a href="http://www.emploi-public.ma/insecure.pdf">رابط غير آمن</a>
          <a href="https://evil.example/notice.pdf">نطاق غير معتمد</a>
        </body></html>""".encode("utf-8")
        links = DISCOVERY.extract_official_links(
            page, "https://alwadifa-maroc.com/offre/show/id/23943",
            {"www.emploi-public.ma"}
        )
        self.assertEqual(len(links), 1)
        self.assertEqual(links[0]["url"], "https://www.emploi-public.ma/ar/download/notice.pdf")
        self.assertIn("الإعلان الرسمي", links[0]["label_ar"])

    def test_discovery_inbox_preserves_review_decisions_and_never_publishes_feed(self):
        rss = """<rss><channel><item>
          <title><![CDATA[مكتب التكوين المهني: توظيف مكونين]]></title>
          <link>https://alwadifa-maroc.com/offre/show/id/23943</link>
          <pubDate>Sat, 12 Dec 2026 12:00:00 +0100</pubDate>
          <description><![CDATA[مباراة توظيف مكونين]]></description>
        </item><item>
          <title><![CDATA[وزارة الاقتصاد والمالية: توظيف تقنيين]]></title>
          <link>https://alwadifa-maroc.com/offre/show/id/23970</link>
          <pubDate>Sat, 12 Dec 2026 12:00:00 +0100</pubDate>
          <description><![CDATA[إعلان توظيف]]></description>
        </item></channel></rss>""".encode("utf-8")
        detail = '<html><a href="https://www.emploi-public.ma/ar/notice.pdf">الوثيقة الرسمية</a></html>'.encode("utf-8")
        calls = []

        def fake_fetch(url, hosts, timeout=18):
            calls.append(url)
            if url == DISCOVERY.DISCOVERY_RSS:
                return rss, "text/xml", url
            return detail, "text/html", url

        existing = {"items": [{
            "discovery_url": "https://alwadifa-maroc.com/offre/show/id/23943",
            "date": "2026-12-12",
            "review_status": "approved",
            "review_notes": "تمت المراجعة التحريرية",
            "reviewed_at": "2026-12-12T10:00:00+00:00",
            "official_links": [],
        }]}
        result = DISCOVERY.discover_candidates(
            existing=existing, config=self.config, now=self.now, fetch=fake_fetch
        )
        self.assertEqual(len(result["items"]), 1)
        candidate = result["items"][0]
        self.assertEqual(candidate["review_status"], "approved")
        self.assertEqual(candidate["review_notes"], "تمت المراجعة التحريرية")
        self.assertEqual(candidate["discovery_detail_status"], "fetched")
        self.assertEqual(len(candidate["official_links"]), 1)
        self.assertEqual(candidate["verification_status"], "pending_manual_verification")
        self.assertEqual(calls[0], DISCOVERY.DISCOVERY_RSS)
        self.assertIn("https://alwadifa-maroc.com/offre/show/id/23943", calls)

    def test_missing_official_link_stays_in_review_inbox_with_warning(self):
        rss = """<rss><channel><item>
          <title><![CDATA[وزارة التربية الوطنية: إعلان تربوي]]></title>
          <link>https://alwadifa-maroc.com/offre/show/id/23999</link>
          <pubDate>Sat, 12 Dec 2026 12:00:00 +0100</pubDate>
          <description><![CDATA[بلاغ تربوي]]></description>
        </item></channel></rss>""".encode("utf-8")
        def fake_fetch(url, hosts, timeout=18):
            if url == DISCOVERY.DISCOVERY_RSS:
                return rss, "text/xml", url
            return "<html><p>لا يوجد رابط رسمي</p></html>".encode("utf-8"), "text/html", url

        result = DISCOVERY.discover_candidates(
            existing={"items": []}, config=self.config, now=self.now, fetch=fake_fetch
        )
        candidate = result["items"][0]
        self.assertEqual(candidate["official_links"], [])
        self.assertEqual(candidate["review_status"], "pending_review")
        self.assertIn("تعذر استخراج رابط رسمي", candidate["verification_note_ar"])

    def test_url_policy_rejects_http_and_unlisted_hosts(self):
        self.assertFalse(DISCOVERY.is_https_host("http://www.men.gov.ma/notice", {"www.men.gov.ma"}))
        self.assertFalse(DISCOVERY.is_https_host("https://evil.example/notice", {"www.men.gov.ma"}))
        self.assertTrue(DISCOVERY.is_https_host("https://www.men.gov.ma/notice", {"www.men.gov.ma"}))


if __name__ == "__main__":
    unittest.main()
