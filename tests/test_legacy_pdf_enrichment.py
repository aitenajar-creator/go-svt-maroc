#!/usr/bin/env python3
"""Tests for conservative extraction of archived official PDF announcements."""
import importlib.util
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location(
    "enrich_legacy_pdfs", ROOT / "scripts" / "enrich-legacy-education-pdfs.py"
)
ENRICH = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(ENRICH)


class LegacyPdfEnrichmentTests(unittest.TestCase):
    def setUp(self):
        self.config = {
            "feeds": [{
                "name": "وزارة التربية الوطنية والتعليم الأولي والرياضة",
                "categories": ["notes"],
                "allowed_hosts": ["www.men.gov.ma", "men.gov.ma"],
            }]
        }
        self.item = {
            "title_ar": "مذكرة رقم 26-118 بشأن جائزة أستاذ السنة",
            "title_fr": "",
            "summary_ar": "مذكرة رقم 26-118 بشأن جائزة أستاذ السنة",
            "summary_fr": "",
            "source": "وزارة التربية الوطنية والتعليم الأولي والرياضة",
            "category": "notes",
            "date": "2026-12-08",
            "url": "https://www.men.gov.ma/sites/default/files/2026-12/notice.pdf",
            "original_language": "ar",
            "verification_status": "official_link_verified",
            "archive_legacy": True,
            "verification_note_ar": "legacy note",
        }

    def test_extracted_pdf_text_replaces_title_only_summary(self):
        actual_text = "نص الوثيقة الرسمي المستخرج من ملف PDF. " * 8
        with mock.patch.object(ENRICH.COLLECTOR, "get", return_value=(
            b"%PDF-test", "application/pdf", self.item["url"]
        )), mock.patch.object(ENRICH.COLLECTOR, "pdf_metadata", return_value=(
            self.item["title_ar"], actual_text, None, self.item["url"]
        )):
            changed = ENRICH.enrich_items(
                [self.item], self.config,
                datetime(2026, 12, 21, tzinfo=timezone.utc)
            )
        self.assertEqual(changed, 1)
        self.assertEqual(self.item["summary_ar"], actual_text.strip())
        self.assertEqual(self.item["document_text_ar"], actual_text.strip())
        self.assertFalse(self.item["archive_legacy"])
        self.assertNotIn("verification_note_ar", self.item)
        self.assertEqual(self.item["content_extraction_status"], "text_extracted")
        self.assertEqual(self.item["content_extraction_method"], "pypdf")

    def test_ocr_is_used_when_pdf_text_layer_is_empty(self):
        actual_text = "النص العربي المستخرج ضوئياً من صفحات المذكرة الرسمية. " * 8
        with mock.patch.object(ENRICH.COLLECTOR, "get", return_value=(
            b"%PDF-test", "application/pdf", self.item["url"]
        )), mock.patch.object(ENRICH.COLLECTOR, "pdf_metadata", return_value=(
            self.item["title_ar"], "", None, self.item["url"]
        )), mock.patch.object(ENRICH, "ocr_pdf_text", return_value=actual_text):
            changed = ENRICH.enrich_items([self.item], self.config)
        self.assertEqual(changed, 1)
        self.assertEqual(self.item["summary_ar"], actual_text.strip())
        self.assertEqual(self.item["document_text_ar"], actual_text.strip())
        self.assertEqual(self.item["content_extraction_method"], "tesseract_ocr")

    def test_empty_ocr_does_not_overwrite_archive_and_sets_retry_window(self):
        original = self.item["summary_ar"]
        with mock.patch.object(ENRICH.COLLECTOR, "get", return_value=(
            b"%PDF-test", "application/pdf", self.item["url"]
        )), mock.patch.object(ENRICH.COLLECTOR, "pdf_metadata", return_value=(
            self.item["title_ar"], "", None, self.item["url"]
        )), mock.patch.object(ENRICH, "ocr_pdf_text", return_value=""):
            changed = ENRICH.enrich_items(
                [self.item], self.config,
                datetime(2026, 12, 21, tzinfo=timezone.utc)
            )
        self.assertEqual(changed, 0)
        self.assertEqual(self.item["summary_ar"], original)
        self.assertTrue(self.item["archive_legacy"])
        self.assertEqual(self.item["content_extraction_status"], "ocr_attempted_no_text")
        self.assertEqual(self.item["content_extraction_retry_after"], "2026-12-28T00:00:00Z")

    def test_unregistered_host_is_never_requested(self):
        self.item["url"] = "https://untrusted.example/notice.pdf"
        with mock.patch.object(ENRICH.COLLECTOR, "get") as get:
            changed = ENRICH.enrich_items([self.item], self.config)
        self.assertEqual(changed, 0)
        get.assert_not_called()

    def test_already_enriched_record_is_not_downloaded_again(self):
        self.item["archive_legacy"] = False
        self.item["summary_ar"] = "تفاصيل حقيقية مستخرجة من الوثيقة الرسمية " * 8
        with mock.patch.object(ENRICH.COLLECTOR, "get") as get:
            changed = ENRICH.enrich_items([self.item], self.config)
        self.assertEqual(changed, 0)
        get.assert_not_called()

    def test_recent_ocr_no_text_result_is_not_retried_every_four_hours(self):
        self.item["content_extraction_retry_after"] = "2026-12-28T00:00:00Z"
        with mock.patch.object(ENRICH.COLLECTOR, "get") as get:
            changed = ENRICH.enrich_items(
                [self.item], self.config,
                datetime(2026, 12, 27, tzinfo=timezone.utc),
            )
        self.assertEqual(changed, 0)
        get.assert_not_called()


if __name__ == "__main__":
    unittest.main()
