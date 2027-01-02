#!/usr/bin/env python3
"""Regression checks for the education updates empty state."""
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]


def page_code():
    """HTML plus its extracted inline script (CSP wave 3 moved the
    page code to education-updates-inline.js; assertions cover both)."""
    html = (ROOT / "education-updates.html").read_text(encoding="utf-8")
    js = (ROOT / "education-updates-inline.js").read_text(encoding="utf-8")
    return html + "\n" + js


class EducationUpdatesPageTests(unittest.TestCase):
    def test_empty_feed_explains_collection_limitation_in_arabic_and_french(self):
        page = page_code()
        self.assertIn("validItems.length===0", page)
        self.assertIn("لا توجد إعلانات مدرجة حالياً", page)
        self.assertIn("هذا لا يعني بالضرورة خلو المصادر الرسمية", page)
        self.assertIn("لا توجد حالياً إعلانات اجتازت التحقق من نص الوثيقة الرسمية وتاريخها", page)
        self.assertIn("official_link_verified", page)
        self.assertIn("manual_official_review", page)
        self.assertIn("Aucune annonce n’est actuellement répertoriée", page)
        self.assertIn("Cela ne signifie pas nécessairement", page)
        self.assertIn("les annonces seront ajoutées après vérification", page)

    def test_archive_can_show_all_stored_announcements(self):
        page = page_code()
        self.assertIn('id="archive-window"', page)
        self.assertIn('option value="all">الأرشيف الكامل', page)
        self.assertIn("const allItems=items.filter", page)
        self.assertIn("$('archive-window').value==='all'", page)
        self.assertIn("اختر الأرشيف الكامل", page)

    def test_official_link_allowlist_is_loaded_from_source_registry(self):
        page = page_code()
        self.assertIn("officialHosts=new Set", page)
        self.assertIn("education-updates-sources.json", page)
        self.assertIn("source.allowed_hosts||[]", page)
        self.assertIn("officialHosts.has(u.hostname.toLowerCase())", page)

    def test_search_or_category_miss_has_a_distinct_message(self):
        page = page_code()
        self.assertIn("لا توجد نتائج تطابق البحث والتصنيف الحالي", page)
        self.assertIn("جرّب تغيير كلمات البحث أو اختيار تصنيف آخر", page)
        self.assertIn("Aucun résultat ne correspond à la recherche", page)
        self.assertIn("Essayez d’autres mots-clés", page)


if __name__ == "__main__":
    unittest.main()
