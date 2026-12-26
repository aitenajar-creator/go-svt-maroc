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
from science_media_search import collect_search_items, fetch_imageinfo_pages, candidate_rejection_reason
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
        # Strict anatomy screening rejects many comparative/veterinary Commons hits.
        # Give human organ and peripheral-blood queries a wider candidate pool.
        expanded_search = any(token in query.lower() for token in (
            "human heart", "human lungs", "human digestive", "human brain",
            "human kidneys", "human blood smear", "human neuron",
            "human epithelial", "human muscle", "mitosis onion root tip",
            "leaf stomata light microscope", "leaf mesophyll chloroplast",
            "lung alveoli histology",
        ))
        search_items, search_rank = collect_search_items(
            query, api, max_results=60 if expanded_search else 30
        )
        titles = [item.get("title") for item in search_items]
        if not titles:
            catalogue[query] = {"error": "No matching files found on Wikimedia Commons"}
            print("NO RESULTS:", query)
            continue
        pages = fetch_imageinfo_pages(titles, api)
        candidates = []
        rejection_counts = {}
        unsupported_mime_counts = {}
        for page in pages:
            info = (page.get("imageinfo") or [{}])[0]
            mime = info.get("mime", "")
            if not mime.startswith("image/") or mime in ("image/svg+xml", "image/vnd.djvu"):
                rejection_counts["unsupported_image_format"] = rejection_counts.get("unsupported_image_format", 0) + 1
                mime_key = mime or "missing_mime"
                unsupported_mime_counts[mime_key] = unsupported_mime_counts.get(mime_key, 0) + 1
                continue
            if not (info.get("thumburl") or info.get("url")):
                rejection_counts["missing_image_url"] = rejection_counts.get("missing_image_url", 0) + 1
                continue
            if int(info.get("width", 0)) < 240 or int(info.get("height", 0)) < 160:
                rejection_counts["below_minimum_resolution"] = rejection_counts.get("below_minimum_resolution", 0) + 1
                continue
            metadata = info.get("extmetadata") or {}
            description = plain(metadata.get("ImageDescription"))
            license_name = plain(metadata.get("LicenseShortName"))
            author_name = plain(metadata.get("Artist")) or plain(metadata.get("Credit"))
            rejection_reason = candidate_rejection_reason(
                query, page.get("title", ""), description, license_name, author_name
            )
            if rejection_reason:
                rejection_counts[rejection_reason] = rejection_counts.get(rejection_reason, 0) + 1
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
        if rejection_counts:
            print("SCREENING REJECTIONS:", query, json.dumps(rejection_counts, sort_keys=True))
        if unsupported_mime_counts:
            print("UNSUPPORTED MIME TYPES:", query, json.dumps(unsupported_mime_counts, sort_keys=True))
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
