"""Build web/data/stars.json for the prototype.

Star set = naked-eye stars (HYG, V <= 6.5) UNION every star within 130 ly (GCNS + Hipparcos, from the
distance pipeline in heard.py). Precise distances (with 1-sigma range) come from that pipeline where a star
is matched; otherwise from HYG (Hipparcos/Yale/Gliese compilation, no error bar).

Usage: python -I pipeline/build_web_data.py sources/catalogues web/data/stars.json
"""
import csv, json, math, os, runpy, sys, io, contextlib

CAT, OUT = sys.argv[1], sys.argv[2]   # CAT = folder with the downloaded catalogues (see sources/README.md)
HERE = os.path.dirname(os.path.abspath(__file__))
NOW = 2026.92
PC_LY = 3.26156

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from names import pretty_name

# ---- precise nearby stars: distances, transit zone, planets (heard.py) ----
sys.argv = ["heard.py", CAT]
with contextlib.redirect_stdout(io.StringIO()):
    g = runpy.run_path(os.path.join(HERE, "heard.py"))
near = g["stars"]

# ---- HYG ----
hyg = []
by_hip = {}
for r in csv.DictReader(open(os.path.join(CAT, "hygdata_v41.csv"), encoding="utf-8")):
    if r["proper"] == "Sol":
        continue
    d = float(r["dist"])
    mag = float(r["mag"])
    if d <= 0 or d >= 100000:
        # HYG uses 100000 pc when the parallax is zero or negative: no reliable distance.
        # Keep naked-eye ones (they are in the sky!) with an unknown distance; drop the rest.
        if mag > 6.5:
            continue
        d = None
    rec = {"ra": float(r["ra"]) * 15.0, "dec": float(r["dec"]), "mag": float(r["mag"]),
           "bv": float(r["ci"]) if r["ci"] else None, "d": d * PC_LY if d is not None else None, "hip": int(r["hip"]) if r["hip"] else None,
           # name priority: IAU proper name > Bayer (Greek) > Flamsteed number > Gliese > HIP
           "name": r["proper"] or (f'{r["bayer"]} {r["con"]}' if r["bayer"] else "") or (f'{r["flam"]} {r["con"]}' if r["flam"] else "")
                   or r["gl"] or (f'HIP {r["hip"]}' if r["hip"] else ""),
           "proper": r["proper"], "spect": r["spect"], "con": r["con"], "gl": r["gl"]}
    hyg.append(rec)
    if rec["hip"]:
        by_hip[rec["hip"]] = rec

def sep_deg(a, b, c, d):
    a, b, c, d = map(math.radians, (a, b, c, d))
    x = math.sin(b) * math.sin(d) + math.cos(b) * math.cos(d) * math.cos(a - c)
    return math.degrees(math.acos(max(-1, min(1, x))))

# ---- Gaia colours (BP, RP) and white-dwarf probability from the GCNS ----
gaia_col = {}
for line in open(os.path.join(CAT, "gcns_colours.tsv"), encoding="utf-8", errors="replace"):
    if line.startswith("#") or not line[:1].isdigit():
        continue
    p = line.rstrip(chr(10)).split(chr(9))  # tab-separated
    try:
        bp = float(p[1]) if p[1].strip() else None; rp = float(p[2]) if p[2].strip() else None
        wd = float(p[3]) if p[3].strip() else 0.0
    except (ValueError, IndexError):
        continue
    gaia_col[p[0].strip()] = (bp - rp if bp is not None and rp is not None else None, wd)

# grid for HYG Gliese entries without HIP (e.g. Wolf 359), matched by position + distance
grid = {}
for h in hyg:
    if not h["hip"] and h["d"] is not None and h["d"] < 140:
        grid.setdefault((int(h["dec"]), int(h["ra"])), []).append(h)

out = []
used_hyg = set()
# pass 1: find the HYG record for each nearby star
match = {}
for k, s in near.items():
    if s["d50"] > 130:
        continue
    h = by_hip.get(s["hip"]) if s["hip"] else None
    sp = 0.0
    if h is None:
        # position match (HYG epoch ~2000 vs Gaia 2016: allow 3 arcmin: Wolf 359 moves 4.7 arcsec/yr) + distance within 15%
        best = None
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                for c in grid.get((int(s["dec"]) + a, (int(s["ra"]) + b) % 360), []):
                    sp_ = sep_deg(s["ra"], s["dec"], c["ra"], c["dec"])
                    if sp_ < 3 / 60 and abs(c["d"] - s["d50"]) / s["d50"] < 0.15 and (best is None or sp_ < best[0]):
                        best = (sp_, c)
        h, sp = (best[1], best[0]) if best else (None, 0.0)
    match[k] = (h, sp)
