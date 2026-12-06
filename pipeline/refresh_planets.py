"""Bring the planet lists in web/data/stars.json up to date with the NASA Exoplanet Archive without rebuilding the catalogue.

Fetches every planet within 60 parsecs (pscomppars), matches each host to a catalogue star by position (within 300 arcseconds, to allow
for proper motion) and distance (within 8%), and adds planet names the star does not have yet. It never removes a planet and never
changes any other column. Run:  python pipeline/refresh_planets.py [--write]
"""
import csv, io, json, math, os, sys, urllib.parse, urllib.request

ROOT = os.path.join(os.path.dirname(__file__), "..")
PATH = os.path.join(ROOT, "web", "data", "stars.json")
Q = "select pl_name,hostname,ra,dec,sy_dist from pscomppars where sy_dist<60"
url = "https://exoplanetarchive.ipac.caltech.edu/TAP/sync?format=csv&query=" + urllib.parse.quote_plus(Q)
rows = list(csv.DictReader(io.StringIO(urllib.request.urlopen(url, timeout=120).read().decode("utf-8"))))
data = json.load(open(PATH, encoding="utf-8")); C = {c: i for i, c in enumerate(data["cols"])}
stars = data["rows"]

# bucket by 1 degree of declination for speed
buckets = {}
for k, r in enumerate(stars):
    if r[C["d50"]] is not None and r[C["dec"]] is not None and r[C["ra"]] is not None: buckets.setdefault(int(r[C["dec"]] // 1), []).append(k)

def sep(a1, d1, a2, d2):
    a1, d1, a2, d2 = map(math.radians, (a1, d1, a2, d2))
    c = math.sin(d1) * math.sin(d2) + math.cos(d1) * math.cos(d2) * math.cos(a1 - a2)
    return math.degrees(math.acos(max(-1, min(1, c)))) * 3600

hosts = {}
for r in rows:
    try: hosts.setdefault(r["hostname"], {"ra": float(r["ra"]), "dec": float(r["dec"]), "d": float(r["sy_dist"]) * 3.26156, "pl": []})["pl"].append(r["pl_name"])
    except ValueError: pass

added = 0; unmatched = []; changes = []
for name, h in hosts.items():
    best = None
    for b in (int(h["dec"] // 1) - 1, int(h["dec"] // 1), int(h["dec"] // 1) + 1):
        for k in buckets.get(b, []):
            r = stars[k]; s = sep(h["ra"], h["dec"], r[C["ra"]], r[C["dec"]])
            if s <= 300 and abs(r[C["d50"]] - h["d"]) <= 0.08 * h["d"] and (best is None or s < best[0]): best = (s, k)
    if best is None: unmatched.append(name); continue
    r = stars[best[1]]; have = set(r[C["planets"]]); new = [p for p in sorted(h["pl"]) if p not in have]
    if new: changes.append((name, len(have), len(have) + len(new))); r[C["planets"]] = list(r[C["planets"]]) + new; added += len(new)

for c in changes[:40]: print(f"{c[0]}: {c[1]} -> {c[2]}")
print("unmatched within 30 pc:", [n for n in unmatched if hosts[n]["d"] < 30*3.26156][:30])
print(f"{len(hosts)} hosts in the archive, {len(hosts) - len(unmatched)} matched, {len(changes)} stars gain planets ({added} planets), {len(unmatched)} not in the catalogue")
if "--write" in sys.argv:
    json.dump(data, open(PATH, "w", encoding="utf-8"), separators=(",", ":"), ensure_ascii=False); print("written", PATH)
