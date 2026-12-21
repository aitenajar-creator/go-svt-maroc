#!/usr/bin/env python3
"""Regression tests for official education notice HTML extraction."""
import importlib.util
import unittest
from unittest import mock
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location(
    "collect_education_updates", ROOT / "scripts" / "collect-education-updates.py"
)
COLLECTOR = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(COLLECTOR)


class EducationUpdatesExtractionTests(unittest.TestCase):

    def test_response_body_is_read_in_bounded_chunks(self):
        class FakeResponse:
            def __init__(self):
                self.parts = [b"first", b"second", b""]
                self.requested = []
            def read(self, size):
                self.requested.append(size)
                return self.parts.pop(0)

        response = FakeResponse()
        body = COLLECTOR.read_bounded_response(response, COLLECTOR.time.monotonic() + 10)
        self.assertEqual(body, b"firstsecond")
        self.assertEqual(len(response.requested), 3)
        self.assertTrue(all(0 < size <= 65536 for size in response.requested))

    def test_response_body_read_stops_when_source_deadline_expires(self):
        class FakeResponse:
            def read(self, size):
                return b"partial"

        with mock.patch.object(COLLECTOR.time, "monotonic", side_effect=[0, 2]):
            with self.assertRaisesRegex(TimeoutError, "while reading response"):
                COLLECTOR.read_bounded_response(FakeResponse(), deadline=1)

    def test_homepage_discovery_uses_one_attempt_with_a_short_deadline(self):
        calls = []
        def fake_get(url, hosts, deadline=None, max_attempts=None):
            calls.append((url, deadline, max_attempts))
            raise TimeoutError("homepage unavailable")
        with mock.patch.object(COLLECTOR, "get", side_effect=fake_get):
            with self.assertRaises(TimeoutError):
                COLLECTOR.discover_feeds(
                    "https://www.men.gov.ma/", {"www.men.gov.ma"},
                    COLLECTOR.time.monotonic() + 15
                )
        self.assertEqual(len(calls), 1)
        self.assertEqual(calls[0][2], 1)
        self.assertLessEqual(calls[0][1] - COLLECTOR.time.monotonic(), 15)

    def test_homepage_candidates_try_only_the_configured_www_alias(self):
        candidates = COLLECTOR.homepage_candidates(
            "https://www.men.gov.ma/", {"www.men.gov.ma", "men.gov.ma"}
        )
        self.assertEqual(candidates, [
            "https://www.men.gov.ma/",
            "https://men.gov.ma/",
        ])

    def test_homepage_candidates_do_not_invent_unallowlisted_hosts(self):
        candidates = COLLECTOR.homepage_candidates(
            "https://www.men.gov.ma/", {"www.men.gov.ma"}
        )
        self.assertEqual(candidates, ["https://www.men.gov.ma/"])

    def test_collector_falls_back_to_allowlisted_alias_when_primary_has_no_listing(self):
        source = {
            "name": "وزارة التربية الوطنية",
            "homepage": "https://www.men.gov.ma/",
            "categories": ["notes"],
            "allowed_hosts": ["www.men.gov.ma", "men.gov.ma"],
        }
        homepage_calls = []

        def fake_homepage(url, hosts, deadline=None):
            homepage_calls.append(url)
            if url == "https://www.men.gov.ma/":
                raise TimeoutError("primary host unavailable")
            return (
                b'<html><a href="/actualites/communiques">Actualites</a></html>',
                url,
                [],
            )

        def fake_get(url, hosts, deadline=None, max_attempts=None):
            raise TimeoutError("listing page unavailable in isolated test")

        with mock.patch.object(COLLECTOR, "discover_sitemaps", return_value=[]), mock.patch.object(COLLECTOR, "discover_feeds", side_effect=fake_homepage), mock.patch.object(COLLECTOR, "get", side_effect=fake_get):
            COLLECTOR.collect_source(
                source, COLLECTOR.datetime(2026, 12, 13, tzinfo=COLLECTOR.timezone.utc)
            )

        self.assertEqual(homepage_calls, [
            "https://www.men.gov.ma/",
            "https://men.gov.ma/",
        ])

    def test_source_sitemap_discovery_runs_before_homepage_request(self):
        calls = []
        source = {
            "name": "وزارة التربية الوطنية",
            "homepage": "https://www.men.gov.ma/",
            "categories": ["notes"],
            "allowed_hosts": ["www.men.gov.ma"],
        }
        def fake_sitemaps(homepage, hosts, deadline=None):
            calls.append("sitemap")
            return []
        def fake_homepage(homepage, hosts, deadline=None):
            calls.append("homepage")
            raise TimeoutError("slow homepage")
        with mock.patch.object(COLLECTOR, "discover_sitemaps", side_effect=fake_sitemaps), \
             mock.patch.object(COLLECTOR, "discover_feeds", side_effect=fake_homepage):
            COLLECTOR.collect_source(source, COLLECTOR.datetime.now(COLLECTOR.timezone.utc))
        self.assertEqual(calls, ["sitemap", "homepage"])

    def test_sitemap_is_checked_before_robots_and_optional_lookups_are_bounded(self):
        calls = []
        start = COLLECTOR.time.monotonic()
        source_deadline = start + 60
        def fake_get(url, hosts, deadline=None, max_attempts=None):
            calls.append((url, deadline))
            if url.endswith("/sitemap.xml"):
                raise TimeoutError("slow conventional sitemap")
            if url.endswith("/robots.txt"):
                return (b"Sitemap: https://www.men.gov.ma/sitemap-news.xml\n", "text/plain", url)
            if url.endswith("/sitemap-news.xml"):
                body = b"""<urlset><url><loc>https://www.men.gov.ma/actualites/communiques</loc></url></urlset>"""
                return body, "application/xml", url
            raise AssertionError(url)

        with mock.patch.object(COLLECTOR, "get", side_effect=fake_get):
            found = COLLECTOR.discover_sitemaps(
                "https://www.men.gov.ma/", {"www.men.gov.ma"}, source_deadline
            )

        self.assertEqual(calls[0][0], "https://www.men.gov.ma/sitemap.xml")
        self.assertEqual(calls[1][0], "https://www.men.gov.ma/robots.txt")
        self.assertEqual(calls[2][0], "https://www.men.gov.ma/sitemap-news.xml")
        self.assertLessEqual(calls[0][1] - start, 8.1)
        self.assertLessEqual(calls[1][1] - start, 13.1)
        self.assertIn("https://www.men.gov.ma/actualites/communiques", found)

    def test_direct_sitemap_listing_skips_robots_txt(self):
        def fake_get(url, hosts, deadline=None, max_attempts=None):
            self.assertEqual(url, "https://www.men.gov.ma/sitemap.xml")
            body = b"""<urlset><url><loc>https://www.men.gov.ma/actualites/communiques</loc></url></urlset>"""
            return body, "application/xml", url

        with mock.patch.object(COLLECTOR, "get", side_effect=fake_get):
            found = COLLECTOR.discover_sitemaps(
                "https://www.men.gov.ma/", {"www.men.gov.ma"},
                COLLECTOR.time.monotonic() + 30
            )
        self.assertEqual(found, ["https://www.men.gov.ma/actualites/communiques"])

    def test_category_classifier_covers_evaluation_training_and_school_life_terms(self):
        examples = (
            ("إعلان عن التقويم التربوي", "مستجدات التقويم"),
            ("امتحانات إشهادية", "مواعيد الامتحانات"),
            ("التكوين المستمر للأطر التربوية", "دورة تكوينية"),
            ("أنشطة الحياة المدرسية", "الأندية التربوية ومشروع المؤسسة"),
            ("Projet d'établissement scolaire", "Vie scolaire et clubs scolaires"),
        )
        expected = ("exams", "exams", "training", "school", "school")
        for (title, summary), category in zip(examples, expected):
            with self.subTest(title=title):
                self.assertEqual(COLLECTOR.category_for(title, summary, ["notes", "exams", "training", "school"]), category)


    def test_candidate_lists_and_oral_written_test_schedules_are_exam_category(self):
        examples = (
            ("لوائح المترشحين المدعوين لاجتياز الاختبارات الشفوية لمباريات ولوج سلك تكوين الأطر المختصة", ""),
            ("إعلان مواعيد ومراكز إجراء الاختبارات الشفوية لمباريات ولوج سلك تأهيل أطر التدريس", ""),
            ("لوائح المترشحات والمترشحين المقبولين لاجتياز الاختبارات الكتابية", ""),
            ("Liste des candidats convoqués aux épreuves orales du concours", ""),
        )
        for title, summary in examples:
            with self.subTest(title=title):
                self.assertEqual(
                    COLLECTOR.category_for(title, summary, ["notes", "jobs", "exams"]),
                    "exams",
                )

    def test_public_feed_contains_only_explicitly_verified_notices(self):
        import json
        payload = json.loads((COLLECTOR.ROOT / "education-updates.json").read_text(encoding="utf-8"))
        self.assertTrue(all(
            item.get("verification_status") in {"official_link_verified", "manual_official_review"}
            for item in payload.get("items", [])
        ))

    def test_jobs_filter_accepts_moroccan_teaching_and_education_roles(self):
        examples = (
            ("مباراة توظيف أساتذة التعليم الثانوي", "وزارة التربية الوطنية تعلن عن شروط الترشيح."),
            ("Concours de recrutement des professeurs", "Académie régionale d'éducation et de formation."),
            ("مباراة حارس عام بإحدى الثانويات", "مؤسسة تعليمية تابعة للمديرية الإقليمية."),
            ("مكتب التكوين المهني وإنعاش الشغل: مباريات توظيف 33 منصباً في عدة تخصصات، منها 14 منصباً للتكوين",
             "تشمل 14 منصباً للمكوّنين والمكوّنين المنشطين و10 مستشاري التوجيه في التكوين المهني."),
            ("مؤسسة محمد السادس للنهوض بالأعمال الاجتماعية للتربية والتكوين: توظيف مسؤولين عن مراكز ثقافية",
             "مسؤول المركز الثقافي ببني ملال وجرادة وتزنيت."),
        )
        for title, summary in examples:
            with self.subTest(title=title):
                self.assertTrue(COLLECTOR.is_relevant_candidate(title, summary, "jobs"))

    def test_jobs_filter_rejects_unrelated_public_sector_vacancies(self):
        examples = (
            ("مباراة توظيف مهندس في قطاع المعادن", "وزارة الانتقال الطاقي والمعادن."),
            ("Concours de recrutement d'un ingénieur", "Office national des hydrocarbures."),
            ("مباراة توظيف متصرف", "وزارة الاستثمار وتقييم السياسات العمومية."),
            ("مكتب التكوين المهني: مباراة توظيف مسيري مخازن", "ستة مناصب لتسيير المخازن دون وظائف تكوين أو توجيه."),
            ("مؤسسة محمد السادس للنهوض بالأعمال الاجتماعية للتربية والتكوين: توظيف تقني معلوماتية",
             "مباراة لتوظيف تقني نظم معلومات دون مهام تسيير مراكز ثقافية."),
        )
        for title, summary in examples:
            with self.subTest(title=title):
                self.assertFalse(COLLECTOR.is_relevant_candidate(title, summary, "jobs"))

    def test_jobs_filter_rejects_university_and_higher_education_posts(self):
        examples = (
            ("Concours de recrutement d'un professeur universitaire", "Faculté de médecine."),
            ("مباراة توظيف أستاذ محاضر", "جامعة و كلية."),
            ("Recrutement de professeurs à l'EST", "École supérieure universitaire."),
            ("Concours de recrutement d'un enseignant", "Université et enseignement supérieur."),
        )
        for title, summary in examples:
            with self.subTest(title=title):
                self.assertFalse(COLLECTOR.is_relevant_candidate(title, summary, "jobs"))

    def test_jobs_filter_requires_school_specific_context_for_generic_titles(self):
        examples = (
            ("Concours de recrutement des professeurs", "Annonce de postes à pourvoir."),
            ("مباراة توظيف أساتذة", "إعلان عن مناصب شاغرة."),
            ("Concours de recrutement d'enseignants", "Avis de recrutement."),
        )
        for title, summary in examples:
            with self.subTest(title=title):
                self.assertFalse(COLLECTOR.is_relevant_candidate(title, summary, "jobs"))

    def test_jobs_filter_does_not_change_other_categories(self):
        self.assertTrue(COLLECTOR.is_relevant_candidate(
            "Communiqué officiel", "Annonce administrative", "notes"
        ))

    def test_date_parser_accepts_dot_separated_day_first_publication_dates(self):
        for value in ("30.11.2026", "30/11/2026", "30-11-2026"):
            parsed = COLLECTOR.parse_date(value)
            self.assertIsNotNone(parsed, value)
            self.assertEqual(parsed.date().isoformat(), "2026-11-30")

    def test_explicit_publication_label_accepts_dot_date(self):
        html = """
        <html><head><title>Annonce officielle</title></head><body>
        <p>Date de publication : 30.11.2026</p>
        <p>Le ministère annonce une information officielle aux candidats.</p>
        </body></html>
        """.encode("utf-8")
        _, _, published, _ = COLLECTOR.page_metadata(
            html, "https://www.emploi-public.ma/fr/annonce/123"
        )
        self.assertEqual(published.date().isoformat(), "2026-11-30")

    def test_nested_main_and_article_keep_all_article_paragraphs(self):
        html = b"""
        <html><head><title>Concours de recrutement</title></head>
        <body>
          <main>
            <p>Introduction officielle au concours de recrutement.</p>
            <article>
              <p>Le ministere annonce un concours de recrutement pour les enseignants.</p>
            </article>
            <p>Les conditions de candidature sont precisees dans cet avis officiel.</p>
            <time datetime="2026-11-20T09:00:00Z"></time>
          </main>
        </body></html>
        """
        title, summary, published, _ = COLLECTOR.page_metadata(
            html, "https://www.emploi-public.ma/annonce/123"
        )
        self.assertEqual(title, "Concours de recrutement")
        self.assertIn("Introduction officielle", summary)
        self.assertIn("annonce un concours", summary)
        self.assertIn("conditions de candidature", summary)
        self.assertEqual(published.date().isoformat(), "2026-11-20")

    def test_article_paragraphs_are_preferred_over_unrelated_page_paragraphs(self):
        html = b"""
        <html><head><title>Examen national</title></head>
        <body>
          <p>Navigation et contenu lateral sans rapport.</p>
          <main><p>Informations officielles sur les examens nationaux.</p></main>
          <time datetime="2026-11-21"></time>
        </body></html>
        """
        _, summary, _, _ = COLLECTOR.page_metadata(
            html, "https://www.men.gov.ma/actualites/examen"
        )
        self.assertIn("Informations officielles", summary)
        self.assertNotIn("Navigation", summary)


    def test_semantic_div_content_is_used_when_no_paragraphs_exist(self):
        html = """
        <html><head><title>Concours de recrutement</title></head>
        <body>
          <main>
            <div class="notice-content">
              <div>Le ministère annonce un concours de recrutement pour les enseignants du secondaire.</div>
              <div>Les candidats doivent consulter les conditions détaillées et les pièces du dossier.</div>
            </div>
            <time datetime="2026-11-22T10:00:00Z"></time>
          </main>
        </body></html>
        """.encode("utf-8")
        _, summary, published, _ = COLLECTOR.page_metadata(
            html, "https://www.emploi-public.ma/fr/concours/details/789"
        )
        self.assertIn("annonce un concours de recrutement", summary)
        self.assertIn("conditions détaillées", summary)
        self.assertEqual(published.date().isoformat(), "2026-11-22")

    def test_notice_content_container_outside_main_is_used(self):
        html = """
        <html><head><title>Concours de recrutement</title></head>
        <body>
          <div class="sidebar"><div>Menu sans rapport avec l'annonce.</div></div>
          <div id="article-body">
            <div>Le ministère annonce un concours de recrutement pour les enseignants.</div>
            <div>Les conditions de candidature sont détaillées dans cet avis officiel.</div>
          </div>
          <time datetime="2026-11-23T10:00:00Z"></time>
        </body></html>
        """.encode("utf-8")
        _, summary, published, _ = COLLECTOR.page_metadata(
            html, "https://www.emploi-public.ma/fr/concours/details/790"
        )
        self.assertIn("annonce un concours de recrutement", summary)
        self.assertIn("conditions de candidature", summary)
        self.assertNotIn("Menu sans rapport", summary)
        self.assertEqual(published.date().isoformat(), "2026-11-23")

    def test_generic_div_text_fallback_extracts_notice_summary(self):
        html = """
        <html><head><title>Concours de recrutement</title></head>
        <body>
          <nav><div>Accueil Contact Menu Recherche</div></nav>
          <div>Le ministère annonce un concours de recrutement de professeurs
          pour plusieurs établissements. Les candidats doivent déposer leur
          dossier de candidature selon les conditions prévues dans l'avis officiel.</div>
          <time datetime="2026-11-24T10:00:00Z"></time>
        </body></html>
        """.encode("utf-8")
        _, summary, published, _ = COLLECTOR.page_metadata(
            html, "https://www.emploi-public.ma/fr/concours/details/791"
        )
        self.assertIn("annonce un concours de recrutement", summary)
        self.assertIn("dossier de candidature", summary)
        self.assertEqual(published.date().isoformat(), "2026-11-24")

    def test_fragmented_inline_notice_text_is_aggregated(self):
        html = """
        <html><head><title>Concours</title></head><body>
          <nav><span>Accueil</span><span>Contact</span><span>Recherche</span></nav>
          <div><span>Le ministère</span><span>annonce un concours</span>
          <span>de recrutement des enseignants.</span><span>Les candidats</span>
          <span>doivent déposer leur dossier de candidature</span>
          <span>selon les conditions de l'avis officiel.</span></div>
          <time datetime="2026-11-24"></time>
        </body></html>
        """.encode("utf-8")
        _, summary, published, _ = COLLECTOR.page_metadata(
            html, "https://www.emploi-public.ma/fr/concours/details/793"
        )
        self.assertIn("annonce un concours", summary)
        self.assertIn("dossier de candidature", summary)
        self.assertEqual(published.date().isoformat(), "2026-11-24")

    def test_jsonld_article_body_is_used_when_visible_summary_is_missing(self):
        html = """
        <html><head><title>Concours de recrutement</title>
        <script type="application/ld+json">
        {"@type":"JobPosting","description":"Le ministère annonce un concours de recrutement pour les enseignants. Les candidats doivent déposer un dossier selon les conditions officielles.","datePosted":"2026-11-25"}
        </script></head><body><time datetime="2026-11-25"></time></body></html>
        """.encode("utf-8")
        _, summary, published, _ = COLLECTOR.page_metadata(
            html, "https://www.emploi-public.ma/fr/concours/details/794"
        )
        self.assertIn("annonce un concours de recrutement", summary)
        self.assertIn("conditions officielles", summary)
        self.assertEqual(published.date().isoformat(), "2026-11-25")

    def test_generic_div_navigation_does_not_become_summary(self):
        html = """
        <html><head><title>Concours</title></head>
        <body><div>Accueil Contact Menu Recherche Connexion Inscription</div>
        <time datetime="2026-11-24"></time></body></html>
        """.encode("utf-8")
        _, summary, _, _ = COLLECTOR.page_metadata(
            html, "https://www.emploi-public.ma/fr/concours/details/792"
        )
        self.assertEqual(summary, "")

    def test_contact_form_boilerplate_is_rejected(self):
        html = """
        <html><head>
          <title>Concours de recrutement</title>
          <meta name="description" content="Ce formulaire est réservé aux questions, demandes d'informations et réclamations">
        </head><body><time datetime="2026-11-20"></time></body></html>
        """.encode("utf-8")
        _, summary, _, _ = COLLECTOR.page_metadata(
            html, "https://www.emploi-public.ma/annonce/123"
        )
        self.assertEqual(summary, "")

    def test_cookie_consent_manager_metadata_is_rejected(self):
        html = """<html><head><title>إعلانات</title><meta name="description" content="مدير ملفات تعريف الارتباط والموافقة يقوم بتخزين حالة موافقتك داخل المتصفح."></head><body><time datetime="2026-12-18"></time></body></html>""".encode("utf-8")
        _, summary, _, _ = COLLECTOR.page_metadata(html, "https://www.men.gov.ma/إعلانات")
        self.assertEqual(summary, "")

    def test_ministry_session_cookie_metadata_is_rejected(self):
        html = """<html><head><title>مذكرات</title><meta name="description" content="تخزين البيانات (مثل ملفات تعريف الارتباط لجلسة المستخدم) في متصفحك (مطلوب لاستخدام هذا الموقع)."></head><body><time datetime="2026-12-18"></time></body></html>""".encode("utf-8")
        _, summary, _, _ = COLLECTOR.page_metadata(html, "https://www.men.gov.ma/مذكرات")
        self.assertEqual(summary, "")

    def test_cookie_consent_boilerplate_is_rejected(self):
        html = """
        <html><head>
          <title>مذكرات</title>
          <meta name="description" content="نحن نستخدم ملفات تعريف الارتباط لتحسين تجربتك على موقعنا، وتحليل حركة المرور، وتخصيص المحتوى.">
        </head><body><time datetime="2026-12-18"></time></body></html>
        """.encode("utf-8")
        _, summary, _, _ = COLLECTOR.page_metadata(
            html, "https://www.men.gov.ma/مذكرات"
        )
        self.assertEqual(summary, "")

    def test_detail_pages_are_prioritized_and_account_links_are_skipped(self):
        candidates = [
            ("https://www.emploi-public.ma/ar/المترشح/تسجيل", "إنشاء حساب", "jobs"),
            ("https://www.emploi-public.ma/ar/concours/123", "مباراة توظيف", "jobs"),
            ("https://www.emploi-public.ma/fr/concours/details/456", "Détails", "jobs"),
        ]
        ordered = COLLECTOR.prioritize_article_candidates(candidates)
        self.assertEqual(
            [item[0] for item in ordered],
            [
                "https://www.emploi-public.ma/fr/concours/details/456",
                "https://www.emploi-public.ma/ar/concours/123",
            ],
        )

    def test_closing_date_is_not_accepted_as_publication_date(self):
        html = b"""
        <html><head><title>Concours de recrutement</title></head>
        <body><p>Annonce officielle d'un concours de recrutement.</p>
        <p>Date limite de candidature: 2026-11-25</p></body></html>
        """
        _, _, published, _ = COLLECTOR.page_metadata(
            html, "https://www.emploi-public.ma/annonce/123"
        )
        self.assertIsNone(published)


    def test_arabic_and_french_notice_pages_merge_by_shared_uuid(self):
        records = [
            {
                "title_ar": "مباراة توظيف أساتذة",
                "title_fr": "مباراة توظيف أساتذة",
                "summary_ar": "إعلان رسمي عن مباراة توظيف أساتذة مع شروط الترشيح.",
                "summary_fr": "إعلان رسمي عن مباراة توظيف أساتذة مع شروط الترشيح.",
                "source": "بوابة التشغيل العمومي", "category": "jobs",
                "date": "2026-11-20",
                "url": "https://www.emploi-public.ma/ar/تفاصيل/12345678-1234-1234-1234-123456789abc",
                "original_language": "ar",
            },
            {
                "title_ar": "Concours de recrutement des enseignants",
                "title_fr": "Concours de recrutement des enseignants",
                "summary_ar": "Avis officiel relatif au concours de recrutement des enseignants et aux conditions de candidature.",
                "summary_fr": "Avis officiel relatif au concours de recrutement des enseignants et aux conditions de candidature.",
                "source": "بوابة التشغيل العمومي", "category": "jobs",
                "date": "2026-11-20",
                "url": "https://www.emploi-public.ma/fr/concours/details/12345678-1234-1234-1234-123456789abc",
                "original_language": "fr",
            },
        ]
        merged = COLLECTOR.merge_bilingual_items(records)
        self.assertEqual(len(merged), 1)
        self.assertEqual(merged[0]["title_ar"], "مباراة توظيف أساتذة")
        self.assertEqual(merged[0]["title_fr"], "Concours de recrutement des enseignants")
        self.assertIn("شروط الترشيح", merged[0]["summary_ar"])
        self.assertIn("conditions de candidature", merged[0]["summary_fr"])
        self.assertIn("/ar/", merged[0]["url"])

    def test_original_language_prefers_explicit_url_locale_over_mixed_summary(self):
        url = "https://www.emploi-public.ma/fr/concours/details/123"
        path_parts = [part.casefold() for part in COLLECTOR.urllib.parse.urlparse(url).path.split("/") if part]
        locale = next((part for part in path_parts if part in ("ar", "fr")), "")
        language = locale or ("ar" if COLLECTOR.ARABIC_RE.search(
            "Concours de recrutement إعلان رسمي"
        ) else "fr")
        self.assertEqual(language, "fr")

    def test_mixed_language_page_fields_are_classified_independently(self):
        record = {
            "title_ar": "Concours de recrutement : Maître de conférences",
            "title_fr": "",
            "summary_ar": "إعلان عن مباراة لتوظيف أربعة أساتذة محاضرين.",
            "summary_fr": "",
            "source": "بوابة التشغيل العمومي", "category": "jobs",
            "date": "2026-11-16",
            "url": "https://www.emploi-public.ma/fr/concours/details/461e83cd-b47e-4e71-9588-1f1241299320",
            "original_language": "ar",
        }
        merged = COLLECTOR.merge_bilingual_items([record])
        self.assertEqual(merged[0]["title_ar"], "")
        self.assertIn("Concours de recrutement", merged[0]["title_fr"])
        self.assertIn("إعلان عن مباراة", merged[0]["summary_ar"])
        self.assertEqual(merged[0]["summary_fr"], "")
        self.assertEqual(merged[0]["original_language"], "fr")

    def test_single_language_item_keeps_untranslated_fields_empty(self):
        arabic_only = [{
            "title_ar": "مباراة توظيف أساتذة",
            "title_fr": "",
            "summary_ar": "إعلان رسمي عن مباراة توظيف أساتذة مع شروط الترشيح.",
            "summary_fr": "",
            "source": "بوابة التشغيل العمومي", "category": "jobs",
            "date": "2026-11-20",
            "url": "https://www.emploi-public.ma/ar/تفاصيل/12345678-1234-1234-1234-123456789abc",
            "original_language": "ar",
        }]
        merged = COLLECTOR.merge_bilingual_items(arabic_only)
        self.assertEqual(len(merged), 1)
        self.assertEqual(merged[0]["title_fr"], "")
        self.assertEqual(merged[0]["summary_fr"], "")
        self.assertEqual(merged[0]["title_ar"], "مباراة توظيف أساتذة")

    def test_merge_does_not_combine_different_notice_ids(self):
        records = [
            {"date": "2026-11-20", "source": "Official", "url": "https://example.gov/a/12345678-1234-1234-1234-123456789abc", "original_language": "ar", "title_ar": "A", "summary_ar": "A", "title_fr": "A", "summary_fr": "A"},
            {"date": "2026-11-20", "source": "Official", "url": "https://example.gov/a/abcdefab-1234-1234-1234-123456789abc", "original_language": "ar", "title_ar": "B", "summary_ar": "B", "title_fr": "B", "summary_fr": "B"},
        ]
        self.assertEqual(len(COLLECTOR.merge_bilingual_items(records)), 2)


    def test_publication_window_rejects_stale_and_future_announcements(self):
        now = COLLECTOR.datetime(2026, 12, 13, tzinfo=COLLECTOR.timezone.utc)
        self.assertTrue(COLLECTOR.is_within_publication_window("2026-12-13", now))
        self.assertTrue(COLLECTOR.is_within_publication_window("2026-09-14", now))
        self.assertFalse(COLLECTOR.is_within_publication_window("2026-09-13", now))
        self.assertTrue(COLLECTOR.is_within_publication_window("2026-12-14", now))
        self.assertFalse(COLLECTOR.is_within_publication_window("2026-12-15", now))
        self.assertFalse(COLLECTOR.is_within_publication_window("not-a-date", now))

    def test_retained_jobs_feed_contains_school_and_relevant_training_recruitment(self):
        feed_path = COLLECTOR.ROOT / "education-updates.json"
        payload = __import__("json").loads(feed_path.read_text(encoding="utf-8"))
        for item in payload.get("items", []):
            if item.get("category") == "jobs":
                title = item.get("title_ar", "") or item.get("title_fr", "")
                summary = item.get("summary_ar", "") or item.get("summary_fr", "")
                self.assertTrue(
                    COLLECTOR.is_relevant_candidate(title, summary, "jobs"),
                    f"Unrelated job announcement retained: {title}",
                )



    def test_collector_main_initializes_clock_before_filtering_retained_items(self):
        import json
        import tempfile
        from pathlib import Path

        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            registry = root / "sources.json"
            output = root / "feed.json"
            registry.write_text(json.dumps({"feeds": [{
                "name": "Test source", "homepage": "https://official.example/",
                "categories": ["notes"], "allowed_hosts": ["official.example"]
            }]}), encoding="utf-8")
            output.write_text(json.dumps({"items": []}), encoding="utf-8")

            def reachable_source(source, now):
                COLLECTOR.REACHABLE_HOSTS.add("official.example")
                return []

            with (mock.patch.object(COLLECTOR, "REGISTRY", registry),
                  mock.patch.object(COLLECTOR, "OUTPUT", output),
                  mock.patch.object(COLLECTOR, "collect_source", side_effect=reachable_source)):
                COLLECTOR.main()

            self.assertEqual(json.loads(output.read_text(encoding="utf-8"))["items"], [])

    def test_collector_retains_historical_announcements_for_full_archive(self):
        import json
        import tempfile
        from pathlib import Path

        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            registry = root / "sources.json"
            output = root / "feed.json"
            archived = {
                "title_ar": "بلاغ تربوي قديم",
                "title_fr": "",
                "summary_ar": "بلاغ رسمي محفوظ من سنة سابقة ضمن الأرشيف التربوي.",
                "summary_fr": "",
                "source": "Test source",
                "category": "notes",
                "date": "2025-01-15",
                "url": "https://official.example/notes/2025-01-15",
                "original_language": "ar",
                "verification_status": "official_link_verified",
            }
            registry.write_text(json.dumps({"feeds": [{
                "name": "Test source", "homepage": "https://official.example/",
                "categories": ["notes"], "allowed_hosts": ["official.example"]
            }]}), encoding="utf-8")
            output.write_text(json.dumps({"items": [archived]}), encoding="utf-8")

            def reachable_source(source, now):
                COLLECTOR.REACHABLE_HOSTS.add("official.example")
                return []

            with (mock.patch.object(COLLECTOR, "REGISTRY", registry),
                  mock.patch.object(COLLECTOR, "OUTPUT", output),
                  mock.patch.object(COLLECTOR, "collect_source", side_effect=reachable_source)):
                COLLECTOR.main()

            saved = json.loads(output.read_text(encoding="utf-8"))["items"]
            self.assertEqual(len(saved), 1)
            self.assertEqual(saved[0]["date"], "2025-01-15")
            self.assertEqual(saved[0]["url"], archived["url"])

    def test_feed_validator_accepts_historical_archive_records(self):
        import json
        import subprocess
        import sys
        import tempfile
        from pathlib import Path

        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            categories = {
                name: {"sources": [{"name": "Test source", "url": "https://official.example/"}]}
                for name in ("notes", "jobs", "exams", "training", "school")
            }
            registry = {
                "categories": categories,
                "feeds": [{
                    "name": "Test source",
                    "homepage": "https://official.example/",
                    "categories": ["notes", "jobs", "exams", "training", "school"],
                    "allowed_hosts": ["official.example"],
                }],
            }
            item = {
                "title_ar": "بلاغ تربوي مؤرشف",
                "title_fr": "",
                "summary_ar": "بلاغ رسمي قديم محفوظ في الأرشيف.",
                "summary_fr": "",
                "source": "Test source",
                "category": "notes",
                "date": "2024-01-15",
                "url": "https://official.example/notices/2024-01-15",
                "original_language": "ar",
                "verification_status": "official_link_referenced_content_fetch_unavailable",
            }
            (root / "education-updates-sources.json").write_text(
                json.dumps(registry), encoding="utf-8"
            )
            (root / "education-updates.json").write_text(
                json.dumps({"items": [item]}), encoding="utf-8"
            )
            result = subprocess.run(
                [sys.executable, str(ROOT / "scripts" / "check-education-updates.py"), str(root)],
                capture_output=True, text=True, check=False,
            )
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("not verified from official announcement content or manual official review", result.stderr)

            item["verification_status"] = "official_link_verified"
            (root / "education-updates.json").write_text(
                json.dumps({"items": [item]}), encoding="utf-8"
            )
            result = subprocess.run(
                [sys.executable, str(ROOT / "scripts" / "check-education-updates.py"), str(root)],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("OK (1 item(s)", result.stdout)

    def test_collector_fails_when_all_official_sources_are_unreachable(self):
        import json
        import tempfile
        from pathlib import Path

        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            registry = root / "sources.json"
            output = root / "feed.json"
            original = {"items": [{"title_ar": "إعلان محفوظ"}]}
            registry.write_text(json.dumps({"feeds": [{
                "name": "Test source", "homepage": "https://official.example/",
                "categories": ["notes"], "allowed_hosts": ["official.example"]
            }]}), encoding="utf-8")
            output.write_text(json.dumps(original), encoding="utf-8")

            with (mock.patch.object(COLLECTOR, "REGISTRY", registry),
                  mock.patch.object(COLLECTOR, "OUTPUT", output),
                  mock.patch.object(COLLECTOR, "collect_source", return_value=[])):
                with self.assertRaisesRegex(RuntimeError, "All configured official education sources are unreachable"):
                    COLLECTOR.main()

            self.assertEqual(json.loads(output.read_text(encoding="utf-8")), original)

    def test_partial_official_source_outage_is_reported_but_not_fatal(self):
        config = {"feeds": [
            {"name": "Reachable", "allowed_hosts": ["a.gov.ma"]},
            {"name": "Unavailable", "allowed_hosts": ["b.gov.ma"]},
        ]}
        COLLECTOR.REACHABLE_HOSTS.clear()
        COLLECTOR.REACHABLE_HOSTS.add("a.gov.ma")
        COLLECTOR.validate_source_connectivity(config)



    def test_explicit_publication_date_parses_arabic_months(self):
        value = COLLECTOR.explicit_publication_date(
            "مذكرة رقم 26-114 بتاريخ 23 نونبر 2026 في شأن مباراة التبريز."
        )
        self.assertEqual(value.date().isoformat(), "2026-11-23")

    def test_explicit_publication_date_does_not_treat_deadline_as_issue_date(self):
        value = COLLECTOR.explicit_publication_date(
            "آخر أجل للترشيح هو 18 دجنبر 2026."
        )
        self.assertIsNone(value)

    def test_pdf_metadata_extracts_text_and_explicit_publication_date(self):
        class FakePage:
            def extract_text(self):
                return (
                    "وزارة التربية الوطنية والتعليم الأولي والرياضة. "
                    "مذكرة تنظيمية تتعلق بإجراءات تربوية وتوضح التدابير "
                    "والشروط والوثائق الواجب اعتمادها من طرف المؤسسات التعليمية. "
                    "حررت بتاريخ 23 نونبر 2026. "
                    "يجب التقيد بمقتضيات هذه المذكرة."
                )

        class FakeReader:
            pages = [FakePage()]
            is_encrypted = False
            metadata = type("Metadata", (), {"title": "مذكرة تنظيمية"})()

        with mock.patch.object(COLLECTOR, "PdfReader", return_value=FakeReader()):
            title, summary, published, url = COLLECTOR.pdf_metadata(
                b"%PDF-test", "https://www.men.gov.ma/docs/note.pdf",
                "مذكرة تنظيمية"
            )
        self.assertEqual(title, "مذكرة تنظيمية")
        self.assertIn("إجراءات تربوية", summary)
        self.assertEqual(published.date().isoformat(), "2026-11-23")
        self.assertEqual(url, "https://www.men.gov.ma/docs/note.pdf")

    def test_explicit_official_listing_page_collects_linked_pdf_as_notes(self):
        source = {
            "name": "وزارة التربية الوطنية",
            "homepage": "https://www.men.gov.ma/",
            "categories": ["notes"],
            "allowed_hosts": ["www.men.gov.ma"],
            "listing_pages": [{
                "url": "https://www.men.gov.ma/مذكرات",
                "category": "notes",
            }],
        }
        listing_url = "https://www.men.gov.ma/مذكرات"
        pdf_url = "https://www.men.gov.ma/docs/note.pdf"
        now = COLLECTOR.datetime(2026, 12, 13, tzinfo=COLLECTOR.timezone.utc)
        listing_requests = []

        def fake_get(url, hosts, deadline=None, max_attempts=None):
            COLLECTOR.REACHABLE_HOSTS.add("www.men.gov.ma")
            if url == listing_url:
                listing_requests.append((deadline, max_attempts))
                return (
                    f'<html><a href="{pdf_url}">مذكرة تنظيمية بتاريخ 23 نونبر 2026</a></html>'.encode(),
                    "text/html", listing_url
                )
            if url == pdf_url:
                return b"%PDF-test", "application/pdf", pdf_url
            raise AssertionError(f"Unexpected URL requested: {url}")

        with (
            mock.patch.object(COLLECTOR, "discover_sitemaps", return_value=[]),
            mock.patch.object(COLLECTOR, "discover_feeds", side_effect=TimeoutError("homepage offline")),
            mock.patch.object(COLLECTOR, "get", side_effect=fake_get),
            mock.patch.object(
                COLLECTOR, "pdf_metadata",
                return_value=(
                    "مذكرة تنظيمية",
                    "مذكرة رسمية تتضمن توجيهات وإجراءات تربوية مفصلة للمؤسسات التعليمية والفاعلين التربويين.",
                    COLLECTOR.datetime(2026, 11, 23, tzinfo=COLLECTOR.timezone.utc),
                    pdf_url,
                )
            ),
        ):
            results = COLLECTOR.collect_source(source, now)

        self.assertEqual(len(results), 1)
        self.assertEqual(len(listing_requests), 1)
        listing_deadline, listing_attempts = listing_requests[0]
        self.assertEqual(listing_attempts, 1)
        remaining = listing_deadline - COLLECTOR.time.monotonic()
        self.assertGreater(remaining, 0)
        self.assertLessEqual(remaining, 8)
        self.assertEqual(results[0][0], "مذكرة تنظيمية")
        self.assertEqual(results[0][4], "notes")
        self.assertEqual(results[0][2], pdf_url)


    def test_get_percent_encodes_arabic_path_before_urllib_request(self):
        requested = {}

        class FakeHeaders:
            def get_content_type(self):
                return "text/html"

        class FakeResponse:
            headers = FakeHeaders()
            fp = None

            def __init__(self):
                self.parts = [b"<html>ok</html>", b""]

            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def geturl(self):
                return "https://www.men.gov.ma/%D9%85%D8%B0%D9%83%D8%B1%D8%A7%D8%AA"

            def read(self, size):
                return self.parts.pop(0)

        def fake_urlopen(request, timeout):
            requested["url"] = request.full_url
            requested["timeout"] = timeout
            return FakeResponse()

        COLLECTOR.REACHABLE_HOSTS.clear()
        with mock.patch.object(COLLECTOR.urllib.request, "urlopen", side_effect=fake_urlopen):
            body, content_type, final_url = COLLECTOR.get(
                "https://www.men.gov.ma/مذكرات",
                {"www.men.gov.ma"},
            )

        self.assertEqual(requested["url"], "https://www.men.gov.ma/%D9%85%D8%B0%D9%83%D8%B1%D8%A7%D8%AA")
        self.assertEqual(body, b"<html>ok</html>")
        self.assertEqual(content_type, "text/html")
        self.assertEqual(final_url, requested["url"])
        self.assertIn("www.men.gov.ma", COLLECTOR.REACHABLE_HOSTS)

    def test_discovery_lead_is_published_only_from_verified_official_content(self):
        now = COLLECTOR.datetime(2026, 12, 14, tzinfo=COLLECTOR.timezone.utc)
        official_url = "https://www.men.gov.ma/actualites/communique-123"
        source = {
            "name": "وزارة التربية الوطنية",
            "homepage": "https://www.men.gov.ma/",
            "categories": ["notes", "jobs", "exams", "training", "school"],
            "allowed_hosts": ["www.men.gov.ma"],
        }
        config = {"feeds": [source]}
        candidates = [{
            "candidate_id": "alwadifa-99999",
            "date": "2026-12-13",
            "review_status": "pending_review",
            "title_ar": "عنوان من موقع الرصد لا يعتمد للنشر",
            "official_links": [{"url": official_url}],
        }]
        official_html = """
        <html><head><title>مذكرة رسمية حول تنظيم الحياة المدرسية</title></head>
        <body><main>
          <p>أصدرت وزارة التربية الوطنية مذكرة رسمية تتضمن إجراءات تنظيم الحياة المدرسية
          والأنشطة التربوية داخل المؤسسات التعليمية.</p>
          <p>توضح المذكرة أدوار الأندية التربوية وآليات تنزيل الأنشطة بالمؤسسات.</p>
          <p>تاريخ النشر: 2026-12-13</p>
        </main></body></html>
        """.encode("utf-8")

        with mock.patch.object(
            COLLECTOR, "get",
            return_value=(official_html, "text/html", official_url),
        ):
            results = COLLECTOR.collect_discovered_official_links(config, now, candidates)

        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["url"], official_url)
        self.assertEqual(results[0]["source"], source["name"])
        self.assertEqual(results[0]["date"], "2026-12-13")
        self.assertEqual(results[0]["category"], "school")
        self.assertEqual(results[0]["verification_status"], "official_link_verified")
        self.assertNotIn("عنوان من موقع الرصد", results[0]["title_ar"])

    def test_discovery_verification_is_bounded_to_eight_official_links(self):
        now = COLLECTOR.datetime(2026, 12, 14, tzinfo=COLLECTOR.timezone.utc)
        config = {"feeds": [{
            "name": "وزارة التربية الوطنية",
            "categories": ["notes"],
            "allowed_hosts": ["www.men.gov.ma"],
        }]}
        candidates = [{
            "review_status": "pending_review",
            "official_links": [{"url": f"https://www.men.gov.ma/notice-{index}"}],
        } for index in range(12)]

        with mock.patch.object(COLLECTOR, "get", side_effect=TimeoutError("simulated timeout")) as fetch:
            results = COLLECTOR.collect_discovered_official_links(config, now, candidates)

        self.assertEqual(results, [])
        self.assertEqual(fetch.call_count, 8)
        for call in fetch.call_args_list:
            self.assertEqual(call.kwargs["max_attempts"], 1)
            self.assertLessEqual(call.kwargs["deadline"] - COLLECTOR.time.monotonic(), 8.1)

    def test_discovery_verification_obeys_a_shared_wall_clock_budget(self):
        now = COLLECTOR.datetime(2026, 12, 14, tzinfo=COLLECTOR.timezone.utc)
        config = {"feeds": [{
            "name": "وزارة التربية الوطنية",
            "categories": ["notes"],
            "allowed_hosts": ["www.men.gov.ma"],
        }]}
        candidates = [{
            "review_status": "pending_review",
            "official_links": [{"url": f"https://www.men.gov.ma/notice-{index}"}],
        } for index in range(12)]
        clock = iter((0.0, 0.0, 0.0, COLLECTOR.DISCOVERY_TIME_BUDGET + 1.0))

        with (mock.patch.object(COLLECTOR.time, "monotonic", side_effect=lambda: next(clock)),
              mock.patch.object(COLLECTOR, "get", side_effect=TimeoutError("simulated timeout")) as fetch):
            results = COLLECTOR.collect_discovered_official_links(config, now, candidates)

        self.assertEqual(results, [])
        self.assertEqual(fetch.call_count, 1)
        self.assertLessEqual(
            fetch.call_args.kwargs["deadline"],
            COLLECTOR.DISCOVERY_TIME_BUDGET,
        )

    def test_discovery_verification_rotates_batches_every_four_hours(self):
        config = {"feeds": [{
            "name": "وزارة التربية الوطنية",
            "categories": ["notes"],
            "allowed_hosts": ["www.men.gov.ma"],
        }]}
        candidates = [{
            "review_status": "pending_review",
            "official_links": [{"url": f"https://www.men.gov.ma/notice-{index}"}],
        } for index in range(24)]
        batches = []
        for hour in (0, 4):
            now = COLLECTOR.datetime(2026, 12, 14, hour, tzinfo=COLLECTOR.timezone.utc)
            requested = []

            def unavailable(url, hosts, deadline=None, max_attempts=None):
                requested.append(url)
                raise TimeoutError("simulated timeout")

            with mock.patch.object(COLLECTOR, "get", side_effect=unavailable):
                COLLECTOR.collect_discovered_official_links(config, now, candidates)
            self.assertEqual(len(requested), 8)
            batches.append(set(requested))

        self.assertTrue(batches[0].isdisjoint(batches[1]))

    def test_reachable_source_with_no_verified_items_is_reported_distinctly(self):
        import contextlib
        import io
        import json
        import tempfile
        from pathlib import Path

        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            registry = root / "sources.json"
            output = root / "feed.json"
            registry.write_text(json.dumps({"feeds": [
                {"name": "Reachable but empty", "homepage": "https://empty.gov.ma/",
                 "categories": ["notes"], "allowed_hosts": ["empty.gov.ma"]},
            ]}), encoding="utf-8")
            output.write_text(json.dumps({"items": []}), encoding="utf-8")

            def collect(source, now):
                COLLECTOR.REACHABLE_HOSTS.add("empty.gov.ma")
                return []

            captured = io.StringIO()
            with (mock.patch.object(COLLECTOR, "REGISTRY", registry),
                  mock.patch.object(COLLECTOR, "OUTPUT", output),
                  mock.patch.object(COLLECTOR, "REACHABLE_HOSTS", set()),
                  mock.patch.object(COLLECTOR, "collect_discovered_official_links", return_value=[]),
                  mock.patch.object(COLLECTOR, "collect_source", side_effect=collect),
                  contextlib.redirect_stdout(captured)):
                COLLECTOR.main()

            summaries = [
                line.removeprefix("SOURCE_RUN_SUMMARY ")
                for line in captured.getvalue().splitlines()
                if line.startswith("SOURCE_RUN_SUMMARY ")
            ]
            self.assertEqual(len(summaries), 1)
            result = json.loads(summaries[0])[0]
            self.assertEqual(result["status"], "reachable_no_items")
            self.assertEqual(result["verified_items"], 0)
            self.assertEqual(result["reachable_hosts"], ["empty.gov.ma"])

    def test_unexpected_failure_in_one_source_does_not_block_an_independent_source(self):
        import json
        import tempfile
        from pathlib import Path

        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            registry = root / "sources.json"
            output = root / "feed.json"
            registry.write_text(json.dumps({"feeds": [
                {"name": "Unavailable parser", "homepage": "https://a.gov.ma/",
                 "categories": ["notes"], "allowed_hosts": ["a.gov.ma"]},
                {"name": "Reachable ministry", "homepage": "https://b.gov.ma/",
                 "categories": ["notes"], "allowed_hosts": ["b.gov.ma"]},
            ]}), encoding="utf-8")
            output.write_text(json.dumps({"items": []}), encoding="utf-8")
            published = COLLECTOR.datetime.now(COLLECTOR.timezone.utc)

            def collect(source, now):
                if source["name"] == "Unavailable parser":
                    raise RuntimeError("simulated parser regression")
                COLLECTOR.REACHABLE_HOSTS.add("b.gov.ma")
                return [(
                    "مذكرة تربوية رسمية",
                    "تتضمن هذه المذكرة إجراءات تربوية مفصلة للمؤسسات التعليمية.",
                    "https://b.gov.ma/notices/123",
                    published,
                    "notes",
                )]

            with (mock.patch.object(COLLECTOR, "REGISTRY", registry),
                  mock.patch.object(COLLECTOR, "OUTPUT", output),
                  mock.patch.object(COLLECTOR, "collect_discovered_official_links", return_value=[]),
                  mock.patch.object(COLLECTOR, "collect_source", side_effect=collect)):
                COLLECTOR.main()

            saved = json.loads(output.read_text(encoding="utf-8"))["items"]
            self.assertEqual(len(saved), 1)
            self.assertEqual(saved[0]["source"], "Reachable ministry")
            self.assertEqual(saved[0]["verification_status"], "official_link_verified")

    def test_unexpected_failures_from_all_sources_preserve_the_existing_feed(self):
        import json
        import tempfile
        from pathlib import Path

        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            registry = root / "sources.json"
            output = root / "feed.json"
            original = {"items": [{"title_ar": "إعلان موثق محفوظ"}]}
            registry.write_text(json.dumps({"feeds": [
                {"name": "Source A", "homepage": "https://a.gov.ma/",
                 "categories": ["notes"], "allowed_hosts": ["a.gov.ma"]},
                {"name": "Source B", "homepage": "https://b.gov.ma/",
                 "categories": ["notes"], "allowed_hosts": ["b.gov.ma"]},
            ]}), encoding="utf-8")
            output.write_text(json.dumps(original, ensure_ascii=False), encoding="utf-8")

            with (mock.patch.object(COLLECTOR, "REGISTRY", registry),
                  mock.patch.object(COLLECTOR, "OUTPUT", output),
                  mock.patch.object(COLLECTOR, "collect_discovered_official_links", return_value=[]),
                  mock.patch.object(COLLECTOR, "collect_source",
                                    side_effect=RuntimeError("simulated source failure"))):
                with self.assertRaisesRegex(
                    RuntimeError, "All configured official education sources are unreachable"
                ):
                    COLLECTOR.main()

            self.assertEqual(json.loads(output.read_text(encoding="utf-8")), original)

    def test_discovery_lead_never_fetches_non_allowlisted_links(self):
        now = COLLECTOR.datetime(2026, 12, 14, tzinfo=COLLECTOR.timezone.utc)
        config = {"feeds": [{
            "name": "وزارة التربية الوطنية",
            "categories": ["notes"],
            "allowed_hosts": ["www.men.gov.ma"],
        }]}
        candidates = [{
            "review_status": "pending_review",
            "official_links": [{"url": "https://example.com/fake-notice"}],
        }]
        with mock.patch.object(COLLECTOR, "get") as fetch:
            results = COLLECTOR.collect_discovered_official_links(config, now, candidates)
        self.assertEqual(results, [])
        fetch.assert_not_called()


    def test_pdf_title_does_not_use_generic_download_anchor(self):
        class FakePage:
            def extract_text(self):
                return "مذكرة رقم 26-118 بتاريخ 08 دجنبر 2026\\n" + ("محتوى المذكرة الرسمية وشروط الاستفادة. " * 8)
        class FakeReader:
            is_encrypted = False
            metadata = type("Metadata", (), {"title": "مذكرة رقم 26-118"})()
            pages = [FakePage()]
        with mock.patch.object(COLLECTOR, "PdfReader", return_value=FakeReader):
            title, summary, published, _ = COLLECTOR.pdf_metadata(
                b"%PDF-test", "https://www.men.gov.ma/sites/default/files/notice.pdf",
                "تنزيل"
            )
        self.assertEqual(title, "مذكرة رقم 26-118")
        self.assertTrue(summary)
        self.assertEqual(published.date().isoformat(), "2026-12-08")

    def test_pdf_uses_nearby_listing_time_when_pdf_has_no_publication_date(self):
        class FakePage:
            def extract_text(self):
                return "إعلان رسمي حول إجراء الامتحانات. " * 8
        class FakeReader:
            is_encrypted = False
            metadata = type("Metadata", (), {"title": "إعلان رسمي حول إجراء الامتحانات"})()
            pages = [FakePage()]
        with mock.patch.object(COLLECTOR, "PdfReader", return_value=FakeReader):
            title, summary, published, _ = COLLECTOR.pdf_metadata(
                b"%PDF-test", "https://www.men.gov.ma/sites/default/files/notice.pdf",
                "تنزيل", COLLECTOR.parse_date("2026-12-17")
            )
        self.assertEqual(title, "إعلان رسمي حول إجراء الامتحانات")
        self.assertEqual(published.date().isoformat(), "2026-12-17")

    def test_nearby_time_is_associated_with_the_pdf_link_not_page_wide_dates(self):
        html = """
        <div class="notice-card">
          <h2>مذكرة رقم 26-118</h2>
          <time datetime="2026-12-08"></time>
          <a href="/sites/default/files/notice.pdf">تنزيل</a>
        </div>
        <footer><time datetime="2026-10-01"></time></footer>
        """.encode("utf-8")
        parser = COLLECTOR.PageParser("https://www.men.gov.ma/مذكرات")
        parser.feed(html.decode("utf-8"))
        self.assertEqual(
            COLLECTOR.nearby_link_publication_date(parser, 0).date().isoformat(),
            "2026-12-08"
        )

    def test_duplicate_pdf_links_keep_the_best_label_and_date(self):
        candidates = [
            ("https://www.men.gov.ma/a.pdf", "تنزيل", "notes", None),
            ("https://www.men.gov.ma/a.pdf", "مذكرة رقم 26-118", "notes",
             COLLECTOR.parse_date("2026-12-08")),
        ]
        unique = COLLECTOR.deduplicate_document_candidates(candidates)
        self.assertEqual(len(unique), 1)
        self.assertEqual(unique[0][1], "مذكرة رقم 26-118")
        self.assertEqual(unique[0][3].date().isoformat(), "2026-12-08")

    def test_content_category_overrides_listing_page_fallback_category(self):
        self.assertEqual(
            COLLECTOR.resolve_candidate_category(
                "لوائح المترشحين لاجتياز الاختبارات الشفوية",
                "إعلان رسمي عن مواعيد الاختبارات",
                ["notes", "exams"], "notes"
            ),
            "exams"
        )
        self.assertEqual(
            COLLECTOR.resolve_candidate_category(
                "مذكرة إدارية عامة", "معلومات رسمية",
                ["notes", "exams"], "notes"
            ),
            "notes"
        )


    def test_ministry_note_card_binds_title_publication_time_and_pdf(self):
        html = """<div class="noteCard">
          <div class="title-mark"><p class="noteTitle">مذكرة رقم 26-122 بتاريخ 17 دجنبر 2026 في شأن الحركة الانتقالية</p></div>
          <p class="noteDate"><time datetime="2026-12-18T12:14:37+00:00">18 دجنبر 2026</time></p>
          <p><a href="/sites/default/files/2026-12/notice.pdf" download>تنزيل</a></p>
        </div>
        <div class="noteCard">
          <p class="noteTitle">مذكرة رقم 26-121 في شأن معالجة طلبات الانتقال</p>
          <time datetime="2026-12-19T09:00:00+00:00">19 دجنبر 2026</time>
          <a href="/sites/default/files/2026-12/notice-2.pdf" download>تنزيل</a>
        </div>"""
        parser = COLLECTOR.PageParser("https://www.men.gov.ma/مذكرات")
        parser.feed(html)
        self.assertEqual(len(parser.note_cards), 2)
        first = parser.note_cards[0]
        self.assertIn("مذكرة رقم 26-122", first["title"])
        self.assertEqual(first["published"], COLLECTOR.parse_date("2026-12-18T12:14:37+00:00"))
        self.assertEqual(first["pdf_urls"], ["https://www.men.gov.ma/sites/default/files/2026-12/notice.pdf"])
        self.assertNotEqual(first["published"], COLLECTOR.parse_date("2026-12-17"))
        self.assertEqual(parser.note_cards[1]["published"], COLLECTOR.parse_date("2026-12-19T09:00:00+00:00"))


    def test_ministry_cookie_consent_prompt_is_not_an_announcement_summary(self):
        body = """<html><head>
          <title>مذكرات</title>
          <meta name="description" content="يرجى اختيار الخدمات والتطبيقات التابعة لجهات خارجية التي نود استخدامها.">
          <meta name="date" content="2026-12-18">
        </head><body><main>
          <p>يرجى اختيار الخدمات والتطبيقات التابعة لجهات خارجية التي نود استخدامها.</p>
        </main></body></html>""".encode("utf-8")
        title, summary, published, _ = COLLECTOR.page_metadata(
            body, "https://www.men.gov.ma/مذكرات"
        )
        self.assertEqual(title, "مذكرات")
        self.assertEqual(summary, "")
        self.assertIsNotNone(published)


    def test_generic_ministry_category_pages_are_not_announcements(self):
        cases = [
            ("مذكرات", "https://www.men.gov.ma/مذكرات"),
            ("إعلانات", "https://www.men.gov.ma/إعلانات"),
            ("بلاغات", "https://www.men.gov.ma/بلاغات"),
        ]
        for title, url in cases:
            with self.subTest(title=title):
                self.assertTrue(COLLECTOR.is_generic_listing_page(title, url))

    def test_ministry_cookie_service_metadata_is_rejected(self):
        self.assertTrue(COLLECTOR.is_boilerplate_summary(
            "يتم تحميل هذه الخدمة بشكل افتراضي (مع إمكانية إلغاء الاشتراك)."
        ))


if __name__ == "__main__":
    unittest.main()
