"""Builds web/assets/moon.jpg (near side of the Moon as a disc, north up, east right) from the USGS/NASA Clementine UVVIS 750 nm global albedo mosaic v2 (118 m/pixel,
92160 x 46080, 8 bit, uncompressed BigTIFF; PDS data, 'Use Constraints: Public domain' on the USGS Astropedia record). Only the near-side half of each row is fetched with HTTP range requests
and averaged down 8x on the way, so about 2 GB is read and nothing large is kept. The mosaic has gaps near the poles (value 0): those are filled from the nearest valid row.
The brightness is scaled so the disc's mean matches the picture it replaces (a display choice, not photometry).
usage: python -I pipeline/build_moon_albedo.py reference_moon.jpg out.jpg [size]"""
import sys, struct, urllib.request, concurrent.futures as cf
import numpy as np
from PIL import Image
URL = 'https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/Lunar_Clementine_UVVIS_750nm_Global_Mosaic_118m_v2.tif'
W, H, F = 92160, 46080, 8
ref, out = sys.argv[1], sys.argv[2]; N = int(sys.argv[3]) if len(sys.argv) > 3 else 2048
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
with cf.ThreadPoolExecutor(16) as ex:
    for k, (i, v) in enumerate(ex.map(block, range(0, H, BL))):
        res[i:i + BL // F] = v
        if k % 300 == 0: print(k, '/', H // BL, flush=True)
valid = res.sum(1) > 0
idx = np.where(valid)[0]; res[:idx[0]] = res[idx[0]]; res[idx[-1] + 1:] = res[idx[-1]]
for i in range(res.shape[0]):
    z = res[i] == 0
    if z.any() and (~z).any(): res[i, z] = np.interp(np.where(z)[0], np.where(~z)[0], res[i, ~z])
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
old = np.asarray(Image.open(ref).convert('L').resize((N, N), Image.LANCZOS), np.float32)
disc *= old[inside].mean() / disc[inside].mean()
img = np.where(inside, np.clip(disc, 0, 255), 0).astype(np.uint8)
Image.fromarray(img).convert('RGB').save(out, quality=88, optimize=True); print('saved', out)
