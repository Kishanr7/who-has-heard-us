"""Turn the Gaia faint-star aggregates into a Milky Way surface-brightness map (a computed data grid, not a photo).

Input: glow_rNNNN.csv from fetch_gaia_sync.py: per 0.25 x 0.25 deg RA/Dec cell, the count and summed flux
(10^(-0.4 m)) in G, BP and RP of stars with G >= 14 whose Gaia random_index lies in the chunk. Only chunks 0..405 were fetched
(random_index 0 to 8.12 million), which is a random sample of 8.12M / 1,811,709,771 = 0.45% of Gaia DR3, NOT the 2% the fetch script aimed for.
Each cell is scaled up by 1,811,709,771 / (rows actually fetched in the chunk range), so the summed light estimates the whole catalogue's.
That sample is noisy cell by cell (a single G=14 star becomes 223 stars of light), so the map is smoothed with a Gaussian on the sphere
(sigma 0.35 degree in the dense band, 0.7 or 2 degrees where the sample is thinner); the map therefore resolves features of roughly 1 degree and larger.
Output: web/data/glow.bin, 1440 x 720 cells (RA 0..360 left to right, Dec -90..+90 bottom to top), 2 bytes each:
  byte 0: surface brightness, mu = G mag per square arcsecond, encoded as round((26 - mu) * 25), clamped 0..255
          (0 = 26 mag/arcsec^2 or fainter; 255 = 15.8)
  byte 1: colour BP-RP of the summed light, encoded as round((bp_rp + 0.5) * 60), clamped 0..255
plus web/data/glow.json with the encoding and a few reference values.

Usage: python -I build_glow.py <gaia_csv_dir> <out_dir>
"""
import csv, glob, json, math, os, re, sys
import numpy as np

SRC, OUT = sys.argv[1], sys.argv[2]
W, H = 1440, 720
GAIA_SOURCES, CHUNK = 1811709771, 20000          # Gaia DR3 sources; random_index values per chunk (fetch_gaia_sync.py)
files = sorted(glob.glob(os.path.join(SRC, "glow_r*.csv")))
chunks = {int(re.match(r"glow_r(\d+)", os.path.basename(f)).group(1)) for f in files}
assert chunks == set(range(max(chunks) + 1)), "gap in the chunk numbers: the sample would not be random_index 0..N"
SAMPLE = GAIA_SOURCES / (len(chunks) * CHUNK)     # scale from the sample to the whole catalogue
flux = np.zeros(W * H); fbp = np.zeros(W * H); frp = np.zeros(W * H); cnt = np.zeros(W * H)
for fp in files:
    for r in csv.DictReader(open(fp, encoding="utf-8")):
        i, j = int(float(r["ira"])), int(float(r["idec"]))
        if not (0 <= i < W and 0 <= j < H):
            continue
        k = j * W + i
        flux[k] += float(r["flux"] or 0); fbp[k] += float(r["flux_bp"] or 0); frp[k] += float(r["flux_rp"] or 0); cnt[k] += float(r["n"])
flux, fbp, frp, cnt = (a.reshape(H, W) for a in (flux, fbp, frp, cnt))
dec = np.radians(-90 + (np.arange(H) + 0.5) * 0.25)
cosd = np.maximum(np.cos(dec), 1e-4)

def gauss(img, sigma_deg):
    """Gaussian smoothing on the sphere: sigma in degrees; across RA the kernel widens by 1/cos(dec) (capped at 12 cells wide steps)."""
    sc = sigma_deg / 0.25
    kd = np.arange(-int(4 * sc), int(4 * sc) + 1); kd = np.exp(-0.5 * (kd / sc) ** 2); kd /= kd.sum()
    pad = len(kd) // 2
    tmp = np.empty_like(img)
    for j in range(H):                                   # along RA, wrapping
        s_ra = min(sc / cosd[j], 120.0)
        k = np.arange(-int(4 * s_ra), int(4 * s_ra) + 1); k = np.exp(-0.5 * (k / s_ra) ** 2); k /= k.sum()
        row = img[j]
        if len(k) > W: k = np.ones(W) / W; row_ext = np.tile(row, 1); tmp[j] = row.mean(); continue
        ext = np.concatenate([row[-(len(k) // 2):], row, row[:len(k) // 2]]) if len(k) > 1 else row
        tmp[j] = np.convolve(ext, k, mode="valid")
    ext = np.pad(tmp, ((pad, pad), (0, 0)), mode="edge")  # along Dec
    out = np.zeros_like(img)
    for t, w in enumerate(kd): out += w * ext[t:t + H]
    return out

# per-cell surface brightness (linear, flux per square arcsecond) of the scaled-up sample
area = (0.25 * 3600) ** 2 * cosd[:, None]
chans = [x * SAMPLE / area for x in (flux, fbp, frp)]
SIG = [float(x) for x in os.environ.get("GLOW_SIGMAS", "0.35,0.7,2").split(",")]   # fine, medium, coarse smoothing (degrees)
nk = [gauss(cnt, sg) * (2 * math.pi * (sg / 0.25) ** 2) for sg in SIG[:2]]       # sample stars inside about one kernel
wf = np.clip(nk[0] / float(os.environ.get("GLOW_NFINE", "4000")), 0, 1)           # enough stars for the fine kernel?
wm = np.clip(nk[1] / 1500.0, 0, 1)                                                  # else medium, else coarse
sm = [wf * gauss(c, SIG[0]) + (1 - wf) * (wm * gauss(c, SIG[1]) + (1 - wm) * gauss(c, SIG[2])) for c in chans]
B, Bbp, Brp = sm
out = np.zeros((H, W, 2), np.uint8)
good = B > 0
mu = np.where(good, -2.5 * np.log10(np.where(good, B, 1)), 99)
out[:, :, 0] = np.where(good, np.clip(np.round((26 - mu) * 25), 0, 255), 0)
colour = np.where((Bbp > 0) & (Brp > 0), np.clip(np.round((-2.5 * np.log10(np.where(Bbp > 0, Bbp, 1) / np.where(Brp > 0, Brp, 1)) + 0.5) * 60), 0, 254), 255)
out[:, :, 1] = colour
os.makedirs(OUT, exist_ok=True)
open(os.path.join(OUT, "glow.bin"), "wb").write(out.tobytes())
m = np.sort(mu[good])
pct = {str(p): round(float(m[int(len(m) * p / 100)]), 2) for p in (1, 10, 50, 90, 99)}
meta = {"width": W, "height": H, "cellDeg": 0.25, "encoding": {"brightness": "mu = 26 - byte0/25 (G mag/arcsec^2)", "colour": "bp_rp = byte1/60 - 0.5; 255 = none"},
        "source": "Gaia DR3 (ESA/Gaia/DPAC) via GAVO TAP: stars with G >= 14 whose random_index is below %d, summed per 0.25 degree cell, scaled by %.1f to the whole catalogue, smoothed (Gaussian, sigma %s degrees)" % (len(chunks) * CHUNK, SAMPLE, "/".join(str(x) for x in SIG)),
        "sampleStars": int(cnt.sum()), "sampleFractionOfGaia": round(len(chunks) * CHUNK / GAIA_SOURCES, 5), "scale": round(SAMPLE, 2),
        "cellsWithLight": int(good.sum()), "mu_percentiles": pct}
json.dump(meta, open(os.path.join(OUT, "glow.json"), "w"), indent=1)
print(f"glow: {len(files)} files, {len(chunks)} chunks = {meta['sampleFractionOfGaia']*100:.2f}% of Gaia, scale {SAMPLE:.1f}; {int(good.sum())} cells; mu percentiles {pct}")
