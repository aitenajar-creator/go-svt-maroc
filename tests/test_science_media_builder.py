from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "_tools"))
from science_media_search import (FALLBACK_QUERIES, collect_search_items, fetch_imageinfo_pages, is_candidate_relevant, candidate_rejection_reason)


class ScienceMediaFallbackTests(unittest.TestCase):

    def test_scientific_screen_rejects_wrong_organ_and_non_human_specimens(self):
        cases = [
            ("human heart anatomy specimen", "Dog heart specimen", "", "CC BY 4.0", "Photographer", False),
            ("human lungs respiratory system anatomy specimen", "Crane throat structure", "", "CC BY 4.0", "Photographer", False),
            ("human heart anatomy specimen", "Goat heart dissection specimen", "", "CC BY 4.0", "Photographer", False),
            ("human brain spinal cord anatomy specimen", "Fish brain anatomy specimen", "", "CC BY 4.0", "Photographer", False),
            ("human skeleton bones anatomy specimen", "Deer skeleton specimen", "", "CC BY 4.0", "Photographer", False),
            ("human lungs respiratory system anatomy specimen", "Frog lung anatomy specimen", "", "CC BY 4.0", "Photographer", False),
            ("human heart anatomy specimen", "Impala heart 01", "", "CC BY 4.0", "Photographer", False),
            ("human kidneys urinary system anatomy specimen", "Mammal kidneys specimen", "", "CC BY 4.0", "Photographer", False),
            ("human digestive system anatomy specimen", "Sea urchin internal digestive anatomy", "", "CC BY 4.0", "Photographer", False),
            ("human digestive system anatomy specimen", "Echinoderm digestive tract specimen", "", "CC BY 4.0", "Photographer", False),
            ("human digestive system anatomy specimen", "Octopus internal anatomy", "", "CC BY 4.0", "Photographer", False),
            ("human skeleton bones anatomy specimen", "Comparative Anatomy skeleton", "", "CC BY 4.0", "Photographer", False),
            ("human kidneys urinary system anatomy specimen", "Human digestive tract", "", "CC BY 4.0", "Photographer", False),
            ("human heart anatomy specimen", "Human heart anatomical specimen", "", "CC BY 4.0", "Photographer", True),
        ]
        for query, title, description, license_name, author, expected in cases:
            with self.subTest(title=title):
                self.assertEqual(
                    is_candidate_relevant(query, title, description, license_name, author),
                    expected,
                )

    def test_scientific_screen_exposes_actionable_rejection_reasons(self):
        self.assertEqual(candidate_rejection_reason(
            "human heart anatomy specimen", "Dog heart specimen", "",
            "CC BY 4.0", "Photographer"), "non_human_specimen")
        self.assertEqual(candidate_rejection_reason(
            "human lungs respiratory system anatomy specimen", "Crane throat structure", "",
            "CC BY 4.0", "Photographer"), "non_human_specimen")
        self.assertEqual(candidate_rejection_reason(
            "human heart anatomy specimen", "Human heart specimen", "",
            "CC BY 4.0", ""), "missing_license_or_author")
        self.assertEqual(candidate_rejection_reason(
            "human digestive system anatomy specimen", "Sea urchin internal anatomy", "",
            "CC BY 4.0", "Photographer"), "non_human_specimen")

    def test_scientific_screen_requires_attribution_and_license(self):
        self.assertFalse(is_candidate_relevant(
            "human heart anatomy specimen", "Human heart specimen", "",
            "CC BY 4.0", "",))
        self.assertFalse(is_candidate_relevant(
            "human heart anatomy specimen", "Human heart specimen", "",
            "", "Photographer",))

    def test_scientific_screen_requires_microscopy_method_and_subject(self):
        self.assertFalse(is_candidate_relevant(
            "human neuron histology microscopy micrograph",
            "Human neuron illustration", "", "CC BY 4.0", "Photographer"))
        self.assertTrue(is_candidate_relevant(
            "human neuron histology microscopy micrograph",
            "Human neuron histology micrograph", "", "CC BY 4.0", "Photographer"))
        self.assertEqual(candidate_rejection_reason(
            "human blood smear microscope red white blood cells",
            "The Microscopic Diversity of Unicellular Eukaryotes",
            "Histological preparation stained with haematoxylin",
            "CC BY 4.0", "Photographer"
        ), "microscopy_subject_mismatch")
        self.assertIsNone(candidate_rejection_reason(
            "human blood smear microscope red white blood cells",
            "Human blood smear with erythrocytes and leukocytes",
            "Blood film under light microscopy",
            "CC BY 4.0", "Photographer"
        ))
        for fluid_title in (
            "Wright stained smear of ascitic fluid microscopy",
            "Pleural fluid cells stained for microscopy",
            "Peritoneal fluid smear preparation",
        ):
            with self.subTest(title=fluid_title):
                self.assertEqual(candidate_rejection_reason(
                    "human blood smear microscope red white blood cells",
                    fluid_title, "Microscopic fluid preparation",
                    "CC BY 4.0", "Photographer",
                ), "blood_smear_subject_mismatch")

    def test_plant_cell_screen_does_not_accept_generic_animal_or_human_cells(self):
        for title in (
            "Human epithelial cells light microscopy",
            "Animal cells histology micrograph",
            "Mammalian cell light microscope image",
        ):
            with self.subTest(title=title):
                self.assertEqual(candidate_rejection_reason(
                    "plant cell microscopy chloroplast", title, "",
                    "CC BY 4.0", "Photographer"
                ), "microscopy_subject_mismatch")
        self.assertIsNone(candidate_rejection_reason(
            "plant cell microscopy chloroplast",
            "Elodea leaf plant cells with chloroplasts light micrograph",
            "", "CC BY 4.0", "Photographer"
        ))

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
            "human blood cells microscopy",
            "human heart anatomy specimen",
            "fossils biodiversity paleontology",
            "green leaf macro photography leaf veins",
            "human lungs respiratory system anatomy specimen",
            "human digestive system anatomy specimen",
            "human kidneys urinary system anatomy specimen",
            "human heart cardiovascular anatomy specimen",
            "human brain spinal cord anatomy specimen",
            "DNA molecule model scientific photography",
            "forest ecosystem biodiversity field photography",
        )
        for query in expected:
            with self.subTest(query=query):
                self.assertTrue(FALLBACK_QUERIES[query])


    def test_generic_blood_and_epithelial_topics_reject_disease_specific_images(self):
        cases = (
            (
                "human blood cells microscopy",
                "Red blood cells infected with malaria",
                "Plasmodium parasites in erythrocytes",
            ),
            (
                "human blood cells microscopy",
                "Human Blood (Child) with Anisocytosis",
                "Peripheral blood smear showing anisocytosis",
            ),
            (
                "human blood smear microscope red white blood cells",
                "Peripheral blood film with sickle cells",
                "Sickle-cell disease morphology in erythrocytes",
            ),
            (
                "human epithelial tissue histology microscope",
                "Sequential sections of colon epithelium near a cancer",
                "Reduced expression of DNA repair markers near a cancer",
            ),
        )
        for query, title, description in cases:
            with self.subTest(query=query):
                self.assertEqual(
                    candidate_rejection_reason(
                        query, title, description, "CC BY 4.0", "Photographer"
                    ),
                    "disease_specific_specimen",
                )

        self.assertIsNone(candidate_rejection_reason(
            "human blood cells microscopy",
            "Human peripheral blood smear with erythrocytes and leukocytes",
            "Normal human blood film under light microscopy",
            "CC BY 4.0", "Photographer",
        ))
        self.assertIsNone(candidate_rejection_reason(
            "human epithelial tissue histology microscope",
            "Human stratified squamous epithelium histology micrograph",
            "Normal human epithelial tissue under light microscopy",
            "CC BY 4.0", "Photographer",
        ))

    def test_archive_pages_are_not_specimen_photographs(self):
        cases = (
            (
                "fossils biodiversity paleontology",
                "A report on the Cretaceous paleontology of New Jersey (Page 965) BHL17942033.jpg",
            ),
            (
                "human skeleton bones anatomy specimen",
                "Bulletin of the Warren Anatomical Museum (1910) (14740156466).jpg",
            ),
        )
        for query, title in cases:
            with self.subTest(title=title):
                self.assertEqual(
                    candidate_rejection_reason(
                        query, title, "Digitized archive scan",
                        "CC BY 4.0", "Photographer",
                    ),
                    "documentary_scan_not_specimen",
                )

        self.assertIsNone(candidate_rejection_reason(
            "fossils biodiversity paleontology",
            "Ammonite fossil specimen photograph",
            "Fossil specimen in a natural history collection",
            "CC BY 4.0", "Photographer",
        ))

    def test_epithelial_topic_rejects_dermal_collagen_without_epithelium(self):
        self.assertEqual(candidate_rejection_reason(
            "human epithelial tissue histology microscope",
            "Histology of collagen of skin - low magnification",
            "Human skin connective tissue under light microscopy",
            "CC BY 4.0", "Photographer",
        ), "microscopy_subject_mismatch")

        self.assertIsNone(candidate_rejection_reason(
            "human epithelial tissue histology microscope",
            "Human epidermis epithelium histology micrograph",
            "Normal epithelial tissue under light microscopy",
            "CC BY 4.0", "Photographer",
        ))

    def test_human_epithelial_and_muscle_searches_reject_explicit_non_human_specimens(self):
        cases = (
            ("human epithelial tissue histology microscope", "Mouse intestinal epithelium histology"),
            ("human muscle tissue histology microscopy", "Rabbit skeletal muscle histology"),
        )
        for query, title in cases:
            with self.subTest(query=query, title=title):
                self.assertEqual(
                    candidate_rejection_reason(
                        query, title, "Histology micrograph",
                        "CC BY 4.0", "Photographer",
                    ),
                    "non_human_specimen",
                )

        self.assertIsNone(candidate_rejection_reason(
            "human epithelial tissue histology microscope",
            "Human stratified squamous epithelium histology micrograph",
            "Human tissue section under light microscopy",
            "CC BY 4.0", "Photographer",
        ))
        self.assertIsNone(candidate_rejection_reason(
            "human muscle tissue histology microscopy",
            "Human skeletal muscle fibers histology micrograph",
            "Human tissue section under light microscopy",
            "CC BY 4.0", "Photographer",
        ))

    def test_expanded_fallback_aliases_cover_previous_catalogue_gaps(self):
        expected = {
            "human blood cells microscopy": (
                "human blood film light microscopy",
                "human peripheral blood cells microscope",
                "blood smear stained erythrocytes leukocytes",
            ),
            "human blood smear microscope red white blood cells": (
                "human blood film stained microscope",
                "human peripheral blood smear microscopy",
                "blood smear erythrocytes leukocytes stained",
            ),
            "human epithelial tissue histology microscope": (
                "human skin epidermis histology micrograph",
                "human intestinal mucosa histology microscope",
                "human tracheal epithelium histology",
            ),
            "human muscle tissue histology microscopy": (
                "human skeletal muscle histology micrograph",
                "human cardiac muscle histology microscopy",
                "skeletal muscle cross section histology microscope",
            ),
            "mitosis onion root tip microscope micrograph": (
                "onion root tip cells mitosis stained microscope",
                "Allium root tip mitotic figures light microscopy",
            ),
            "leaf mesophyll chloroplast microscope": (
                "leaf cross section palisade spongy mesophyll microscope",
                "chloroplasts in leaf cells light microscopy",
            ),
        }
        for query, aliases in expected.items():
            with self.subTest(query=query):
                for alias in aliases:
                    self.assertIn(alias, FALLBACK_QUERIES[query])

    def test_human_neuron_search_rejects_explicit_non_human_specimens(self):
        self.assertEqual(
            candidate_rejection_reason(
                "human neuron histology microscopy micrograph",
                "Cerebellar cortex of cat, H&E, x100",
                "Purkinje neurons in cat cerebellum",
                "CC BY 4.0", "Photographer"
            ),
            "non_human_specimen",
        )

    def test_human_blood_smear_rejects_unicellular_eukaryote_micrographs(self):
        self.assertEqual(
            candidate_rejection_reason(
                "human blood smear microscope red white blood cells",
                "The Microscopic Diversity of Unicellular Eukaryotes",
                "Blood film preparation of unicellular eukaryotes",
                "CC BY 4.0", "Photographer"
            ),
            "blood_smear_subject_mismatch",
        )
        self.assertIsNone(candidate_rejection_reason(
            "human blood smear microscope red white blood cells",
            "Human blood smear with erythrocytes and leukocytes",
            "Blood film under light microscopy",
            "CC BY 4.0", "Photographer"
        ))

    def test_missing_neuron_and_human_organ_topics_have_specific_aliases(self):
        expected_aliases = {
            "human neuron histology microscopy micrograph": (
                "multipolar neuron histology microscope",
                "motor neuron histology micrograph",
                "cerebellum Purkinje neuron histology",
            ),
            "human blood smear microscope red white blood cells": (
                "human peripheral blood smear Wright Giemsa micrograph",
                "peripheral blood film erythrocytes leukocytes microscopy",
                "stained blood smear red cells white cells microscope",
                "human peripheral blood film stained microscope",
                "normal peripheral blood smear erythrocytes leukocytes",
                "Wright Giemsa peripheral blood smear human",
                "blood smear hematology peripheral blood cells microscope",
            ),
            "human heart anatomy specimen": (
                "human heart dissection photograph anatomy lab",
                "human heart anatomical teaching specimen",
                "human heart cross section anatomical model",
                "human cardiac anatomy physical model photograph",
                "human heart museum anatomical specimen",
            ),
            "human brain spinal cord anatomy specimen": (
                "human central nervous system anatomical specimen",
                "human brain and spinal cord dissection",
                "human brain spinal cord teaching model photograph",
            ),
            "leaf stomata light microscope": (
                "stomatal apparatus epidermal peel light microscopy",
                "stomata epidermal peel microscope image",
                "leaf epidermis guard cells stomata light micrograph",
            ),
            "leaf mesophyll chloroplast microscope": (
                "palisade parenchyma chloroplasts light microscopy",
                "spongy mesophyll chloroplast microscope micrograph",
            ),
            "mitosis onion root tip microscope micrograph": (
                "Allium cepa root meristem mitotic stages microscopy",
                "onion root meristem cells mitotic division micrograph",
                "root tip squash preparation mitosis light microscope",
            ),
            "human epithelial tissue histology microscope": (
                "human stratified squamous epithelium histology micrograph",
                "human simple columnar epithelium histology microscope",
                "human epidermis histology stained microscope slide",
            ),
            "human neuron histology microscopy micrograph": (
                "human motor neuron histology micrograph",
                "human cerebral cortex pyramidal neurons histology",
                "human cerebellum Purkinje cells histology",
            ),
            "lung alveoli histology microscopy": (
                "human lung alveolar septa H&E histology",
                "pulmonary alveoli histological section microscope",
            ),
            "human lungs respiratory system anatomy specimen": (
                "human lung dissection anatomical specimen",
                "human lung anatomy teaching model photograph",
                "human lung cross section teaching model photograph",
                "human respiratory system torso anatomy model",
                "human lung anatomical specimen dissection",
            ),
            "human digestive system anatomy specimen": (
                "human digestive tract anatomical dissection",
                "human digestive organs teaching model photograph",
                "human gastrointestinal tract anatomy specimen",
                "human digestive organs dissection anatomy",
                "human torso digestive organs anatomical model",
            ),
            "human kidneys urinary system anatomy specimen": (
                "human kidney dissection anatomical specimen",
                "human renal system teaching model photograph",
                "human kidney anatomy specimen photograph",
                "human kidney cross section teaching model",
                "human urinary system anatomy model photograph",
                "human kidney anatomical teaching specimen",
                "human renal anatomy museum specimen",
                "human kidney cross section anatomical photograph",
                "human urinary tract anatomy teaching model",
            ),
        }
        for query, aliases in expected_aliases.items():
            with self.subTest(query=query):
                self.assertTrue(set(aliases).issubset(FALLBACK_QUERIES[query]))


    def test_every_builder_topic_has_fallback_search_terms(self):
        import ast
        builder = ast.parse((ROOT / "_tools" / "build_science_media.py").read_text(encoding="utf-8"))
        queries_node = next(node.value for node in builder.body
                            if isinstance(node, ast.Assign)
                            and any(isinstance(target, ast.Name) and target.id == "QUERIES"
                                    for target in node.targets))
        builder_queries = ast.literal_eval(queries_node)
        self.assertEqual(set(builder_queries), set(FALLBACK_QUERIES),
                         "every catalogue topic must have explicit fallback terms and no stale registry entries")
        self.assertTrue(all(FALLBACK_QUERIES[query] for query in builder_queries))

    def test_fallback_query_registry_has_no_duplicate_keys(self):
        import ast
        source = (ROOT / "_tools" / "science_media_search.py").read_text(encoding="utf-8")
        module = ast.parse(source)
        registry = next(node.value for node in module.body
                        if isinstance(node, ast.Assign)
                        and any(isinstance(target, ast.Name) and target.id == "FALLBACK_QUERIES"
                                for target in node.targets))
        keys = [ast.literal_eval(key) for key in registry.keys]
        self.assertEqual(len(keys), len(set(keys)), "duplicate dict keys silently discard fallback aliases")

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
            # A non-empty non-image response keeps this test focused on alias
            # ordering/deduplication rather than the separate empty-page retry.
            return {"query": {"search": results.get(query, [
                {"title": "File:ignored-reference-document.pdf"}
            ])}}

        items, ranks = collect_search_items(
            "human blood smear microscope red white blood cells", fake_api
        )
        titles = [item["title"] for item in items]
        self.assertEqual(calls, [
            "human blood smear microscope red white blood cells",
            *FALLBACK_QUERIES["human blood smear microscope red white blood cells"],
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



    def test_search_skips_documents_and_media_without_consuming_candidate_budget(self):
        calls = []

        def fake_api(params):
            query = params["srsearch"]
            calls.append(query)
            if query == "human blood cells microscopy":
                results = [
                    {"title": f"File:document-{index}.pdf"} for index in range(18)
                ] + [
                    {"title": f"File:primary-{index}.jpg"} for index in range(20)
                ]
            elif query == "blood cells microscope photograph":
                results = [
                    {"title": f"File:audio-{index}.ogg"} for index in range(4)
                ] + [
                    {"title": f"File:fallback-{index}.jpg"} for index in range(20)
                ]
            else:
                results = [
                    {"title": f"File:other-audio-{index}.ogg"} for index in range(2)
                ] + [
                    {"title": f"File:second-fallback-{index}.jpg"} for index in range(20)
                ]
            return {"query": {"search": results}}

        items, ranks = collect_search_items(
            "human blood cells microscopy", fake_api, max_results=10
        )
        titles = [item["title"] for item in items]
        self.assertEqual(len(items), 10)
        self.assertEqual(titles[:5], [
            f"File:primary-{index}.jpg" for index in range(5)
        ])
        self.assertEqual(len(set(titles)), 10)
        self.assertTrue(all(title.endswith(".jpg") for title in titles))
        self.assertEqual(len(ranks), 10)
        self.assertEqual(calls, [
            "human blood cells microscopy",
            *FALLBACK_QUERIES["human blood cells microscopy"][:5],
        ])

    def test_empty_commons_search_page_is_retried_before_fallback(self):
        calls = []
        delays = []
        responses = [
            {"query": {"search": []}},
            {"query": {"search": [{"title": "File:Recovered blood smear.jpg"}]}},
        ]

        def fake_api(params):
            calls.append(params["srsearch"])
            return responses.pop(0)

        import science_media_search
        original_sleep = science_media_search.time.sleep
        science_media_search.time.sleep = delays.append
        try:
            # One recovered candidate is enough to verify the retry path;
            # a larger budget would correctly continue through fallback aliases.
            items, ranks = collect_search_items(
                "human blood cells microscopy", fake_api, max_results=1
            )
        finally:
            science_media_search.time.sleep = original_sleep

        self.assertEqual(calls, [
            "human blood cells microscopy",
            "human blood cells microscopy",
        ])
        self.assertEqual(delays, [0.5])
        self.assertEqual([item["title"] for item in items], [
            "File:Recovered blood smear.jpg"
        ])
        self.assertEqual(ranks["File:Recovered blood smear.jpg"], 0)

    def test_empty_commons_search_page_uses_all_backoff_retries(self):
        calls = []
        delays = []
        responses = [
            {"query": {"search": []}},
            {"query": {"search": []}},
            {"query": {"search": []}},
            {"query": {"search": [{"title": "File:Recovered after backoff.jpg"}]}},
        ]

        def fake_api(params):
            calls.append(params["srsearch"])
            return responses.pop(0)

        import science_media_search
        original_sleep = science_media_search.time.sleep
        science_media_search.time.sleep = delays.append
        try:
            items, ranks = collect_search_items(
                "human blood cells microscopy", fake_api, max_results=1
            )
        finally:
            science_media_search.time.sleep = original_sleep

        self.assertEqual(calls, [
            "human blood cells microscopy",
            "human blood cells microscopy",
            "human blood cells microscopy",
            "human blood cells microscopy",
        ])
        self.assertEqual(delays, [0.5, 1.5, 3.0])
        self.assertEqual([item["title"] for item in items], [
            "File:Recovered after backoff.jpg"
        ])
        self.assertEqual(ranks["File:Recovered after backoff.jpg"], 0)

    def test_alias_search_reserves_half_the_budget_for_specific_fallbacks(self):
        calls = []

        def fake_api(params):
            query = params["srsearch"]
            calls.append(query)
            aliases = FALLBACK_QUERIES["human blood cells microscopy"]
            prefix = "primary" if query == "human blood cells microscopy" else f"fallback-{aliases.index(query)}"
            return {"query": {"search": [
                {"title": f"File:{prefix}-{index}.jpg"} for index in range(50)
            ]}}

        items, ranks = collect_search_items(
            "human blood cells microscopy", fake_api, max_results=50
        )
        titles = [item["title"] for item in items]
        self.assertEqual(len(items), 50)
        self.assertEqual(len(ranks), 50)
        self.assertEqual(calls, [
            "human blood cells microscopy",
            *FALLBACK_QUERIES["human blood cells microscopy"],
        ])
        self.assertEqual(titles[:25], [f"File:primary-{index}.jpg" for index in range(25)])
        fallback_titles = titles[25:]
        fallback_counts = [
            sum(title.startswith(f"File:fallback-{index}-") for title in fallback_titles)
            for index in range(len(FALLBACK_QUERIES["human blood cells microscopy"]))
        ]
        self.assertEqual(sum(fallback_counts), 25)
        self.assertTrue(all(count > 0 for count in fallback_counts))
        self.assertLess(max(fallback_counts) - min(fallback_counts), 2)
        self.assertLess(ranks["File:primary-24.jpg"], ranks["File:fallback-0-0.jpg"])

    def test_default_search_budget_is_thirty_candidates(self):
        calls = []

        def fake_api(params):
            query = params["srsearch"]
            calls.append(query)
            aliases = FALLBACK_QUERIES["human blood cells microscopy"]
            prefix = "primary" if query == "human blood cells microscopy" else f"fallback-{aliases.index(query)}"
            return {"query": {"search": [
                {"title": f"File:{prefix}-{index}.jpg"} for index in range(50)
            ]}}

        items, ranks = collect_search_items("human blood cells microscopy", fake_api)
        titles = [item["title"] for item in items]
        self.assertEqual(len(items), 30)
        self.assertEqual(len(ranks), 30)
        self.assertEqual(calls, [
            "human blood cells microscopy",
            *FALLBACK_QUERIES["human blood cells microscopy"],
        ])
        self.assertEqual(titles[:15], [f"File:primary-{index}.jpg" for index in range(15)])
        fallback_titles = titles[15:]
        fallback_counts = [
            sum(title.startswith(f"File:fallback-{index}-") for title in fallback_titles)
            for index in range(len(FALLBACK_QUERIES["human blood cells microscopy"]))
        ]
        self.assertEqual(sum(fallback_counts), 15)
        self.assertTrue(all(count > 0 for count in fallback_counts))
        self.assertLess(max(fallback_counts) - min(fallback_counts), 2)

    def test_alias_search_rejects_non_positive_result_limit(self):
        with self.assertRaises(ValueError):
            collect_search_items("human blood cells microscopy", lambda _: {}, max_results=0)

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


    def test_imageinfo_non_414_errors_are_not_retried_or_hidden(self):
        calls = []

        class ServerError(Exception):
            code = 503

        def failing_api(params):
            calls.append(params["titles"])
            raise ServerError("Service unavailable")

        with self.assertRaises(ServerError):
            fetch_imageinfo_pages(["File:a.jpg", "File:b.jpg"], failing_api)
        self.assertEqual(len(calls), 1)

    def test_single_title_414_is_propagated_without_infinite_retry(self):
        calls = []

        class UriTooLong(Exception):
            code = 414

        def failing_api(params):
            calls.append(params["titles"])
            raise UriTooLong("URI Too Long")

        with self.assertRaises(UriTooLong):
            fetch_imageinfo_pages(["File:an-unusually-long-title.jpg"], failing_api)
        self.assertEqual(calls, ["File:an-unusually-long-title.jpg"])


    def test_imageinfo_batch_size_must_be_positive(self):
        with self.assertRaises(ValueError):
            fetch_imageinfo_pages(["File:test.jpg"], lambda _: {}, batch_size=0)

    def test_search_aliases_do_not_remove_builder_scientific_screening(self):
        builder = (ROOT / "_tools" / "build_science_media.py").read_text(encoding="utf-8")
        screening = (ROOT / "_tools" / "science_media_search.py").read_text(encoding="utf-8")

        # The builder must invoke the shared strict screen for every candidate;
        # the detailed rules intentionally live in the helper, not duplicated here.
        self.assertIn("candidate_rejection_reason", builder)
        self.assertIn("rejection_reason = candidate_rejection_reason(", builder)
        self.assertIn("if rejection_reason:", builder)
        self.assertIn("not str(license_name or \"\").strip()", screening)
        self.assertIn("not str(author_name or \"\").strip()", screening)
        self.assertIn('return "missing_license_or_author"', screening)
        self.assertIn('"microscopy_method_missing"', screening)
        self.assertIn('"microscopy_subject_mismatch"', screening)
        self.assertIn('"search_rank", 999', builder)


if __name__ == "__main__":
    unittest.main()
