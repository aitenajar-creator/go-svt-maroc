#!/usr/bin/env python3
"""Regression checks for the education updates empty state."""
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]


class EducationUpdatesPageTests(unittest.TestCase):
    def test_empty_feed_explains_collection_limitation_in_arabic_and_french(self):
        page = (ROOT / "education-updates.html").read_text(encoding="utf-8")
        self.assertIn("validItems.length===0", page)
        self.assertIn("لا توجد إعلانات مدرجة حالياً", page)
        self.assertIn("هذا لا يعني بالضرورة خلو المصادر الرسمية", page)
        self.assertIn("تعذّر الجمع الآلي من بعض المصادر الرسمية", page)
        self.assertIn("Aucune annonce n’est actuellement répertoriée", page)
        self.assertIn("Cela ne signifie pas nécessairement", page)
        self.assertIn("La collecte automatique de certaines sources officielles", page)

    def test_search_or_category_miss_has_a_distinct_message(self):
        page = (ROOT / "education-updates.html").read_text(encoding="utf-8")
        self.assertIn("لا توجد نتائج تطابق البحث والتصنيف الحالي", page)
        self.assertIn("جرّب تغيير كلمات البحث أو اختيار تصنيف آخر", page)
        self.assertIn("Aucun résultat ne correspond à la recherche", page)
        self.assertIn("Essayez d’autres mots-clés", page)


if __name__ == "__main__":
    unittest.main()
