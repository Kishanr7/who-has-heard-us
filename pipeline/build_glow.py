"""Turn the Gaia faint-star aggregates into a Milky Way surface-brightness map (a computed data grid, not a photo).

Input: glow_dNN.csv from fetch_gaia_sync.py: per 0.25 x 0.25 deg RA/Dec cell, the count and summed flux
(10^(-0.4 m)) in G, BP and RP of a 10% random sample of Gaia DR3 stars with G >= 14.
Output: web/data/glow.bin, 1440 x 720 cells (RA 0..360 left to right, Dec -90..+90 bottom to top), 2 bytes each:
  byte 0: surface brightness, mu = G mag per square arcsecond, encoded as round((26 - mu) * 25), clamped 0..255
          (0 = 26 mag/arcsec^2 or fainter; 255 = 15.8)
  byte 1: colour BP-RP of the summed light, encoded as round((bp_rp + 0.5) * 60), clamped 0..255
plus web/data/glow.json with the encoding and a few reference values.

Usage: python -I build_glow.py <gaia_csv_dir> <out_dir>
"""
import csv, glob, json, math, os, struct, sys

SRC, OUT = sys.argv[1], sys.argv[2]
W, H = 1440, 720
SAMPLE = 1811709771 / 36000000   # the aggregate used random_index < 36M (a 2% random sample)
flux = [0.0] * (W * H); fbp = [0.0] * (W * H); frp = [0.0] * (W * H); cnt = [0] * (W * H)
files = sorted(glob.glob(os.path.join(SRC, "glow_r*.csv")))
for fp in files:
    for r in csv.DictReader(open(fp, encoding="utf-8")):
        i, j = int(float(r["ira"])), int(float(r["idec"]))
        if not (0 <= i < W and 0 <= j < H):
            continue
        k = j * W + i
        flux[k] += float(r["flux"] or 0) * SAMPLE
        fbp[k] += float(r["flux_bp"] or 0) * SAMPLE
        frp[k] += float(r["flux_rp"] or 0) * SAMPLE
        cnt[k] += int(float(r["n"]) * SAMPLE)
cell_as2 = (0.25 * 3600) ** 2
out = bytearray(W * H * 2)
mus = []
for j in range(H):
    dec = math.radians(-90 + (j + 0.5) * 0.25)
    area = cell_as2 * max(math.cos(dec), 1e-4)
    for i in range(W):
        k = j * W + i
        if flux[k] > 0:
            mu = -2.5 * math.log10(flux[k] / area)
            mus.append(mu)
            b = max(0, min(255, round((26 - mu) * 25)))
            c = 255 if fbp[k] <= 0 or frp[k] <= 0 else max(0, min(254, round((-2.5 * math.log10(fbp[k] / frp[k]) + 0.5) * 60)))
        else:
            b, c = 0, 255
        out[k * 2] = b; out[k * 2 + 1] = c
os.makedirs(OUT, exist_ok=True)
open(os.path.join(OUT, "glow.bin"), "wb").write(out)
mus.sort()
meta = {"width": W, "height": H, "cellDeg": 0.25, "encoding": {"brightness": "mu = 26 - byte0/25 (G mag/arcsec^2)", "colour": "bp_rp = byte1/60 - 0.5; 255 = none"},
        "source": "Gaia DR3 (ESA/Gaia/DPAC) via GAVO TAP, 10% random sample of stars with G >= 14, summed per cell",
        "cellsWithLight": len(mus), "mu_percentiles": {p: round(mus[int(len(mus) * p / 100)], 2) for p in (1, 10, 50, 90, 99)} if mus else {}}
json.dump(meta, open(os.path.join(OUT, "glow.json"), "w"), indent=1)
print(f"glow: {len(files)} files, {len(mus)} cells with light; mu percentiles {meta['mu_percentiles']}")
