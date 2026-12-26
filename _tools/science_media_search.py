"""Deterministic Wikimedia Commons search expansion for science media."""

import time



FALLBACK_QUERIES = {
    "plant cell microscopy chloroplast": [
        "Elodea leaf cells chloroplast light microscope micrograph",
        "plant cells chloroplast light microscopy",
    ],
    "leaf stomata scanning electron microscopy": [
        "stomata scanning electron micrograph",
        "leaf stomata SEM microscopy",
    ],
    "lung alveoli histology microscopy": [
        "lung alveolar tissue histology micrograph",
        "alveoli histology light microscopy",
        "human lung alveolar septa H&E histology",
        "pulmonary alveoli histological section microscope",
        "alveolar sacs lung tissue histopathology microscopy",
    ],
    "plant cell light microscopy real micrograph": [
        "plant cells light microscope micrograph",
        "Elodea plant cell light microscopy",
    ],
    "leaf stomata light microscope": [
        "stomata light microscopy micrograph",
        "leaf stomata microscope photograph",
        "stomatal apparatus epidermal peel light microscopy",
        "stomata epidermal peel microscope image",
        "leaf epidermis guard cells stomata light micrograph",
    ],
    "human blood smear microscope red white blood cells": [
        "blood smear light microscopy micrograph",
        "erythrocytes leukocytes blood film microscope",
        "human peripheral blood smear Wright Giemsa micrograph",
        "peripheral blood film erythrocytes leukocytes microscopy",
        "stained blood smear red cells white cells microscope",
        "human peripheral blood film stained microscope",
        "normal peripheral blood smear erythrocytes leukocytes",
        "Wright Giemsa peripheral blood smear human",
        "blood smear hematology peripheral blood cells microscope",
        "human blood film stained microscope",
        "human peripheral blood smear microscopy",
        "blood smear erythrocytes leukocytes stained",
        "peripheral blood smear human light microscopy",
        "red blood cells white blood cells blood film",
        "human blood cells stained blood smear",
    ],
    "leaf mesophyll chloroplast microscope": [
        "leaf mesophyll cells chloroplast light micrograph",
        "palisade mesophyll microscopy",
        "palisade parenchyma chloroplasts light microscopy",
        "spongy mesophyll chloroplast microscope micrograph",
        "leaf transverse section mesophyll chloroplasts microscopy",
        "leaf cross section palisade spongy mesophyll microscope",
        "chloroplasts in leaf cells light microscopy",
        "palisade cells chloroplasts micrograph",
        "plant leaf mesophyll histology microscope",
    ],
    "human lung alveoli histology microscope micrograph": [
        "alveolar lung tissue histology microscope",
    ],
    "animal tissue histology light microscopy micrograph": [
        "animal tissue histology micrograph",
        "animal cells light microscope histology",
    ],
    "mitosis onion root tip microscope micrograph": [
        "onion root tip mitosis micrograph",
        "mitotic cells root tip light microscopy",
        "Allium cepa root meristem mitotic stages microscopy",
        "onion root meristem cells mitotic division micrograph",
        "root tip squash preparation mitosis light microscope",
        "onion root tip prophase metaphase anaphase telophase micrograph",
        "onion root tip cells mitosis stained microscope",
        "Allium root tip mitotic figures light microscopy",
        "onion root meristem mitosis micrograph",
        "mitotic stages onion root cells microscope",
    ],
    "human epithelial tissue histology microscope": [
        "epithelial tissue histology micrograph",
        "human epithelium light microscopy",
        "human stratified squamous epithelium histology micrograph",
        "human simple columnar epithelium histology microscope",
        "human epithelial lining histological section light microscopy",
        "human epidermis histology stained microscope slide",
        "human skin epidermis histology micrograph",
        "human intestinal mucosa histology microscope",
        "human tracheal epithelium histology",
        "human oral epithelium histology micrograph",
        "human simple epithelium microscope slide",
        "human epithelial tissue stained histology",
    ],
    "human muscle tissue histology microscopy": [
        "skeletal muscle tissue histology micrograph",
        "muscle fibers light microscope histology",
        "human skeletal muscle histology micrograph",
        "human cardiac muscle histology microscopy",
        "human smooth muscle histology micrograph",
        "skeletal muscle cross section histology microscope",
        "skeletal muscle longitudinal section histology",
        "human muscle fibers light microscope",
        "human striated muscle tissue histology",
    ],
    "human neuron histology microscopy micrograph": [
        "neuron histology micrograph",
        "nervous tissue neurons light microscopy",
        "multipolar neuron histology microscope",
        "motor neuron histology micrograph",
        "cerebellum Purkinje neuron histology",
        "human motor neuron histology micrograph",
        "human cerebral cortex pyramidal neurons histology",
        "human cerebellum Purkinje cells histology",
        "human spinal cord anterior horn motor neurons histology",
        "Nissl stained human brain neurons microscopy",
    ],
    "human blood cells microscopy": [
        "blood cells microscope photograph",
        "human blood smear microscopy",
        "erythrocytes leukocytes micrograph",
        "human blood film light microscopy",
        "human peripheral blood cells microscope",
        "red blood cells and white blood cells smear",
        "blood smear stained erythrocytes leukocytes",
        "human blood cells stained micrograph",
    ],
    "human heart anatomy specimen": [
        "human heart anatomical specimen photograph",
        "dissected human heart anatomy",
        "heart anatomy museum specimen",
        "human heart dissection photograph anatomy lab",
        "human heart anatomical teaching specimen",
        "human heart cross section anatomical model",
        "human cardiac anatomy physical model photograph",
        "human heart museum anatomical specimen",
    ],
    "fossils biodiversity paleontology": [
        "fossil specimen natural history museum",
        "paleontology fossil photograph",
        "fossilized organism specimen",
    ],
    "green leaf macro photography leaf veins": [
        "leaf venation macro photograph",
        "green leaf close up veins photography",
        "leaf surface macro photography",
    ],
    "human lungs respiratory system anatomy specimen": [
        "human lungs anatomical specimen photograph",
        "human respiratory system anatomical model photograph",
        "human lungs medical teaching model photograph",
        "human thoracic organs anatomy model",
        "human lung dissection anatomical specimen",
        "human lung anatomy teaching model photograph",
        "human lung cross section teaching model photograph",
        "human respiratory system torso anatomy model",
        "human lung anatomical specimen dissection",
    ],
    "human heart cardiovascular anatomy specimen": [
        "human heart anatomical model photograph",
        "heart dissection specimen",
        "cardiovascular anatomy specimen",
        "human cardiovascular system anatomical model photograph",
        "human heart anatomy museum specimen photograph",
        "human heart dissection educational specimen",
        "human cardiac anatomy teaching model",
    ],
    "human brain spinal cord anatomy specimen": [
        "human brain anatomical specimen photograph",
        "brain spinal cord anatomy model",
        "brain dissection specimen",
        "human central nervous system anatomical specimen",
        "human brain and spinal cord dissection",
        "human brain spinal cord teaching model photograph",
    ],
    "DNA molecule model scientific photography": [
        "DNA double helix physical model photograph",
        "DNA molecular model museum photograph",
        "Watson Crick DNA model",
    ],
    "forest ecosystem biodiversity field photography": [
        "temperate forest ecosystem field photograph",
        "forest biodiversity nature photography",
        "woodland ecosystem habitat photograph",
    ],

    "onion epidermis cells light microscopy": [
        "onion epidermal cells light microscope micrograph",
        "Allium cepa epidermis microscopy",
        "onion skin cells microscope photograph",
    ],
    "human digestive system anatomy specimen": [
        "human digestive system anatomical specimen photograph",
        "human digestive system torso anatomical model",
        "human gastrointestinal tract teaching model photograph",
        "human digestive organs anatomy model photograph",
        "human digestive tract anatomical dissection",
        "human digestive organs teaching model photograph",
        "human gastrointestinal tract anatomy specimen",
        "human digestive organs dissection anatomy",
        "human torso digestive organs anatomical model",
    ],
    "human kidneys urinary system anatomy specimen": [
        "human kidney anatomical specimen photograph",
        "human kidney anatomy medical teaching model",
        "human urinary system anatomical model photograph",
        "human renal anatomy specimen photograph",
        "human kidney dissection anatomical specimen",
        "human renal system teaching model photograph",
        "human kidney anatomy specimen photograph",
        "human kidney cross section teaching model",
        "human urinary system anatomy model photograph",
        "human kidney anatomical teaching specimen",
        "human renal anatomy museum specimen",
        "human kidney cross section anatomical photograph",
        "human urinary tract anatomy teaching model",
    ],
    "human skeleton bones anatomy specimen": [
        "human skeleton anatomical specimen photograph",
        "human bone anatomy museum specimen",
        "human skeletal system anatomical model photograph",
    ],
    "DNA double helix molecular model photograph": [
        "DNA double helix physical molecular model photograph",
        "DNA helix molecular model museum",
        "DNA molecule educational model photograph",
    ],
    "DNA molecular structure physical model": [
        "DNA molecular structure physical model photograph",
        "DNA double helix model close up",
        "DNA molecule physical model",
    ],
    "geological rock outcrop field photograph": [
        "geological outcrop field photograph",
        "rock strata field geology photograph",
        "geological formation exposed rock outcrop",
    ],
}


