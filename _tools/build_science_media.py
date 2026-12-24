#!/usr/bin/env python3
"""Build a local, attribution-preserving Wikimedia Commons image catalogue.

Images and metadata are resolved during GitHub Actions, not from each learner's
browser. This removes the browser-to-Commons API/CORS dependency.
"""
import json
import hashlib
import mimetypes
import time
import urllib.parse
import urllib.request
from pathlib import Path

API = "https://commons.wikimedia.org/w/api.php"
USER_AGENT = "GoSVTMaroc/1.0 (educational media catalogue; https://gosvtmaroc.com/)"
QUERIES = [
    "plant cell microscopy chloroplast",
    "leaf stomata scanning electron microscopy",
    "human blood cells microscopy",
    "human heart anatomy specimen",
    "lung alveoli histology microscopy",
    "fossils biodiversity paleontology",
    "plant cell light microscopy real micrograph",
    "green leaf macro photography leaf veins",
    "onion epidermis cells light microscopy",
    "leaf stomata light microscope",
    "human blood smear microscope red white blood cells",
    "leaf mesophyll chloroplast microscope",
    "human digestive system anatomy specimen",
    "human lungs respiratory system anatomy specimen",
    "human heart cardiovascular anatomy specimen",
    "human brain spinal cord anatomy specimen",
    "human kidneys urinary system anatomy specimen",
    "human skeleton bones anatomy specimen",
    "DNA molecule model scientific photography",
    "DNA double helix molecular model photograph",
    "DNA molecular structure physical model",
    "forest ecosystem biodiversity field photography",
    "geological rock outcrop field photograph",
    "human lung alveoli histology microscope micrograph",
    "animal tissue histology light microscopy micrograph",
    "mitosis onion root tip microscope micrograph",
    "human epithelial tissue histology microscope",
    "human muscle tissue histology microscopy",
    "human neuron histology microscopy micrograph",

]

# Search aliases broaden Commons discovery without relaxing the scientific checks.
# The original query remains the catalogue key and controls subject/method validation.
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

def api(params):
    url = API + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=35) as response:
        return json.loads(response.read().decode("utf-8"))

def plain(value):
    if isinstance(value, dict):
        value = value.get("value", "")
    import re, html
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]*>", " ", str(value or "")))).strip()