# pass 2: one HYG record belongs to one star. When Gaia resolves a double star into two sources that both
# matched the same record, keep it for the brightest (then closest) source; the other is its companion.
owner = {}
for k, (h, sp) in match.items():
    if h is None:
        continue
    key = (near[k]["g"] if near[k]["g"] is not None else 99, sp)
    if id(h) not in owner or key < owner[id(h)][0]:
        owner[id(h)] = (key, k)
companions = 0
for k, s in near.items():
    if k not in match:
        continue
    h, _ = match[k]
    companion_of = None
    if h is not None and owner[id(h)][1] != k:
        companion_of, h = (h["proper"] or h["name"]), None
        companions += 1
    if h is not None:
        used_hyg.add(id(h))
    name = (h and (h["proper"] or h["name"])) or s["name"] or (f'Gaia EDR3 {s["gaia"]}' if s["gaia"] else f'HIP {s["hip"]}')
    hyg_f = {"mag", "bv", "con", "spect", "gl"} if h else set()
    if h and (h["proper"] or h["name"]):
        hyg_f.add("name")
    if companion_of:
        name = f"Companion of {pretty_name(companion_of)}"
        hyg_f.add("name")
    bv = h["bv"] if h and h["bv"] is not None else None
    mag = h["mag"] if h else None
    bprp, wdp = gaia_col.get(s["gaia"] or "", (None, 0.0))
    out.append({"ra": s["ra"], "dec": s["dec"], "mag": mag, "g": s["g"], "bv": bv, "bprp": bprp, "wd": wdp > 0.5,
                "d16": s["d16"], "d50": s["d50"], "d84": s["d84"], "src": s["src"], "name": name,
                "planets": s.get("planets") or [], "etz": s["etz"], "con": h["con"] if h else "", "spect": h["spect"] if h else "", "gl": h["gl"] if h else "",
                "hyg": hyg_f})

# naked-eye stars not already included
for h in hyg:
    if h["mag"] <= 6.5 and id(h) not in used_hyg and not (h["hip"] and any(False for _ in [])):
        if h["d"] is not None and h["d"] <= 130 and h["hip"] and h["hip"] in {s["hip"] for s in near.values() if s["hip"]}:
            continue
        beta = g["ecl_lat"](h["ra"], h["dec"])
        out.append({"ra": h["ra"], "dec": h["dec"], "mag": h["mag"], "g": None, "bv": h["bv"], "bprp": None, "wd": False,
                    "d16": None, "d50": h["d"], "d84": None, "src": "HYG", "name": h["proper"] or h["name"],
                    "planets": [], "etz": abs(beta) <= 0.2666, "con": h["con"], "spect": h["spect"], "gl": h["gl"],
                    "hyg": {"ra", "mag", "bv", "d", "name", "con", "spect", "gl"}})

# hand-checked distances (each with a source) override catalogue values
_cur = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "curated_distances.json"), encoding="utf-8"))["stars"]
for o in out:
    c = _cur.get(o["name"])
    if c:
        o["d16"], o["d50"], o["d84"], o["src"] = c["d16"], c["d50"], c["d84"], "CURATED"
        o["hyg"].discard("d")

# components of double stars share a name (61 Cygni A and B): add the component letter from Gliese
from collections import Counter
_n = Counter(o["name"] for o in out if o["name"])
for o in out:
    if o["name"] and _n[o["name"]] > 1 and o.get("gl") and o["gl"][-1:] in "ABCD" and not o["name"].endswith(o["gl"][-1]):
        o["name"] = f'{o["name"]} {o["gl"][-1]}'
        o["hyg"].add("name")

