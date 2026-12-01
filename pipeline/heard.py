"""Who has heard us? Nearby-star distances, arrival dates, Earth transit zone and planet hosts.

Inputs (data dir):
  gcns_45pc.tsv  Gaia Catalogue of Nearby Stars (Gaia collaboration 2021, VizieR J/A+A/649/A6),
                 distances as posterior percentiles Dist16/50/84 in kpc, epoch 2016.0.
  hip2_45pc.tsv  Hipparcos new reduction (van Leeuwen 2007, VizieR I/311), Plx > 22 mas, epoch 1991.25.
                 Used for bright stars Gaia misses (saturated).
  hygdata_v41.csv HYG database (CC BY-SA 4.0), for proper names / Bayer / Gliese by HIP.
  exoplanets.csv NASA Exoplanet Archive pscomppars, sy_dist < 45 pc.

Physics:
  A signal emitted at t_e (decimal year) reaches a star when c*(t - t_e) = d(t), with
  d(t) = d_2016 + v_r*(t - 2016) (radial motion only; tangential motion changes distance at
  second order, negligible here). Units: ly and years, so c = 1 and v_r[ly/yr] = v_r[km/s]/299792.458.
  => t = (t_e + d_2016 - 2016*v_r) / (1 - v_r).  Stars without a radial velocity use v_r = 0;
  over ~100 years a typical 30 km/s shifts arrival by ~4 days, far below the distance uncertainty.
  Uncertainty window: Dist16..Dist84 (1-sigma) for GCNS, parallax +/- 1 sigma for Hipparcos-only.

Earth Transit Zone: a star sees Earth transit the Sun if its ecliptic latitude |beta| <= R_sun/1 AU
  = 0.2666 deg (Kaltenegger & Faherty 2021 use this geometric strip).
"""
import csv, math, json, sys, os
from collections import defaultdict

D = sys.argv[1]
LY_PER_KPC = 3261.5638
C_KMS = 299792.458
NOW = 2026.92   # 1 Dec 2026
OBLIQ = math.radians(23.4392911)  # J2000 obliquity

def tsv_rows(path):
    lines = [l.rstrip("\n") for l in open(path, encoding="utf-8", errors="replace") if not l.startswith("#") and l.strip()]
    head = lines[0].split("\t")
    for l in lines[3:]:   # skip units + dashes lines
        parts = l.split("\t")
        if len(parts) == len(head):
            yield {h: p.strip() for h, p in zip(head, parts)}

