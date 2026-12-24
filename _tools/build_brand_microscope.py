#!/usr/bin/env python3
"""Build GO SVT's photographic microscope identity from a verified Commons file.

The selected file must be a real photograph of a complete optical microscope,
have explicit reusable licensing and attribution metadata, and must not be a
micrograph, diagram, drawing, or illustration. The photo is embedded into the
existing SVG identity path so every existing page receives the same asset.
"""
import base64
import html
import io
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

import cairosvg
from PIL import Image

API = "https://commons.wikimedia.org/w/api.php"
USER_AGENT = "GO-SVT-Maroc/1.0 (https://gosvtmaroc.com/; photographic brand asset)"
ROOT = Path(".")
EXCLUDED = re.compile(
    r"micrograph|microscopic|electron micro|histolog|diagram|schematic|"
    r"illustration|drawing|engraving|vector|icon|logo|cartoon|model kit|"
    r"microscope slide|through the microscope|view through",
    re.I,
)
MICROSCOPE = re.compile(r"\b(optical|light|compound|laboratory|binocular)?\s*microscope\b", re.I)
ALLOWED_LICENSE = re.compile(r"^(CC BY(?:-SA)?(?: 1\.0| 2\.0| 2\.5| 3\.0| 4\.0)?|CC0(?: 1\.0)?|Public domain|PD)(?:$|\s)", re.I)


def request_json(params):
    url = API + "?" + urllib.parse.urlencode(params)
    request = urllib.request.Request(
        url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"}
    )
    with urllib.request.urlopen(request, timeout=45) as response:
        return json.loads(response.read().decode("utf-8"))


def clean(value):
    if isinstance(value, dict):
        value = value.get("value", "")
    value = re.sub(r"<[^>]*>", " ", str(value or ""))
    return re.sub(r"\s+", " ", html.unescape(value)).strip()