catalogue = {}
cache_dir = Path('science-media-cache')
cache_dir.mkdir(parents=True, exist_ok=True)
for query in QUERIES:
    try:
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
        titles = [item.get("title") for item in search_items]
        if not titles:
            catalogue[query] = {"error": "No matching files found on Wikimedia Commons"}
            print("NO RESULTS:", query)
            continue
        details = api({
            "action": "query", "format": "json", "prop": "imageinfo",
            "titles": "|".join(titles), "iiprop": "url|extmetadata|size|mime",
            "iiurlwidth": 900,
        })
        candidates = []
        for page in details.get("query", {}).get("pages", {}).values():
            info = (page.get("imageinfo") or [{}])[0]
            mime = info.get("mime", "")
            if not mime.startswith("image/") or mime in ("image/svg+xml", "image/vnd.djvu"):
                continue
            if not (info.get("thumburl") or info.get("url")):
                continue
            if int(info.get("width", 0)) < 240 or int(info.get("height", 0)) < 160:
                continue
            metadata = info.get("extmetadata") or {}
            description = plain(metadata.get("ImageDescription"))
            searchable = (page.get("title", "") + " " + description).lower()
            # Microscopy queries must pass both subject and method checks.
            # Otherwise search relevance can return unrelated photos or diagrams.
            if any(token in query.lower() for token in ("microscopy", "microscope", "micrograph", "histology")):
                subject_rules = {
                    "plant cell": ("plant|chloroplast|elodea|leaf|cell",),
                    "stomata": ("stoma|stomata",),
                    "blood": ("blood|erythrocyte|leukocyte|hemoglobin|haemat",),
                    "alveoli": ("alveol|alveolus|lung",),
                    "onion epidermis": ("onion|allium|epiderm",),
                    "mesophyll": ("mesophyll|leaf|chloroplast",),
                    "animal tissue": ("animal|tissue|histolog|cell",),
                    "epithelial": ("epithel|epiderm|tissue",),
                    "muscle tissue": ("muscle|myocyte|tissue",),
                    "neuron": ("neuron|neuronal|nerve|nervous",),
                    "mitosis": ("mitos|divis|chromosom|root tip",),
                }
                import re
                subject = next((pattern for key, (pattern,) in subject_rules.items() if key in query.lower()), None)
                microscopy_pattern = r"microscop|micrograph|histolog|electron microscope|light microscope"
                # Require method + biological subject + usable attribution/licensing metadata.
                license_name = plain(metadata.get("LicenseShortName"))
                author_name = plain(metadata.get("Artist")) or plain(metadata.get("Credit"))
                if (not re.search(microscopy_pattern, searchable) or
                    (subject and not re.search(subject, searchable)) or
                    not license_name or not author_name):
                    continue
            candidates.append({
                "search_rank": search_rank.get(page.get("title", ""), 999),
                "title": page.get("title", ""),
                "image_url": info.get("thumburl") or info.get("url"),
                "original_url": info.get("url") or info.get("thumburl"),
                "source_url": info.get("descriptionurl", ""),
                "author": plain(metadata.get("Artist")) or plain(metadata.get("Credit")) or "Auteur non indiqué",
                "license": plain(metadata.get("LicenseShortName")) or "Licence non indiquée",
                "description": description,
                "date_taken": plain(metadata.get("DateTimeOriginal")) or plain(metadata.get("DateTime")) or "",
                "credit": plain(metadata.get("Credit")) or plain(metadata.get("Attribution")) or "",
                "object_name": plain(metadata.get("ObjectName")) or "",
                "width": int(info.get("width", 0)),
                "height": int(info.get("height", 0)),
                "mime": mime,
                "is_micrograph": bool(any(token in query.lower() for token in ("microscopy", "microscope", "micrograph", "histology")) and license_name and author_name),
                "metadata_screened": bool(any(token in query.lower() for token in ("microscopy", "microscope", "micrograph", "histology")) and license_name and author_name),
            })
        # Keep Commons relevance first; use resolution only to break ties.
        candidates.sort(key=lambda item: (
            item.get("search_rank", 999),
            -(item["width"] * item["height"])
        ))
        if candidates:
            chosen = candidates[0]
            chosen.pop("search_rank", None)
            # Download thumbnail during CI for same-origin delivery.
            try:
                remote = chosen["image_url"]
                ext = mimetypes.guess_extension(chosen.get("mime", "")) or ".jpg"
                if ext in (".jpe", ".jpeg"): ext = ".jpg"
                filename = hashlib.sha256((query + remote).encode("utf-8")).hexdigest()[:18] + ext
                local_path = cache_dir / filename
                if not local_path.exists():
                    request = urllib.request.Request(remote, headers={"User-Agent": USER_AGENT})
                    with urllib.request.urlopen(request, timeout=40) as response:
                        image_bytes = response.read()
                    if len(image_bytes) < 5000:
                        raise ValueError("thumbnail download too small")
                    local_path.write_bytes(image_bytes)
                chosen["remote_image_url"] = remote
                chosen["image_url"] = "science-media-cache/" + filename
                chosen["image_cached_locally"] = True
                print("CACHED:", query, "=>", chosen["title"], filename)
            except Exception as download_error:
                print("CACHE FAILED:", query, str(download_error)[:200])
                chosen["image_cached_locally"] = False
            catalogue[query] = chosen
            print("OK:", query, "=>", chosen["title"])
        else:
            catalogue[query] = {"error": "No suitable raster image found"}
            print("NO SUITABLE IMAGE:", query)
    except Exception as exc:
        catalogue[query] = {"error": str(exc)[:240]}
        print("ERROR:", query, str(exc)[:240])
    time.sleep(0.15)

Path("science-media.json").write_text(
    json.dumps({"generated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "source": "Wikimedia Commons", "items": catalogue}, ensure_ascii=False, indent=2),
    encoding="utf-8",
)
print("Wrote science-media.json with", sum(1 for value in catalogue.values() if value.get("image_url")), "images out of", len(QUERIES))
