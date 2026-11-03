"""
Build public/data/vmm.json from the VMM Darwin Core Archive.

Usage:
  1. Download https://ipt.inbo.be/archive.do?r=vmm-rattenapp-occurrences
  2. Unzip it and run:  python3 scripts/prepare-vmm.py path/to/occurrence.txt [archive-version]

Rules (documented in DATA_SOURCES.md):
  - Species: records whose scientificName starts with "Rattus" (brown rat).
  - Map layer: municipality == "Antwerpen" with valid WGS84 coordinates.
  - Context: Flanders-wide counts by year and province, plus the top municipalities.
  - No other cleaning. Records are observations or control actions, not population counts.
"""
import collections
import csv
import json
import sys
from pathlib import Path

src = Path(sys.argv[1])
version = sys.argv[2] if len(sys.argv) > 2 else "unknown"
rows = list(csv.DictReader(src.open(encoding="utf-8"), delimiter="\t"))
rats = [r for r in rows if r["scientificName"].startswith("Rattus")]


def as_record(r):
    count = r["individualCount"].strip()
    return {
        "id": r["occurrenceID"],
        "lat": round(float(r["decimalLatitude"]), 5),
        "lng": round(float(r["decimalLongitude"]), 5),
        "date": r["eventDate"][:10],
        "species": r["scientificName"],
        "individualCount": int(count) if count.isdigit() else None,
        "method": r["samplingProtocol"] or None,
        "waterBody": r["waterBody"] or None,
        "uncertaintyM": int(r["coordinateUncertaintyInMeters"] or 0) or None,
    }


antwerp = [
    as_record(r) for r in rats
    if r["municipality"] == "Antwerpen" and r["decimalLatitude"] and r["decimalLongitude"]
]
antwerp.sort(key=lambda x: x["date"])

by_year = collections.Counter(r["eventDate"][:4] for r in rats if r["eventDate"])
by_province = collections.Counter(r["stateProvince"] or "Unknown" for r in rats)
by_muni = collections.Counter(r["municipality"] for r in rats if r["municipality"])
dates = sorted(r["eventDate"][:10] for r in rats if r["eventDate"])

out = {
    "meta": {
        "dataset": "VMM - Rat control occurrences in Flanders, Belgium",
        "publisher": "Flanders Environment Agency (VMM)",
        "doi": "https://doi.org/10.15468/wquzva",
        "archive": "https://ipt.inbo.be/archive.do?r=vmm-rattenapp-occurrences",
        "archiveVersion": version,
        "license": rows[0]["license"] if rows else None,
        "totalRecordsInArchive": len(rows),
        "speciesFilter": "scientificName starts with 'Rattus'",
        "mapFilter": "municipality == 'Antwerpen'",
        "flandersFirstDate": dates[0] if dates else None,
        "flandersLastDate": dates[-1] if dates else None,
    },
    "antwerp": antwerp,
    "flanders": {
        "ratRecords": len(rats),
        "byYear": dict(sorted(by_year.items())),
        "byProvince": dict(by_province.most_common()),
        "topMunicipalities": by_muni.most_common(10),
        "antwerpRank": sorted(by_muni.values(), reverse=True).index(by_muni["Antwerpen"]) + 1 if by_muni["Antwerpen"] else None,
        "municipalitiesWithRecords": len(by_muni),
    },
}
dest = Path(__file__).resolve().parent.parent / "public" / "data" / "vmm.json"
dest.parent.mkdir(parents=True, exist_ok=True)
dest.write_text(json.dumps(out, indent=1, ensure_ascii=False))
print(f"wrote {dest}: {len(antwerp)} Antwerp records, {len(rats)} Flanders rat records")
