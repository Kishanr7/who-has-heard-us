"""Write web/data/manifest.json: which star-tile layers and glow map exist in this build, plus a build id.

The site reads this first, so it never asks for a layer that isn't deployed (a 404 for a missing layer could be
cached by browsers), and it appends the build id to tile URLs so a rebuilt tile is never served stale.
Run after build_tiles.py / build_glow.py.  Usage: python -I pipeline/write_manifest.py web
"""
import glob, hashlib, json, os, sys

WEB = sys.argv[1] if len(sys.argv) > 1 else "web"
layers = sorted(os.path.basename(os.path.dirname(p)) for p in glob.glob(os.path.join(WEB, "tiles", "*", "index.json")))
glow = os.path.exists(os.path.join(WEB, "data", "glow.bin"))
h = hashlib.sha256()
for p in sorted(glob.glob(os.path.join(WEB, "tiles", "*", "index.json")) + glob.glob(os.path.join(WEB, "data", "glow.bin"))):
    h.update(open(p, "rb").read())
manifest = {"layers": layers, "glow": glow, "build": h.hexdigest()[:12]}
json.dump(manifest, open(os.path.join(WEB, "data", "manifest.json"), "w"), indent=1)
print(manifest)
