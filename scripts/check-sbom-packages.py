#!/usr/bin/env python3
"""Fail when a scan report does not list the packages of the image.

A scanner that finds no package list reports no vulnerability, so an empty report passes
every gate. This reads a CycloneDX SBOM (Syft, and Grype scans that SBOM) or the JSON of
``trivy image --list-all-pkgs``.

Usage: check-sbom-packages.py REPORT
"""

from __future__ import annotations

import json
import pathlib
import sys

REQUIRED = ("nginx", "libssl3", "libcrypto3", "pcre2", "zlib", "musl")


def packages(report: dict) -> dict[str, str]:
    """Return name and version of each distribution package in the report."""
    found = {
        item["name"]: item.get("version", "")
        for item in report.get("components", [])
        if str(item.get("purl", "")).startswith("pkg:apk/")
    }
    for result in report.get("Results", []):
        if result.get("Class") == "os-pkgs":
            found.update({item["Name"]: item["Version"] for item in result.get("Packages", [])})
    return found


def main() -> int:
    """Print the packages, and name each required one that is missing."""
    if len(sys.argv) != 2:
        print(__doc__, file=sys.stderr)
        return 2
    found = packages(json.loads(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8")))
    for name, version in sorted(found.items()):
        print(f"  {name} {version}")
    missing = [name for name in REQUIRED if name not in found]
    if missing:
        print(f"error: {len(found)} packages listed; missing: {' '.join(missing)}", file=sys.stderr)
        return 1
    print(f"{len(found)} packages listed, with {', '.join(REQUIRED)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
