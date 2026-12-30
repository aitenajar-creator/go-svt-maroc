#!/usr/bin/env python3
"""Validate the generated student catalog and every local resource reference."""
import argparse
import hashlib
import json
from collections import Counter
from pathlib import Path

TRACKS = {
    "TC": {"TCS", "TCL"},
    "1BAC": {"1BACSE", "1BACSM", "1BACL"},
    "2BAC": {"2BACSVT", "2BACSP", "2BACSM"},
}
KINDS = {"cours", "exercices", "examens", "resumes", "quiz"}

def fail(message):
    raise SystemExit("Student catalog validation failed: " + message)

def canonical_bytes(path):
    data = path.read_bytes()
    return data.replace(b"\r\n", b"\n") if path.suffix.lower() == ".json" else data

def resolve(root, public_path, label):
    if not isinstance(public_path, str) or not public_path.startswith("/"):
        fail(f"{label}: expected an absolute site path")
    relative = Path(public_path.lstrip("/"))
    if ".." in relative.parts:
        fail(f"{label}: path traversal is not allowed")
    target = root / relative
    if not target.is_file():
        fail(f"{label}: missing file {public_path}")
    return target

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", default=".", help="Repository root or built Pages directory")
    args = parser.parse_args()
    root = Path(args.root).resolve()
    catalog_path = root / "student-platform-catalog.json"
    if not catalog_path.is_file():
        fail("student-platform-catalog.json is missing")
    try:
        catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        fail(f"catalog is not valid UTF-8 JSON: {error}")
    if catalog.get("version") != 1 or not isinstance(catalog.get("resources"), list):
        fail("unsupported catalog structure")

    resources = catalog["resources"]
    ids, paths = set(), set()
    counts = Counter()
    for index, item in enumerate(resources):
        label = f"resource[{index}]"
        if not isinstance(item, dict):
            fail(f"{label}: expected an object")
        resource_id = item.get("id")
        public_path = item.get("path")
        kind = item.get("type")
        if not isinstance(resource_id, str) or not resource_id:
            fail(f"{label}: missing id")
        if resource_id in ids:
            fail(f"{label}: duplicate id {resource_id}")
        ids.add(resource_id)
        if public_path in paths:
            fail(f"{label}: duplicate path {public_path}")
        paths.add(public_path)
        if kind not in KINDS:
            fail(f"{label}: unsupported type {kind}")
        target = resolve(root, public_path, label)
        counts[kind] += 1
        if not isinstance(item.get("title"), str) or not item["title"].strip():
            fail(f"{label}: missing display title")
        if item.get("bytes") is not None and item["bytes"] != len(canonical_bytes(target)):
            fail(f"{label}: file size metadata mismatch for {public_path}")
        if kind == "quiz":
            try:
                bank = json.loads(target.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError) as error:
                fail(f"{label}: quiz bank is not valid JSON: {error}")
            if not isinstance(bank, dict) or not isinstance(bank.get("questions"), list) or not bank["questions"]:
                fail(f"{label}: quiz bank must contain a non-empty questions array")
            if item.get("questions") != len(bank["questions"]):
                fail(f"{label}: question count metadata mismatch")
        scope = item.get("scope")
        if scope not in {None, "shared-skill"}:
            fail(f"{label}: unsupported scope {scope}")
        if scope == "shared-skill":
            if item.get("level") is not None or item.get("tracks") != []:
                fail(f"{label}: shared-skill resources must not carry level or track assignments")
        else:
            level = item.get("level")
            if level not in TRACKS:
                fail(f"{label}: invalid level {level}")
            tracks = item.get("tracks")
            if not isinstance(tracks, list) or not tracks or not set(tracks).issubset(TRACKS[level]):
                fail(f"{label}: invalid tracks for {level}")
            if item.get("language") not in {"arabe", "francais"}:
                fail(f"{label}: invalid language")
        if item.get("sha256"):
            actual = hashlib.sha256(canonical_bytes(target)).hexdigest()
            if actual != item["sha256"]:
                fail(f"{label}: content hash mismatch for {public_path}")
        if item.get("quiz_path"):
            quiz_path = resolve(root, item["quiz_path"], label + ".quiz_path")
            try:
                linked_bank = json.loads(quiz_path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError) as error:
                fail(f"{label}: linked quiz is not valid JSON: {error}")
            if not isinstance(linked_bank, dict) or not isinstance(linked_bank.get("questions"), list) or not linked_bank["questions"]:
                fail(f"{label}: linked quiz must contain a non-empty questions array")
        if item.get("correction_path"):
            resolve(root, item["correction_path"], label + ".correction_path")

    print("Student catalog valid:", len(resources), "resources;", ", ".join(f"{kind}={counts[kind]}" for kind in sorted(counts)))

if __name__ == "__main__":
    main()
