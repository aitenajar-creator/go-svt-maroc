"""Deterministic Wikimedia Commons search expansion for science media."""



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
    ],
    "plant cell light microscopy real micrograph": [
        "plant cells light microscope micrograph",
        "Elodea plant cell light microscopy",
    ],
    "leaf stomata light microscope": [
        "stomata light microscopy micrograph",
        "leaf stomata microscope photograph",
    ],
    "human blood smear microscope red white blood cells": [
        "blood smear light microscopy micrograph",
        "erythrocytes leukocytes blood film microscope",
    ],
    "leaf mesophyll chloroplast microscope": [
        "leaf mesophyll cells chloroplast light micrograph",
        "palisade mesophyll microscopy",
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
    ],
    "human epithelial tissue histology microscope": [
        "epithelial tissue histology micrograph",
        "human epithelium light microscopy",
    ],
    "human muscle tissue histology microscopy": [
        "skeletal muscle tissue histology micrograph",
        "muscle fibers light microscope histology",
    ],
    "human neuron histology microscopy micrograph": [
        "neuron histology micrograph",
        "nervous tissue neurons light microscopy",
    ],
    "human blood cells microscopy": [
        "blood cells microscope photograph",
        "human blood smear microscopy",
        "erythrocytes leukocytes micrograph",
    ],
    "human heart anatomy specimen": [
        "human heart anatomical specimen photograph",
        "dissected human heart anatomy",
        "heart anatomy museum specimen",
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
        "lung anatomy museum specimen",
        "respiratory system anatomical model photograph",
    ],
    "human heart cardiovascular anatomy specimen": [
        "human heart anatomical model photograph",
        "heart dissection specimen",
        "cardiovascular anatomy specimen",
    ],
    "human brain spinal cord anatomy specimen": [
        "human brain anatomical specimen photograph",
        "brain spinal cord anatomy model",
        "brain dissection specimen",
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
        "digestive tract anatomy museum specimen",
        "human digestive organs anatomy model photograph",
    ],
    "human kidneys urinary system anatomy specimen": [
        "human kidney anatomical specimen photograph",
        "kidney anatomy museum specimen",
        "urinary system anatomical model photograph",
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


def collect_search_items(query, api, max_results=30):
    """Return bounded unique Commons results, keeping original-query relevance first."""
    if max_results < 1:
        raise ValueError("max_results must be positive")
    search_queries = [query, *FALLBACK_QUERIES.get(query, [])]
    search_items = []
    search_rank = {}
    seen_titles = set()
    # Reserve half the bounded metadata budget for aliases so broad primary
    # searches cannot crowd out more specific microscopy/anatomy terms.
    primary_limit = max(1, max_results // 2)
    for query_index, search_query in enumerate(search_queries):
        search = api({
            "action": "query", "format": "json", "list": "search",
            "srnamespace": 6, "srsearch": search_query, "srlimit": 50,
        })
        for index, item in enumerate(search.get("query", {}).get("search", [])):
            title = item.get("title")
            if not title or title in seen_titles:
                continue
            seen_titles.add(title)
            search_items.append(item)
            # All primary-query hits rank ahead of aliases; aliases only widen discovery.
            search_rank[title] = query_index * 1000 + index
            if len(search_items) >= (primary_limit if query_index == 0 else max_results):
                break
        # The primary query has a reserved share; aliases fill the remaining budget.
        if len(search_items) >= max_results:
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