def choose_photo():
    queries = (
        "optical microscope laboratory instrument photograph",
        "compound light microscope laboratory photograph",
        "binocular microscope equipment photo",
    )
    found = {}
    for query in queries:
        result = request_json({
            "action": "query", "format": "json", "list": "search",
            "srnamespace": 6, "srsearch": query, "srlimit": 40,
        })
        for item in result.get("query", {}).get("search", []):
            title = item.get("title")
            if title:
                found.setdefault(title, item.get("snippet", ""))
        if len(found) >= 60:
            break
    if not found:
        raise RuntimeError("Wikimedia Commons returned no microscope photo candidates")

    titles = list(found)[:50]
    details = request_json({
        "action": "query", "format": "json", "prop": "imageinfo",
        "titles": "|".join(titles), "iiprop": "url|extmetadata|size|mime",
        "iiurlwidth": 768,
    })
    candidates = []
    for page in details.get("query", {}).get("pages", {}).values():
        title = page.get("title", "")
        info = (page.get("imageinfo") or [{}])[0]
        metadata = info.get("extmetadata") or {}
        description = clean(metadata.get("ImageDescription"))
        searchable = title + " " + description + " " + clean(found.get(title, ""))
        license_name = clean(metadata.get("LicenseShortName"))
        license_url = clean(metadata.get("LicenseUrl"))
        author = clean(metadata.get("Artist")) or clean(metadata.get("Credit"))
        mime = info.get("mime", "")
        width, height = int(info.get("width", 0)), int(info.get("height", 0))
        if not MICROSCOPE.search(searchable) or EXCLUDED.search(searchable):
            continue
        if not ALLOWED_LICENSE.search(license_name):
            continue
        if not author or not license_url or not mime.startswith("image/"):
            continue
        if mime not in ("image/jpeg", "image/png", "image/webp") or min(width, height) < 400:
            continue
        image_url = info.get("thumburl") or info.get("url")
        if not image_url:
            continue
        # Prefer titles that explicitly identify a complete optical instrument.
        title_score = 0
        lower = title.lower()
        for token, score in (
            ("optical microscope", 5), ("light microscope", 5),
            ("compound microscope", 5), ("binocular microscope", 4),
            ("laboratory microscope", 4), ("microscope", 2),
        ):
            if token in lower:
                title_score = max(title_score, score)
        candidates.append({
            "title": title, "description": description, "author": author,
            "license": license_name, "license_url": license_url,
            "source_url": info.get("descriptionurl", ""),
            "image_url": image_url, "mime": mime,
            "width": width, "height": height, "score": title_score,
        })
    candidates.sort(key=lambda item: (item["score"], min(item["width"], item["height"])), reverse=True)
    if not candidates:
        raise RuntimeError(
            "No Commons file passed the real-microscope photo, resolution, author, and license checks"
        )

    failures = []
    for candidate in candidates[:12]:
        try:
            request = urllib.request.Request(candidate["image_url"], headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(request, timeout=60) as response:
                data = response.read()
            image = Image.open(io.BytesIO(data))
            image.verify()
            image = Image.open(io.BytesIO(data)).convert("RGB")
            if min(image.size) < 400:
                raise ValueError("Downloaded preview resolution is too small")
            # Square crop is intentionally centered; the original Commons source remains linked.
            side = min(image.size)
            left = (image.width - side) // 2
            top = (image.height - side) // 2
            image = image.crop((left, top, left + side, top + side)).resize((768, 768), Image.Resampling.LANCZOS)
            output = io.BytesIO()
            image.save(output, format="JPEG", quality=88, optimize=True)
            photo_data = base64.b64encode(output.getvalue()).decode("ascii")
            candidate["local_asset"] = "embedded-in-gosvt-microscope.svg"
            candidate["selected_at_utc"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
            return candidate, photo_data
        except Exception as error:
            failures.append(f'{candidate["title"]}: {error}')
    raise RuntimeError("Commons candidates could not be downloaded: " + "; ".join(failures[:4]))


def main():
    photo, encoded = choose_photo()
    safe_title = html.escape(photo["title"], quote=True)
    safe_author = html.escape(photo["author"], quote=True)
    safe_license = html.escape(photo["license"], quote=True)
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 512 512" role="img" aria-labelledby="title desc">
<title id="title">GO SVT Maroc — photographie d'un microscope optique réel</title>
<desc id="desc">Photographie d'un microscope optique de laboratoire. Source Wikimedia Commons: {safe_title}. Auteur: {safe_author}. Licence: {safe_license}.</desc>
<defs><clipPath id="photoClip"><rect x="18" y="18" width="476" height="476" rx="86"/></clipPath></defs>
<rect width="512" height="512" rx="104" fill="#0b3027"/>
<image x="18" y="18" width="476" height="476" preserveAspectRatio="xMidYMid slice" clip-path="url(#photoClip)" xlink:href="data:image/jpeg;base64,{encoded}"/>
<rect x="18" y="18" width="476" height="476" rx="86" fill="none" stroke="#e9c77d" stroke-width="12"/>
<path d="M38 390 Q256 445 474 390" fill="none" stroke="#0a3027" stroke-width="2" opacity=".18"/>
</svg>
"""
    (ROOT / "gosvt-microscope.svg").write_text(svg, encoding="utf-8")
    attribution = {
        "identity_asset": "GO SVT Maroc photographic microscope identity",
        "source": "Wikimedia Commons",
        "file_title": photo["title"],
        "source_url": photo["source_url"],
        "author": photo["author"],
        "license": photo["license"],
        "license_url": photo["license_url"],
        "description": photo["description"],
        "selected_at_utc": photo["selected_at_utc"],
        "asset_delivery": "Embedded, same-origin JPEG data in gosvt-microscope.svg",
        "note": "The photograph is cropped square for identity use; source file and attribution are retained.",
    }
    (ROOT / "microscope-attribution.json").write_text(
        json.dumps(attribution, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    svg_bytes = svg.encode("utf-8")
    for size, filename in (
        (192, "android-chrome-192x192.png"),
        (512, "android-chrome-512x512.png"),
        (180, "apple-touch-icon.png"),
        (48, "favicon-48x48.png"),
        (32, "favicon-32x32.png"),
    ):
        cairosvg.svg2png(bytestring=svg_bytes, write_to=filename, output_width=size, output_height=size)
    icon = Image.open("favicon-48x48.png").convert("RGBA")
    icon.save("favicon.ico", format="ICO", sizes=[(16, 16), (32, 32), (48, 48)])
    print("PHOTOGRAPHIC MICROSCOPE IDENTITY GENERATED")
    print("Commons file:", photo["title"])
    print("Author:", photo["author"])
    print("License:", photo["license"], photo["license_url"])
    print("Source:", photo["source_url"])
    print("Generated: gosvt-microscope.svg, PWA PNG icons, favicon.ico, microscope-attribution.json")


if __name__ == "__main__":
    main()
