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
}


def collect_search_items(query, api):
    """Return unique Commons search results, keeping original-query relevance first."""
    search_queries = [query, *FALLBACK_QUERIES.get(query, [])]
    search_items = []
    search_rank = {}
    seen_titles = set()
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
