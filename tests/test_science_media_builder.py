from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "_tools"))
from science_media_search import FALLBACK_QUERIES, collect_search_items, fetch_imageinfo_pages


class ScienceMediaFallbackTests(unittest.TestCase):
    def test_missing_microscopy_topics_have_specific_search_aliases(self):
        expected = (
            "plant cell microscopy chloroplast",
            "leaf stomata scanning electron microscopy",
            "human blood smear microscope red white blood cells",
            "leaf mesophyll chloroplast microscope",
            "mitosis onion root tip microscope micrograph",
            "human epithelial tissue histology microscope",
            "human muscle tissue histology microscopy",
            "human neuron histology microscopy micrograph",
        )
        for query in expected:
            with self.subTest(query=query):
                self.assertTrue(FALLBACK_QUERIES[query])

    def test_alias_search_deduplicates_titles_and_prioritizes_primary_results(self):
        calls = []

        def fake_api(params):
            query = params["srsearch"]
            calls.append(query)
            results = {
                "human blood smear microscope red white blood cells": [
                    {"title": "File:Primary blood micrograph.jpg"},
                    {"title": "File:Shared micrograph.jpg"},
                ],
                "blood smear light microscopy micrograph": [
                    {"title": "File:Shared micrograph.jpg"},
                    {"title": "File:Alias blood micrograph.jpg"},
                ],
                "erythrocytes leukocytes blood film microscope": [
                    {"title": "File:Alias blood micrograph.jpg"},
                    {"title": "File:Second alias micrograph.jpg"},
                ],
            }
            return {"query": {"search": results[query]}}

        items, ranks = collect_search_items(
            "human blood smear microscope red white blood cells", fake_api
        )
        titles = [item["title"] for item in items]
        self.assertEqual(calls, [
            "human blood smear microscope red white blood cells",
            "blood smear light microscopy micrograph",
            "erythrocytes leukocytes blood film microscope",
        ])
        self.assertEqual(titles, [
            "File:Primary blood micrograph.jpg",
            "File:Shared micrograph.jpg",
            "File:Alias blood micrograph.jpg",
            "File:Second alias micrograph.jpg",
        ])
        self.assertEqual(ranks["File:Primary blood micrograph.jpg"], 0)
        self.assertEqual(ranks["File:Shared micrograph.jpg"], 1)
        self.assertGreater(ranks["File:Alias blood micrograph.jpg"], 1)


    def test_imageinfo_requests_are_chunked_and_all_pages_are_combined(self):
        calls = []

        def fake_api(params):
            titles = params["titles"].split("|")
            calls.append(titles)
            return {"query": {"pages": {
                str(index): {"title": title}
                for index, title in enumerate(titles)
            }}}

        titles = [f"File:science-{index}.jpg" for index in range(47)]
        pages = fetch_imageinfo_pages(titles, fake_api)
        self.assertEqual([len(batch) for batch in calls], [10, 10, 10, 10, 7])
        self.assertEqual([page["title"] for page in pages], titles)
        self.assertTrue(all(len("|".join(batch)) < 500 for batch in calls))


    def test_imageinfo_batches_split_again_when_commons_returns_414(self):
        calls = []
        accepted = []

        class UriTooLong(Exception):
            code = 414

        def fake_api(params):
            batch = params["titles"].split("|")
            calls.append(batch)
            if len(batch) > 2:
                raise UriTooLong("URI Too Long")
            accepted.append(batch)
            return {"query": {"pages": {
                str(index): {"title": title}
                for index, title in enumerate(batch)
            }}}

        titles = [f"File:long-science-title-{index}.jpg" for index in range(7)]
        pages = fetch_imageinfo_pages(titles, fake_api, batch_size=7)
        self.assertEqual([page["title"] for page in pages], titles)
        self.assertTrue(any(len(batch) == 7 for batch in calls))
        self.assertTrue(all(len(batch) <= 2 for batch in accepted))


    def test_imageinfo_batch_size_must_be_positive(self):
        with self.assertRaises(ValueError):
            fetch_imageinfo_pages(["File:test.jpg"], lambda _: {}, batch_size=0)

    def test_search_aliases_do_not_remove_builder_scientific_screening(self):
        source = (ROOT / "_tools" / "build_science_media.py").read_text(encoding="utf-8")
        self.assertIn("microscopy_pattern = r", source)
        self.assertIn("(subject and not re.search(subject, searchable))", source)
        self.assertIn("not license_name or not author_name", source)
        self.assertIn('"search_rank", 999', source)


if __name__ == "__main__":
    unittest.main()
