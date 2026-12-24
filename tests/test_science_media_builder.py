from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
SOURCE = (ROOT / "_tools" / "build_science_media.py").read_text(encoding="utf-8")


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
                self.assertIn(f'"{query}": [', SOURCE)

    def test_alias_search_deduplicates_titles_and_keeps_primary_query_priority(self):
        self.assertIn("search_queries = [query, *FALLBACK_QUERIES.get(query, [])]", SOURCE)
        self.assertIn("seen_titles = set()", SOURCE)
        self.assertIn("if not title or title in seen_titles:", SOURCE)
        self.assertIn("search_rank[title] = query_index * 1000 + index", SOURCE)

    def test_aliases_do_not_weaken_microscopy_subject_and_attribution_screening(self):
        self.assertIn("microscopy_pattern = r", SOURCE)
        self.assertIn("(subject and not re.search(subject, searchable))", SOURCE)
        self.assertIn("not license_name or not author_name", SOURCE)
        self.assertIn("candidates.sort(key=lambda item:", SOURCE)
        self.assertIn('item.get("search_rank", 999)', SOURCE)


if __name__ == "__main__":
    unittest.main()
