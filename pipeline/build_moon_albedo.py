"""Builds web/assets/moon.jpg (near side of the Moon as a disc, north up, east right) from the USGS/NASA Clementine UVVIS 750 nm global albedo mosaic v2 (118 m/pixel,
92160 x 46080, 8 bit, uncompressed BigTIFF; PDS data, 'Use Constraints: Public domain' on the USGS Astropedia record). Only the near-side half of each row is fetched with HTTP range requests
and averaged down 8x on the way, so about 2 GB is read and nothing large is kept. The mosaic has gaps near the poles (value 0): those are filled from the nearest valid row.
Brightness: a gamma of 1.2 and a scale putting the 99.5th percentile at 0.92 (display choices, not photometry); a light warm tint is added (the mosaic is grayscale).
usage: python -I pipeline/build_moon_albedo.py reference_moon.jpg out.jpg [size] [reduction]   (default 2048 and 8; for 4096 use reduction 4)"""
import sys, struct, urllib.request, concurrent.futures as cf
import numpy as np
from PIL import Image
URL = 'https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/Lunar_Clementine_UVVIS_750nm_Global_Mosaic_118m_v2.tif'
W, H = 92160, 46080
ref, out = sys.argv[1], sys.argv[2]; N = int(sys.argv[3]) if len(sys.argv) > 3 else 2048; F = int(sys.argv[4]) if len(sys.argv) > 4 else 8
def get(a, b):
    for k in range(5):
        try: return urllib.request.urlopen(urllib.request.Request(URL, headers={'Range': f'bytes={a}-{b}'}), timeout=120).read()
        except Exception as e: err = e
    raise err
hd = get(0, 737651); assert hd[:2] == b'II' and struct.unpack('<H', hd[2:4])[0] == 43
offs = np.frombuffer(hd[369012:369012 + 8 * H], dtype='<u8'); assert np.all(np.diff(offs.astype(np.int64)) == W), 'rows are not contiguous'
c0, c1 = W // 4, 3 * W // 4          # longitudes -90..+90 east
BL = 8                                # rows per task
res = np.zeros((H // F, (c1 - c0) // F), np.float32)
def block(r):
    a = np.stack([np.frombuffer(get(int(offs[r + k]) + c0, int(offs[r + k]) + c1 - 1), np.uint8) for k in range(BL)]).astype(np.float32)
    ok = a > 0; s = (a * ok).reshape(BL // F, F, (c1 - c0) // F, F).sum((1, 3)); n = ok.reshape(BL // F, F, (c1 - c0) // F, F).sum((1, 3))
    return r // F, np.where(n > 0, s / np.maximum(n, 1), 0)
np_save = out + '.reduced.npy'
import os
if os.path.exists(np_save): res = np.load(np_save)
else:
  with cf.ThreadPoolExecutor(16) as ex:
    for k, (i, v) in enumerate(ex.map(block, range(0, H, BL))):
        res[i:i + BL // F] = v
        if k % 300 == 0: print(k, '/', H // BL, flush=True)
  np.save(np_save, res)
valid = res.sum(1) > 0
idx = np.where(valid)[0]; res[:idx[0]] = res[idx[0]]; res[idx[-1] + 1:] = res[idx[-1]]
for i in range(res.shape[0]):
    z = res[i] == 0
    if z.any() and (~z).any(): res[i, z] = np.interp(np.where(z)[0], np.where(~z)[0], res[i, ~z])
def blur1d(a, sig, axis):   # Gaussian smoothing along one axis (edge-padded)
    r = int(4 * sig) + 1; k = np.exp(-0.5 * (np.arange(-r, r + 1) / sig) ** 2); k /= k.sum()
    a = np.moveaxis(a, axis, 0); p = np.concatenate([np.repeat(a[:1], r, 0), a, np.repeat(a[-1:], r, 0)])
    return np.moveaxis(sum(k[i] * p[i:i + a.shape[0]] for i in range(2 * r + 1)), 0, axis)
# seam suppression: the mosaic has strips of slightly different exposure, running along rows and along columns. Each strip is thin across (under about 3 degrees) and long along.
# Divide the picture by how much it exceeds a copy smoothed across the strip but not along it (4 degrees along, 1.2 across), at most +-18%, repeated for both directions.
SEAM_DEG = float(os.environ.get('SEAM_DEG', '1.2')); SEAM_LEN = float(os.environ.get('SEAM_LEN', '4'))
if F < 8: res = res.reshape(res.shape[0] // 2, 2, res.shape[1] // 2, 2).mean((1, 3)); F *= 2      # seam work at 32 pixels per degree
ppd = 256 / F
for ax in (0, 1, 0, 1):    # ax 0: strips run along rows (smooth across rows); ax 1: along columns
    along = blur1d(res, SEAM_LEN * ppd, 1 - ax); g = np.clip(along / np.maximum(blur1d(along, SEAM_DEG * ppd, ax), 1e-3), 1 / 1.18, 1.18); res = res / g
PPD = 256 / F; R, C = res.shape                    # 32 pixels per degree; row 0 = +90, column 0 = -90 E
y, x = np.mgrid[0:N, 0:N]; ss = []
for dy in (0.25, 0.75):
    for dx in (0.25, 0.75):
        X = (x + dx) / N * 2 - 1; Y = 1 - (y + dy) / N * 2; r2 = X * X + Y * Y; Z = np.sqrt(np.clip(1 - r2, 0, 1))
        la = np.degrees(np.arcsin(np.clip(Y, -1, 1))); lo = np.degrees(np.arctan2(X, Z))
        fi = np.clip((90 - la) * PPD - 0.5, 0, R - 1.001); fj = np.clip((lo + 90) * PPD - 0.5, 0, C - 1.001)
        i0 = fi.astype(int); j0 = fj.astype(int); ti = fi - i0; tj = fj - j0
        ss.append(res[i0, j0] * (1 - ti) * (1 - tj) + res[i0, j0 + 1] * (1 - ti) * tj + res[i0 + 1, j0] * ti * (1 - tj) + res[i0 + 1, j0 + 1] * ti * tj)
disc = np.mean(ss, 0); X = (x + .5) / N * 2 - 1; Y = 1 - (y + .5) / N * 2; inside = X * X + Y * Y < 1
v = (disc / 255) ** 1.2; v *= 0.92 / np.percentile(v[inside], 99.5); v = np.clip(v, 0, 1)   # gentle tone curve; the brightest highlands would otherwise blow out
img = (np.stack([v, v * 0.975, v * 0.94], -1) * 255 * inside[..., None]).astype(np.uint8)   # monochrome mosaic with a light warm tint
Image.fromarray(img).save(out, quality=86, optimize=True); print('saved', out)
