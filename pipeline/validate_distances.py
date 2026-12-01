"""Usage: python -I pipeline/validate_distances.py sources/catalogues
Spot-check distances and Earth-Transit-Zone geometry against well-known published values."""
import runpy, sys
import os
HERE = os.path.dirname(os.path.abspath(__file__))
sys.argv = ["heard.py", sys.argv[1] if len(sys.argv) > 1 else "sources/catalogues"]
import io, contextlib
with contextlib.redirect_stdout(io.StringIO()):
    g = runpy.run_path(os.path.join(HERE, "heard.py"))
stars = g["stars"]
# Reference distances (ly), from standard references (RECONS / Wikipedia infoboxes, Gaia/Hipparcos based)
ref = {"Proxima Centauri": 4.2465, "Rigil Kentaurus": 4.37, "Barnard's Star": 5.96, "Sirius": 8.60,
       "Ran": 10.47, "Tau Ceti": 11.91, "Altair": 16.73, "Vega": 25.04, "Fomalhaut": 25.13,
       "Pollux": 33.78, "Arcturus": 36.7, "Capella": 42.9, "Aldebaran": 65.3, "Regulus": 79.3,
       "TRAPPIST-1": 40.66, "Teegarden's Star": 12.5, "Ross 128": 11.0}
found = {}
for s in stars.values():
    if s["name"] in ref and (s["name"] not in found or s["src"] == "GCNS"):
        found[s["name"]] = s
print(f"{'star':18s} {'ours ly':>9s} {'ref ly':>7s} {'diff%':>6s}  src   |beta| deg  in ETZ")
for n, r in ref.items():
    s = found.get(n)
    if not s:
        print(f"{n:18s}   MISSING"); continue
    print(f"{n:18s} {s['d50']:9.3f} {r:7.2f} {100*(s['d50']-r)/r:6.2f}  {s['src']:5s} {abs(s['beta']):8.4f}   {s['etz']}")
dups = {}
for s in stars.values():
    if s["name"]:
        dups.setdefault(s["name"], []).append(s["src"])
print("names appearing more than once:", sum(1 for v in dups.values() if len(v) > 1),
      [ (k, v) for k, v in dups.items() if len(v) > 1][:8])