# compact columns
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from names import pretty_name, con_name, star_type, bprp_to_teff, bv_to_teff, type_from_teff
cols = ["ra", "dec", "mag", "g", "teff", "d16", "d50", "d84", "name", "planets", "etz", "con", "spect", "src", "type", "typeEst"]
rows = []
types = {}
# HYG (CC BY-SA 4.0) values go to a separate file, stars-hyg.json, row for row; stars.json holds null there.
# The browser merges the two. This keeps HYG's ShareAlike data apart from Gaia's NonCommercial data.
HYG_COLS = ["ra", "dec", "mag", "teff", "d16", "d50", "d84", "name", "con", "spect", "type", "typeEst"]
hyg_rows = []
merged = []   # full rows, for the summary printed at the end
for s in out:
    vmag = s["mag"] if s["mag"] is not None else (s["g"] + 0.4 if s["g"] is not None else None)
    absm = vmag - 5 * math.log10(s["d50"] / PC_LY / 10) if vmag is not None and s["d50"] else None
    # colour temperature: Johnson B-V (Hipparcos/Tycho) if known, else Gaia BP-RP, else unknown
    teff = bv_to_teff(s["bv"]) if s["bv"] is not None else (bprp_to_teff(s["bprp"]) if s["bprp"] is not None else None)
    if s["spect"]:
        stype, est = star_type(s["spect"], absm, s["bv"])
    elif s["wd"]:
        stype, est = "white dwarf, the cooling core left behind by a dead star", True   # Gaia GCNS WD probability > 0.5
        if teff is None: teff = 9000
    elif teff is not None:
        stype, est = type_from_teff(teff, absm), True
    else:
        stype, est = star_type("", absm, None)
    s["name"] = pretty_name(s["name"])
    s["con"] = con_name(s["con"])
    if teff is None:
        teff = 3400   # no colour measured at all: the commonest nearby star is a red dwarf (display only)
    rows.append([round(s["ra"], 5), round(s["dec"], 5), None if s["mag"] is None else round(s["mag"], 2),
                 None if s["g"] is None else round(s["g"], 2), int(round(teff, -1)),
                 None if s["d16"] is None else round(s["d16"], 3), None if s["d50"] is None else round(s["d50"], 3),
                 None if s["d84"] is None else round(s["d84"], 3), s["name"], s["planets"], 1 if s["etz"] else 0,
                 s["con"], s["spect"], s["src"], types.setdefault(stype, len(types)), 1 if est else 0])
    hf = s["hyg"]
    teff_hyg = s["bv"] is not None and "bv" in hf
    tainted = set()
    if "ra" in hf: tainted |= {"ra", "dec"}
    if "mag" in hf: tainted.add("mag")
    if teff_hyg: tainted.add("teff")
    if "d" in hf: tainted |= {"d16", "d50", "d84"}
    tainted |= {"name", "con", "spect"} & hf
    # the type label is derived from spectral type, colour, magnitude and distance: HYG-derived if any input is
    if (s["spect"] and "spect" in hf) or teff_hyg or "mag" in hf or "d" in hf: tainted |= {"type", "typeEst"}
    row = rows[-1]
    merged.append(list(row))
    hyg_rows.append([row[cols.index(c)] if c in tainted else None for c in HYG_COLS] if tainted else None)
    for c in tainted:
        row[cols.index(c)] = None
# The HYG spectrum on the integrated Capella entry describes a companion.
# Torres et al. 2015 measured the bright pair (doi:10.1088/0004-637X/807/1/26).
for row, hyg, full in zip(rows, hyg_rows, merged):
    if full[cols.index("name")] == "Capella":
        label = "bright pair of G-type giants (G8 III and G0 III)"
        for field, value in {"spect": "G8 III + G0 III", "type": types.setdefault(label, len(types)), "typeEst": 0}.items():
            row[cols.index(field)] = full[cols.index(field)] = value
            if hyg:
                hyg[HYG_COLS.index(field)] = None
        break
os.makedirs(os.path.dirname(OUT), exist_ok=True)
json.dump({"cols": cols, "rows": rows, "types": list(types), "built": "2026-12-01",
           "credits": ["ESA/Gaia/DPAC (Gaia Catalogue of Nearby Stars, Gaia Collaboration 2021)",
                       "Hipparcos new reduction (van Leeuwen 2007), ESA",
                       "NASA Exoplanet Archive", "Capella bright pair: Torres et al. 2015, doi:10.1088/0004-637X/807/1/26",
                       "Earth Transit Zone geometry after Kaltenegger & Faherty 2021, Nature 594, 505"]},
          open(OUT, "w", encoding="utf-8"), separators=(",", ":"))
HYG_OUT = os.path.join(os.path.dirname(OUT), "stars-hyg.json")
json.dump({"license": "CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/)",
           "source": "HYG Database v4.1 by astronexus (https://github.com/astronexus/HYG-Database); values here are "
                     "taken or derived from it (names, constellations, spectral types, V magnitudes, B-V colour "
                     "temperatures, type labels, and positions/distances of stars only HYG provides).",
           "rows_match": "stars.json, row for row; null = no HYG value for that star",
           "cols": HYG_COLS, "rows": hyg_rows},
          open(HYG_OUT, "w", encoding="utf-8"), separators=(",", ":"))
naked = sum(1 for r in merged if r[2] is not None and r[2] <= 6.5)
print("companions split from shared records:", companions)
print("stars:", len(rows), "| naked-eye (V<=6.5):", naked, "| within 130 ly:", sum(1 for r in merged if r[6] is not None and r[6] <= 130), "| no distance:", sum(1 for r in merged if r[6] is None),
      "| size MB:", round(os.path.getsize(OUT) / 1e6, 2))
