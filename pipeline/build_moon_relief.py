"""Bakes the Moon's surface slopes (from the LRO LOLA global shape map, ldem_16: 16 pixels/degree, heights in half-metre steps relative to a 1737.4 km sphere)
into web/assets/moon_relief.png, matched to web/assets/moon.jpg: the near side seen from the front (orthographic, north up, east right), 768 px across the disc (the albedo image is 1024).
Red = slope toward the east, green = slope toward the north, as 128 + 255 * (rise / run), so values run from -0.5 to +0.5 (about 27 degrees); steeper is clipped.
usage: python -I pipeline/build_moon_relief.py path/to/ldem_16.img web/assets/moon_relief.png
Source: NASA/GSFC Lunar Orbiter Laser Altimeter (LOLA) on the Lunar Reconnaissance Orbiter, PDS Geosciences Node. Smith et al. 2010, GRL 37, L18204."""
import sys, zlib, struct
import numpy as np
src, out = sys.argv[1], sys.argv[2]
LINES, SAMPLES, PPD, R_M = 2880, 5760, 16, 1737400.0
h = np.fromfile(src, dtype='<i2').reshape(LINES, SAMPLES).astype(np.float32) * 0.5     # metres (PDS label: SCALING_FACTOR 0.5)
# orientation check: the map is centred on 180 E, so column 0 is longitude 0 and the near side wraps across the edges
lat = 90 - (np.arange(LINES) + 0.5) / PPD; lon = (np.arange(SAMPLES) + 0.5) / PPD
i, j = np.unravel_index(np.argmin(h), h.shape); print('lowest point: lat %.1f lon %.1f E, height %.0f m (South Pole-Aitken basin floor expected on the far side near 180 E)' % (lat[i], lon[j], h[i, j]))
for _ in range(2):  # light smoothing so the slopes do not alias when resampled to the disc
    h = (h + np.roll(h, 1, 1) + np.roll(h, -1, 1)) / 3; h[1:-1] = (h[1:-1] + h[:-2] + h[2:]) / 3
dl = np.radians(1 / PPD)
ge = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * R_M * dl * np.maximum(np.cos(np.radians(lat))[:, None], 0.05))
gn = np.zeros_like(h); gn[1:-1] = (h[:-2] - h[2:]) / (2 * R_M * dl)            # row 0 is north, so rows increase southward
N = 768
y, x = np.mgrid[0:N, 0:N]; X = (x + 0.5) / N * 2 - 1; Y = 1 - (y + 0.5) / N * 2; r2 = X * X + Y * Y; inside = r2 < 1
Z = np.sqrt(np.clip(1 - r2, 0, 1)); la = np.degrees(np.arcsin(np.clip(Y, -1, 1))); lo = np.degrees(np.arctan2(X, Z)) % 360
fi = (90 - la) * PPD - 0.5; fj = lo * PPD - 0.5
def bil(a):
    i0 = np.clip(np.floor(fi).astype(int), 0, LINES - 2); j0 = np.floor(fj).astype(int); ti = fi - i0; tj = fj - j0
    j0 %= SAMPLES; j1 = (j0 + 1) % SAMPLES
    return (a[i0, j0] * (1 - ti) * (1 - tj) + a[i0, j1] * (1 - ti) * tj + a[i0 + 1, j0] * ti * (1 - tj) + a[i0 + 1, j1] * ti * tj)
e, n = bil(ge), bil(gn)
Q = 2  # 8-bit values rounded to steps of 2 (slope step 0.008) so the PNG compresses well
img = np.full((N, N, 3), 128, np.uint8)
img[..., 0] = np.where(inside, np.round(np.clip(128 + 255 * e, 0, 255) / Q) * Q, 128); img[..., 1] = np.where(inside, np.round(np.clip(128 + 255 * n, 0, 255) / Q) * Q, 128)
print('slope rms (east, north): %.3f %.3f; fraction clipped: %.4f' % (np.sqrt(np.mean(e[inside] ** 2)), np.sqrt(np.mean(n[inside] ** 2)), np.mean(np.abs(np.concatenate([e[inside], n[inside]])) > 0.5)))
def chunk(t, d): c = struct.pack('>I', len(d)) + t + d; return c + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
raw = b''.join(b'\x00' + img[k].tobytes() for k in range(N))
open(out, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', N, N, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))
