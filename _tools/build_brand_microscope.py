#!/usr/bin/env python3
"""Build the shared GO SVT identity from the microscope image generated earlier.

The source is a carefully cropped microscope visual taken from the previously
generated GO SVT laboratory banner image. It is not presented as a licensed
third-party photograph. All deployed icons are derived from this one local file.
"""
import base64
import html
import io
import json
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(".")
SOURCE = ROOT / "assets/brand/microscope-generated.jpg"
SIZES = {
    "android-chrome-192x192.png": 192,
    "android-chrome-512x512.png": 512,
    "apple-touch-icon.png": 180,
    "favicon-48x48.png": 48,
    "favicon-32x32.png": 32,
}

def square_identity(size):
    source = Image.open(SOURCE).convert("RGB")
    source.thumbnail((int(size * .76), int(size * .90)), Image.Resampling.LANCZOS)
    canvas = Image.new("RGB", (size, size), (11, 48, 39))
    canvas.paste(source, ((size - source.width) // 2, (size - source.height) // 2))
    draw = ImageDraw.Draw(canvas)
    border = max(1, round(size * .018))
    inset = max(2, round(size * .012))
    radius = round(size * .15)
    draw.rounded_rectangle((inset, inset, size-inset-1, size-inset-1),
                           radius=radius, outline=(233, 199, 125), width=border)
    return canvas

def main():
    if not SOURCE.is_file():
        raise SystemExit(f"Missing generated microscope source: {SOURCE}")
    source = Image.open(SOURCE)
    source.verify()
    for filename, size in SIZES.items():
        square_identity(size).save(ROOT / filename, format="PNG", optimize=True)
    square_identity(48).save(ROOT / "favicon.ico", format="ICO",
                             sizes=[(16, 16), (32, 32), (48, 48)])

    # The same local microscope image is embedded in the SVG identity so
    # existing page references and same-origin caching continue to work.
    source_bytes = SOURCE.read_bytes()
    encoded = base64.b64encode(source_bytes).decode("ascii")
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 512 512" role="img" aria-labelledby="title desc">
<title id="title">GO SVT Maroc — microscope généré précédemment</title>
<desc id="desc">Identité visuelle issue de l'image du microscope générée précédemment pour le tableau de bord GO SVT Maroc.</desc>
<rect width="512" height="512" rx="78" fill="#0b3027"/>
<image x="72" y="20" width="368" height="472" preserveAspectRatio="xMidYMid meet" xlink:href="data:image/jpeg;base64,{encoded}"/>
<rect x="7" y="7" width="498" height="498" rx="76" fill="none" stroke="#e9c77d" stroke-width="9"/>
</svg>
"""
    (ROOT / "gosvt-microscope.svg").write_text(svg, encoding="utf-8")
    attribution = {
        "identity_asset": "GO SVT Maroc microscope brand image",
        "source": "Previously generated GO SVT Maroc laboratory banner image",
        "source_library_file": "Bannière éducative de laboratoire GO SVT Maroc.png",
        "derivative": "High-resolution microscope crop from the generated laboratory banner, framed for the shared site/app identity",
        "third_party_photo": False,
        "license_note": "Generated image supplied by the prior ChatGPT image-generation workflow; no third-party photographer or Commons license is claimed.",
        "asset": "assets/brand/microscope-generated.jpg",
        "generated_icons": list(SIZES) + ["favicon.ico", "gosvt-microscope.svg"],
    }
    (ROOT / "microscope-attribution.json").write_text(
        json.dumps(attribution, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print("Generated microscope identity and all PWA/favicon icons successfully.")
    print("Source:", SOURCE)
    print("Image dimensions:", Image.open(SOURCE).size)

if __name__ == "__main__":
    main()
