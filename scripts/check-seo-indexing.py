#!/usr/bin/env python3
"""SEO and indexing safety checks for public and private static pages."""
from pathlib import Path
import re
import sys

errors = []
home = Path("index.html").read_text(encoding="utf-8")
checks = {
    "homepage title": r"<title\b[^>]*>[^<]+\S[^<]*</title>",
    "homepage description": r'<meta\s+name=["\']description["\']\s+content=["\'][^"\']+\s*["\']',
    "homepage canonical": r'<link\s+rel=["\']canonical["\']\s+href=["\']https://gosvtmaroc\.com/["\']',
    "Open Graph title": r'<meta\s+property=["\']og:title["\']',
    "Open Graph image": r'<meta\s+property=["\']og:image["\']\s+content=["\']https://gosvtmaroc\.com/og-image\.png["\']',
    "Open Graph image width": r'<meta\s+property=["\']og:image:width["\']\s+content=["\']1200["\']',
    "Open Graph image height": r'<meta\s+property=["\']og:image:height["\']\s+content=["\']630["\']',
    "Twitter large card": r'<meta\s+name=["\']twitter:card["\']\s+content=["\']summary_large_image["\']',
    "Twitter image": r'<meta\s+name=["\']twitter:image["\']\s+content=["\']https://gosvtmaroc\.com/og-image\.png["\']',
    "structured data": r'<script\s+type=["\']application/ld\+json["\'][^>]*>.*?"@type"\s*:\s*"WebSite"',
    "mobile viewport": r'<meta\s+name=["\']viewport["\']',
}
for label, pattern in checks.items():
    if not re.search(pattern, home, re.IGNORECASE | re.DOTALL):
        errors.append(f"index.html: missing {label}")

PRIVATE_PAGES = (
    "admin.html",
    "chat.html",
    "lesson-reader.html",
    "mobile-app.html",
    "offline.html",
    "parent-portal.html",
    "platform-management.html",
    "platform-messages.html",
    "school-admin.html",
    "school-direction.html",
    "school-finance.html",
    "school-guardian.html",
    "school-invite.html",
    "school-student.html",
    "teacher-community.html",
    "teacher-publication-admin.html",
    "teacher-resource-category.html",
    "teacher-school.html",
    "test-runner.html",
    "virtual-school.html",
)

private_paths = [Path(name) for name in PRIVATE_PAGES]
if Path("training").is_dir():
    private_paths.extend(sorted(Path("training").glob("*.html")))

for page in private_paths:
    if not page.exists():
        errors.append(f"Missing expected page: {page.as_posix()}")
        continue
    html = page.read_text(encoding="utf-8")
    match = re.search(
        r'<meta\s+name=["\']robots["\']\s+content=["\']([^"\']+)["\']',
        html,
        re.IGNORECASE,
    )
    directives = {item.strip().lower() for item in match.group(1).split(",")} if match else set()
    if not {"noindex", "nofollow"}.issubset(directives):
        errors.append(f"{page.as_posix()}: private page must include noindex and nofollow")

if errors:
    print("SEO/indexing checks failed:")
    print("\n".join(f"- {item}" for item in errors))
    sys.exit(1)

print(f"SEO and private-page indexing checks passed ({len(private_paths)} private pages).")