NON_IMAGE_EXTENSIONS = {
    "pdf", "djvu", "ogg", "ogv", "mp3", "wav", "flac", "mid", "midi",
    "mp4", "m4v", "mov", "avi", "webm", "mpeg", "mpg",
}


def _is_obvious_non_image_file(title):
    """Skip known document/audio/video files before spending imageinfo budget."""
    suffix = str(title or "").rsplit(".", 1)[-1].lower() if "." in str(title or "") else ""
    return suffix in NON_IMAGE_EXTENSIONS


def collect_search_items(query, api, max_results=30):
    """Return bounded unique Commons results, keeping original-query relevance first."""
    if max_results < 1:
        raise ValueError("max_results must be positive")
    search_queries = [query, *FALLBACK_QUERIES.get(query, [])]
    search_items = []
    search_rank = {}
    seen_titles = set()
    # Keep the primary query prominent, then distribute the remaining budget
    # across every fallback alias. A single broad alias must not crowd out
    # other independent formulations of the same scientific topic.
    primary_limit = max(1, max_results // 2)
    for query_index, search_query in enumerate(search_queries):
        remaining_budget = max_results - len(search_items)
        if remaining_budget <= 0:
            break
        if query_index == 0:
            query_limit = primary_limit
        else:
            aliases_left = len(search_queries) - query_index
            query_limit = max(1, (remaining_budget + aliases_left - 1) // aliases_left)
        params = {
            "action": "query", "format": "json", "list": "search",
            "srnamespace": 6, "srsearch": search_query, "srlimit": 50,
        }
        # Commons occasionally returns an empty search page during transient
        # throttling or backend instability. Retry empty pages before treating
        # them as genuine zero-result queries; never relax candidate screening.
        search = api(params)
        for retry_index, delay in enumerate((0.5, 1.5, 3.0), start=1):
            results = search.get("query", {}).get("search", [])
            if results:
                break
            time.sleep(delay)
            search = api(params)
        accepted_for_query = 0
        for index, item in enumerate(search.get("query", {}).get("search", [])):
            title = item.get("title")
            if not title or title in seen_titles or _is_obvious_non_image_file(title):
                continue
            seen_titles.add(title)
            search_items.append(item)
            accepted_for_query += 1
            # Primary-query hits rank ahead of aliases; alias order breaks later ties.
            search_rank[title] = query_index * 1000 + index
            if accepted_for_query >= query_limit or len(search_items) >= max_results:
                break
    return search_items, search_rank


def fetch_imageinfo_pages(titles, api, batch_size=10):
    """Fetch image metadata in bounded batches, splitting again on HTTP 414."""
    if batch_size < 1:
        raise ValueError("batch_size must be positive")
    pages = []

    def fetch_batch(batch):
        if not batch:
            return
        response = None
        try:
            response = api({
                "action": "query", "format": "json", "prop": "imageinfo",
                "titles": "|".join(batch),
                "iiprop": "url|extmetadata|size|mime",
                "iiurlwidth": 900,
            })
        except Exception as error:
            # Commons may reject even a nominally small batch when titles are
            # unusually long. Split only URL-too-long errors; surface others.
            status = getattr(error, "code", None) or getattr(error, "status", None)
            if status != 414 or len(batch) == 1:
                raise
            midpoint = len(batch) // 2
            fetch_batch(batch[:midpoint])
            fetch_batch(batch[midpoint:])
            return
        pages.extend(response.get("query", {}).get("pages", {}).values())

    for start in range(0, len(titles), batch_size):
        fetch_batch(titles[start:start + batch_size])
    return pages

def candidate_rejection_reason(query, title, description, license_name, author_name):
    """Require a topic match and usable attribution/licensing before cataloguing."""
    import re

    if not str(license_name or "").strip() or not str(author_name or "").strip():
        return "missing_license_or_author"

    searchable = f"{title or ''} {description or ''}".lower()
    normalized_query = query.lower()

    # Reject explicitly non-human specimens in queries that request human anatomy.
    if any(key in normalized_query for key in ("human heart", "human lungs", "human digestive",
                                                "human brain", "human kidneys", "human skeleton",
                                                "human neuron", "human blood", "human epithelial", "human muscle")):
        # Commons search often returns comparative anatomy and veterinary
        # specimens. Exclude explicit non-human taxa while allowing generic
        # anatomy photographs whose metadata does not identify a species.
        non_human = (
            r"\b(dog|canine|cat|feline|horse|equine|cow|bovine|sheep|ovine|"
            r"goat|caprine|deer|cervid|elk|moose|pig|porcine|boar|swine|"
            r"rat|mouse|mice|rabbit|hare|guinea pig|hamster|squirrel|"
            r"crane|bird|avian|chicken|hen|rooster|turkey|duck|goose|"
            r"fish|shark|salmon|trout|frog|toad|amphibian|reptile|"
            r"snake|lizard|turtle|tortoise|crocodile|alligator|"
            r"monkey|primate|chimpanzee|gorilla|orangutan|elephant|"
            r"dolphin|whale|seal|sea lion|bat|fox|wolf|bear|lion|tiger|impala|"
            r"mammal|comparative anatomy|veterinary|ruminant|ungulate|marsupial|rodent|"
            r"cetacean|canid|felid|mustelid|lagomorph|sea urchin|echinoderm|urchin|"
            r"starfish|sea star|octopus|squid|mollusk|mollusc|crustacean|invertebrate|"
            r"arthropod|insect|jellyfish|cnidarian|sponge|coral|annelid)\b"
        )
        if re.search(non_human, searchable):
            return "non_human_specimen"


    # Generic teaching slides should not silently select disease-specific specimens.
    # Such images can be useful in pathology lessons, but they misrepresent a normal
    # blood-cell or epithelial-tissue reference image when the query is generic.
    generic_blood_cells = normalized_query in {
        "human blood cells microscopy",
        "human blood smear microscope red white blood cells",
    }
    generic_epithelium = normalized_query == "human epithelial tissue histology microscope"
    disease_specific = (
        r"\b(malaria|plasmodium|infected|cancer|carcinoma|tumou?r|neoplasm|"
        r"metastatic|metastasis|anisocytosis|poikilocytosis|sickle[\s-]?cell|"
        r"leukemia|leukaemia|thalassemia|anaemia|anemia)\b"
    )
    if (generic_blood_cells or generic_epithelium) and re.search(disease_specific, searchable):
        return "disease_specific_specimen"

    # A scanned book/catalogue page is not a specimen photograph. Commons
    # search frequently ranks digitized archive pages for fossils and skeletons.
    if any(key in normalized_query for key in ("fossils", "human skeleton")) and re.search(
        r"\b(page|plate|bulletin|report|journal|volume|book|catalogue|catalog)\b",
        (title or "").lower(),
    ):
        return "documentary_scan_not_specimen"

    topic_rules = {
        "human heart": r"heart|cardiac|cardiovascular",
        "human lungs": r"lung|pulmonary|respiratory",
        "human digestive system": r"digestive|gastrointestinal|stomach|intestin|duoden",
        "human brain spinal cord": r"brain|cerebr|encephal|spinal cord|medulla",
        "human kidneys": r"kidney|renal|urinary",
        "human skeleton": r"skeleton|skeletal|bone",
        "dna": r"\bdna\b|deoxyribonucleic|double helix",
        "fossils": r"fossil|paleontolog",
        "forest ecosystem": r"forest|woodland|ecosystem",
        "geological rock outcrop": r"rock|geolog|outcrop|strat",
        "green leaf": r"leaf|leaves|foliage|venation",
    }
    rule = next((pattern for key, pattern in topic_rules.items() if key in normalized_query), None)
    if rule and not re.search(rule, searchable):
        return "topic_mismatch"

    # Reject body-fluid preparations before the generic microscopy gate so
    # they receive the blood-smear-specific diagnostic reason.
    if "blood smear" in normalized_query and re.search(
        r"ascitic fluid|pleural fluid|peritoneal fluid|cerebrospinal fluid|"
        r"synovial fluid|body fluid|effusion",
        searchable,
    ):
        return "blood_smear_subject_mismatch"

    microscopy_query = any(token in normalized_query for token in
                           ("microscopy", "microscope", "micrograph", "histology"))
    if microscopy_query:
        microscopy_pattern = r"microscop|micrograph|histolog|electron microscope|light microscope"
        if not re.search(microscopy_pattern, searchable):
            return "microscopy_method_missing"
        microscopy_subject_rules = {
            # A generic occurrence of "cell" is not enough: it can match
            # animal or human micrographs returned for a plant-cell query.
            "plant cell": r"plant|chloroplast|elodea|leaf",
            "stomata": r"stoma|stomata",
            # Blood-smear searches must resolve to blood cells or a blood film,
            # not merely an unrelated title whose description mentions blood.
            "blood smear": r"blood smear|blood film|erythrocyte|erythrocytes|leukocyte|leukocytes|red blood cell|white blood cell|hematology|haematology",
            "blood": r"blood|erythrocyte|leukocyte|hemoglobin|haemoglobin|hematology|haematology|hematocyte|haematocyte",
            "alveoli": r"alveol|alveolus|lung",
            "onion epidermis": r"onion|allium|epiderm",
            "mesophyll": r"mesophyll|leaf|chloroplast",
            "animal tissue": r"animal|tissue|histolog|cell",
            "epithelial": r"epithel|epiderm|mucosa",
            "muscle tissue": r"muscle|myocyte|tissue",
            "neuron": r"neuron|neuronal|nerve|nervous",
            "mitosis": r"mitos|divis|chromosom|root tip",
        }
        subject = next((pattern for key, pattern in microscopy_subject_rules.items()
                        if key in normalized_query), None)
        if subject and not re.search(subject, searchable):
            return "microscopy_subject_mismatch"

    # A blood film description mentioning unicellular eukaryotes is not
    # sufficient evidence of a human peripheral blood smear.
    if "blood smear" in normalized_query and re.search(
        r"unicellular eukaryot|protozoa|amoeba|paramecium|yeast|alga(?:e)?",
        searchable,
    ):
        return "blood_smear_subject_mismatch"

    return None


def is_candidate_relevant(query, title, description, license_name, author_name):
    """Boolean convenience wrapper around the diagnostic screening result."""
    return candidate_rejection_reason(query, title, description, license_name, author_name) is None

