"""Spot-check distances in the published catalogue, after applying all overrides.

Run python -I pipeline/validate_distances.py [web/data].
The old sources/catalogues argument is still accepted for existing workflows.
"""
import json
import statistics
import sys
from pathlib import Path

data = Path(__file__).resolve().parents[1] / "web" / "data"
if len(sys.argv) > 1 and (Path(sys.argv[1]) / 'stars.json').exists():
    data = Path(sys.argv[1])

def read(name):
    return json.loads((data / name).read_text(encoding="utf-8"))

catalogue, hyg = read("stars.json"), read("stars-hyg.json")
if len(catalogue["rows"]) != len(hyg["rows"]):
    raise SystemExit("Mismatched catalogue lengths")

# Reference distances (ly), from standard references (RECONS / Wikipedia infoboxes, Gaia/Hipparcos based)
ref = {"Proxima Centauri": 4.2465, "Rigil Kentaurus": 4.37, "Toliman": 4.37, "Barnard's Star": 5.96, "Sirius": 8.60,
       "Ran": 10.47, "\u03c4 Ceti": 11.91, "Altair": 16.73, "Vega": 25.04, "Fomalhaut": 25.13,
       "Pollux": 33.78, "Arcturus": 36.7, "Capella": 42.9, "Aldebaran": 65.3, "Regulus": 79.3,
       "TRAPPIST-1": 40.66, "Teegarden's Star": 12.5, "Ross 128": 11.0}
found = {}
for raw, companion in zip(catalogue["rows"], hyg["rows"]):
    star = dict(zip(catalogue["cols"], raw))
    if companion:
        star.update({k: v for k, v in zip(hyg["cols"], companion) if v is not None})
    name = star["name"]
    if name in ref and (name not in found or star["src"] == "GCNS"):
        found[name] = star

errors = []
print(f"{'star':18s} {'ours ly':>9s} {'ref ly':>7s} {'diff%':>6s}  source")
for n, r in ref.items():
    s = found.get(n)
    if not s:
        print(f"{n:18s}   MISSING")
        continue
    pct = 100 * (s["d50"] - r) / r
    errors.append(abs(pct))
    print(f"{n:18s} {s['d50']:9.3f} {r:7.2f} {pct:6.2f}  {s['src']}")
if len(errors) != len(ref):
    raise SystemExit("One or more reference stars are missing")
print(f"{len(errors)} stars, median absolute difference {statistics.median(errors):.3f}%, maximum {max(errors):.3f}%")
if max(errors) > 3:
    raise SystemExit("Distance differs from the rounded reference by over 3%")