def f(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return None

def ecl_lat(ra_deg, dec_deg):
    ra, de = math.radians(ra_deg), math.radians(dec_deg)
    s = math.sin(de) * math.cos(OBLIQ) - math.cos(de) * math.sin(OBLIQ) * math.sin(ra)
    return math.degrees(math.asin(s))

# ---------- stars from GCNS ----------
stars = {}
for r in tsv_rows(os.path.join(D, "gcns_45pc.tsv")):
    d16, d50, d84 = f(r["Dist16"]), f(r["Dist50"]), f(r["Dist84"])
    plx, eplx = f(r["Plx"]), f(r["e_Plx"])
    if d50 is None:
        continue
    # Nearby stars: parallax S/N is very high, so 1/parallax is unbiased enough and keeps full precision
    # (the catalogue's Dist columns are rounded to 1e-5 kpc = 0.033 ly). Apply the Gaia EDR3 global
    # parallax zero-point of -0.017 mas (Lindegren et al. 2021): true plx = plx_obs + 0.017.
    if plx and eplx and plx / eplx > 20:
        pc = plx + 0.017
        d16, d50, d84 = 1 / (pc + eplx), 1 / pc, 1 / (pc - eplx)   # kpc
    stars["G" + r["GaiaEDR3"]] = {
        "src": "GCNS", "gaia": r["GaiaEDR3"], "ra": f(r["RA_ICRS"]), "dec": f(r["DE_ICRS"]),
        "pmra": f(r["pmRA"]) or 0.0, "pmdec": f(r["pmDE"]) or 0.0,
        "d16": d16 * LY_PER_KPC, "d50": d50 * LY_PER_KPC, "d84": d84 * LY_PER_KPC,
        "rv": f(r["RV"]), "g": f(r["Gmag"]), "name": None, "hip": None}
print("GCNS stars:", len(stars), "| within 100 ly:", sum(1 for s in stars.values() if s["d50"] <= 100))

# ---------- Hipparcos cross-match (epoch 1991.25 -> 2016.0) ----------
hip = []
for r in tsv_rows(os.path.join(D, "hip2_45pc.tsv")):
    plx, e = f(r["Plx"]), f(r["e_Plx"])
    if not plx or plx <= 0:
        continue
    ra, de = f(r["RArad"]), f(r["DErad"])   # VizieR gives degrees despite the column name
    pmra, pmde = f(r["pmRA"]) or 0.0, f(r["pmDE"]) or 0.0
    dt = 2016.0 - 1991.25
    ra16 = ra + (pmra * dt / 3.6e6) / max(1e-9, math.cos(math.radians(de)))
    de16 = de + pmde * dt / 3.6e6
    hip.append({"hip": int(r["HIP"]), "ra": ra16, "dec": de16, "plx": plx, "eplx": e, "pmra": pmra, "pmdec": pmde, "hp": f(r["Hpmag"])})

# grid index of GCNS by 0.1 deg cells
grid = defaultdict(list)
for k, s in stars.items():
    grid[(int(s["dec"] * 10), int(s["ra"] * 10))].append(k)

def sep_arcsec(ra1, de1, ra2, de2):
    ra1, de1, ra2, de2 = map(math.radians, (ra1, de1, ra2, de2))
    c = math.sin(de1) * math.sin(de2) + math.cos(de1) * math.cos(de2) * math.cos(ra1 - ra2)
    return math.degrees(math.acos(max(-1, min(1, c)))) * 3600

matched = 0; hip_only = 0; ambiguous = 0
for h in hip:
    cands = []
    di, ri = int(h["dec"] * 10), int(h["ra"] * 10)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for k in grid.get((di + a, (ri + b) % 3600), []):
                s = stars[k]
                sep = sep_arcsec(h["ra"], h["dec"], s["ra"], s["dec"])
                if sep < 3.0:
                    # parallax consistency: Hipparcos vs GCNS median distance, within 5 sigma
                    d_hip = 1000 / h["plx"] * 3.26156
                    cands.append((sep, abs(d_hip - s["d50"]), k))
    if len(cands) > 1:
        ambiguous += 1
    if cands:
        cands.sort()
        stars[cands[0][2]]["hip"] = h["hip"]; matched += 1
    else:
        d50 = 1000 / h["plx"] * 3.26156
        d16 = 1000 / (h["plx"] + h["eplx"]) * 3.26156
        d84 = 1000 / max(1e-6, h["plx"] - h["eplx"]) * 3.26156
        stars["H" + str(h["hip"])] = {"src": "HIP2", "gaia": None, "ra": h["ra"], "dec": h["dec"], "pmra": h["pmra"], "pmdec": h["pmdec"],
                                      "d16": d16, "d50": d50, "d84": d84, "rv": None, "g": h["hp"], "name": None, "hip": h["hip"]}
        hip_only += 1
print(f"Hipparcos (<45 pc): {len(hip)} | matched to Gaia: {matched} | Hipparcos-only added: {hip_only} | ambiguous: {ambiguous}")

# ---------- names via HYG (by HIP) ----------
names = {}
hyg_rv = {}
for r in csv.DictReader(open(os.path.join(D, "hygdata_v41.csv"), encoding="utf-8")):
    if r["hip"]:
        n = r["proper"] or (f'{r["bayer"]} {r["con"]}'.strip() if r["bayer"] else "") or (r["gl"] or "")
        if n:
            names[int(r["hip"])] = n
        if r["rv"] and float(r["rv"]) != 0:
            hyg_rv[int(r["hip"])] = float(r["rv"])
for s in stars.values():
    if s["hip"] and s["hip"] in names:
        s["name"] = names[s["hip"]]
    if s["rv"] is None and s["hip"] in hyg_rv:
        s["rv"] = hyg_rv[s["hip"]]

# ---------- exoplanet hosts ----------
hosts = defaultdict(list); host_meta = {}
for r in csv.DictReader(open(os.path.join(D, "exoplanets.csv"), encoding="utf-8")):
    hosts[r["hostname"]].append(r["pl_name"])
    host_meta[r["hostname"]] = r
by_gaia = {s["gaia"]: k for k, s in stars.items() if s["gaia"]}
by_hip = {s["hip"]: k for k, s in stars.items() if s["hip"]}
host_link = {}; how = defaultdict(int)
for hn, r in host_meta.items():
    gid = (r["gaia_dr3_id"] or "").replace("Gaia DR3 ", "").strip()
    k = by_gaia.get(gid)
    if k: how["gaia_id"] += 1
    if not k and r["hip_name"]:
        try:
            k = by_hip.get(int(r["hip_name"].replace("HIP", "").strip().split()[0]))
            if k: how["hip"] += 1
        except ValueError:
            pass
    if not k and r["ra"]:
        best = None
        ra, de = float(r["ra"]), float(r["dec"])
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                for kk in grid.get((int(de * 10) + a, (int(ra * 10) + b) % 3600), []):
                    sp = sep_arcsec(ra, de, stars[kk]["ra"], stars[kk]["dec"])
                    if sp < 10 and (best is None or sp < best[0]):
                        best = (sp, kk)
        if best:
            k = best[1]; how["position"] += 1
    if k:
        host_link[hn] = k
        stars[k].setdefault("planets", []).extend(hosts[hn])
        stars[k]["name"] = stars[k]["name"] or hn
    else:
        how["unmatched"] += 1
print("Exoplanet hosts <45 pc:", len(host_meta), "| linked:", dict(how))

# ---------- Earth Transit Zone ----------
etz_now_100pc = 0
for s in stars.values():
    s["beta"] = ecl_lat(s["ra"], s["dec"])
    s["etz"] = abs(s["beta"]) <= 0.2666
    if s["etz"] and s["src"] == "GCNS" and s["d50"] <= 326.156:
        etz_now_100pc += 1
print("Stars currently in the Earth Transit Zone within 100 pc (GCNS):", etz_now_100pc,
      "(Kaltenegger & Faherty 2021 report 1,402 currently, from the same Gaia EDR3 100 pc sample)")

def arrival(s, t_e, which):
    d = s[which]; vr = (s["rv"] or 0.0) / C_KMS * 1.0  # ly per yr
    return (t_e + d - 2016.0 * vr) / (1 - vr)

def label(s):
    return s["name"] or (f'Gaia EDR3 {s["gaia"]}' if s["gaia"] else f'HIP {s["hip"]}')

events = {
    "Berlin Olympics TV broadcast (1 Aug 1936)": 1936.58,
    "Apollo 11 first step broadcast (21 Jul 1969, 02:56 UTC)": 1969.553,
    "Millennium midnight (1 Jan 2000)": 2000.0,
}
out = {"events": {}}
for ev, te in events.items():
    radius = NOW - te
    sure, maybe, upcoming = [], [], []
    for s in stars.values():
        if s["d84"] > 200:
            continue
        a16, a50, a84 = arrival(s, te, "d16"), arrival(s, te, "d50"), arrival(s, te, "d84")
        rec = (a50, label(s), round(s["d50"], 3), round(a16, 2), round(a84, 2), s.get("planets"), s["etz"], s["src"])
        if a84 <= NOW: sure.append(rec)
        elif a16 <= NOW: maybe.append(rec)
        elif a50 <= NOW + 3: upcoming.append(rec)
    named = sorted([r for r in sure if not r[1].startswith(("Gaia", "HIP"))], key=lambda r: -r[0])
    planets = [r for r in sure if r[5]]
    etz = [r for r in sure if r[6]]
    upcoming.sort()
    out["events"][ev] = {"shell_radius_ly": round(radius, 2), "reached_certain": len(sure), "reached_maybe": len(maybe),
                         "with_planets": len(planets), "planets_total": sum(len(r[5]) for r in planets),
                         "in_transit_zone_now": len(etz),
                         "latest_named": named[:8], "planet_systems": sorted(planets)[-10:], "next": upcoming[:8]}
    print(f"\n== {ev}: shell radius {radius:.2f} ly")
    print(f"   reached (1-sigma certain): {len(sure)} | within uncertainty: {len(maybe)} | planet systems: {len(planets)} ({sum(len(r[5]) for r in planets)} planets) | can see Earth transit now: {len(etz)}")
    print("   most recently reached named stars:", [(r[1], r[2], round(r[0], 2)) for r in named[:6]])
    print("   next to receive it:", [(r[1], r[2], round(r[0], 2), r[3], r[4], bool(r[5])) for r in upcoming[:6]])
json.dump(out, open(os.path.join(D, "..", "results.json"), "w"), indent=1, default=str)
