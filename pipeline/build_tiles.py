"""Cut Gaia DR3 star layers into sky tiles the browser can stream.

Tiling: Gaia source_id encodes the HEALPix level-12 nested pixel (source_id >> 35); a coarser level-L tile
is that index >> 2*(12-L). Each layer uses its own level so tiles stay a similar size in stars:
  L1 (G < 10)        level 2  (192 tiles)
  L2 (10 <= G < 12)  level 3  (768 tiles)
  L3 (12 <= G < 13)  level 4  (3072 tiles)
  L4 (13 <= G < 14)  level 5  (12288 tiles)
Stars brighter than G = 6 are left out (the main star table already draws them, with names), and so are
the nearby stars in the Gaia Catalogue of Nearby Stars within 130 ly (also in the main table).

Binary format per star (8 bytes, little-endian):
  int16 x, y, z : offset from the tile centre (unit vectors, ICRS, epoch J2016), divided by the tile scale
  uint8 mag     : round((G - 4) * 16)            -> G = mag / 16 + 4
  uint8 colour  : round((BP - RP + 0.5) * 50)    -> BP-RP = colour / 50 - 0.5 ; 255 = no colour
index.json per layer: tile id -> [cx, cy, cz, scale, radius_deg, count]
Distance sidecar <tile>.dist.bin, same star order, 20 bytes per star (fetched by the browser only on a tap):
  int64 source_id (Gaia DR3), float32 r_med, r_lo, r_hi : geometric distance median and 16th/84th percentile
  in light-years (Bailer-Jones et al. 2021, AJ 161, 147); NaN when the star has no estimate.
  Read from the D1/D2/D3 downloads (fetch_gaia_sync.py) that match L1/L2/L3; skipped if those are missing.

Usage: python -I build_tiles.py <gaia_csv_dir> <gcns_tsv> <out_dir> <layer> [<layer> ...]
"""
import csv, glob, json, math, os, struct, sys
from collections import defaultdict

SRC, GCNS, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
LEVEL = {"L1": 2, "L2": 3, "L3": 4, "L4": 5}
DIST_OF = {"L1": "D1", "L2": "D2", "L3": "D3"}
LY_PER_PC = 3.261563777
NAN3 = struct.pack("<fff", float("nan"), float("nan"), float("nan"))

# nearby stars already drawn by the main table
near_ids = set()
for line in open(GCNS, encoding="utf-8", errors="replace"):
    if not line[:1].isdigit():
        continue
    p = line.split("\t")
    try:
        if float(p[13]) * 3261.5638 <= 130:   # Dist50 (kpc) column of gcns_45pc.tsv
            near_ids.add(p[0].strip())
    except (ValueError, IndexError):
        pass

for layer in sys.argv[4:]:
    lev = LEVEL[layer]
    shift = 35 + 2 * (12 - lev)
    files = sorted(glob.glob(os.path.join(SRC, f"{layer}_*.csv")))
    dist = {}
    for fpath in sorted(glob.glob(os.path.join(SRC, f"{DIST_OF.get(layer, '-')}_*.csv"))):
        with open(fpath, encoding="utf-8") as f:
            for r in csv.DictReader(f):
                try:
                    dist[int(r["source_id"])] = struct.pack("<fff", *(float(r[k]) * LY_PER_PC for k in ("r_med_geo", "r_lo_geo", "r_hi_geo")))
                except (ValueError, KeyError):
                    pass
    with_dist = 0
    tiles = defaultdict(list)
    skipped_bright = skipped_near = 0
    for fpath in files:
        with open(fpath, encoding="utf-8") as f:
            for r in csv.DictReader(f):
                g = float(r["phot_g_mean_mag"]) if r["phot_g_mean_mag"] else None
                if g is None:
                    continue
                if g < 6.0:
                    skipped_bright += 1; continue
                if r["source_id"] in near_ids:
                    skipped_near += 1; continue
                ra, dec = math.radians(float(r["ra"])), math.radians(float(r["dec"]))
                v = (math.cos(dec) * math.cos(ra), math.cos(dec) * math.sin(ra), math.sin(dec))
                bp, rp = r["phot_bp_mean_mag"], r["phot_rp_mean_mag"]
                col = 255 if not (bp and rp) else max(0, min(254, round((float(bp) - float(rp) + 0.5) * 50)))
                mag = max(0, min(255, round((g - 4) * 16)))
                sid = int(r["source_id"])
                tiles[sid >> shift].append((v, mag, col, sid))
    os.makedirs(os.path.join(OUT, layer), exist_ok=True)
    index = {}
    total = 0
    for tid, stars in tiles.items():
        cx = sum(s[0][0] for s in stars); cy = sum(s[0][1] for s in stars); cz = sum(s[0][2] for s in stars)
        n = math.sqrt(cx * cx + cy * cy + cz * cz); c = (cx / n, cy / n, cz / n)
        maxoff = max(max(abs(s[0][k] - c[k]) for k in range(3)) for s in stars) or 1e-6
        scale = maxoff * 1.0001
        radius = max(math.degrees(math.acos(max(-1, min(1, s[0][0] * c[0] + s[0][1] * c[1] + s[0][2] * c[2])))) for s in stars)
        buf, dbuf = bytearray(), bytearray()
        for (v, mag, col, sid) in stars:
            q = [max(-32767, min(32767, round((v[k] - c[k]) / scale * 32767))) for k in range(3)]
            buf += struct.pack("<hhhBB", q[0], q[1], q[2], mag, col)
            d = dist.get(sid)
            with_dist += d is not None
            dbuf += struct.pack("<q", sid) + (d or NAN3)
        with open(os.path.join(OUT, layer, f"{tid}.bin"), "wb") as f:
            f.write(buf)
        if dist:
            with open(os.path.join(OUT, layer, f"{tid}.dist.bin"), "wb") as f:
                f.write(dbuf)
        index[tid] = [round(c[0], 7), round(c[1], 7), round(c[2], 7), scale, round(radius, 4), len(stars)]
        total += len(stars)
    with open(os.path.join(OUT, layer, "index.json"), "w") as f:
        json.dump({"layer": layer, "level": lev, "stars": total, "dist": bool(dist), "tiles": index}, f, separators=(",", ":"))
    size = sum(os.path.getsize(p) for p in glob.glob(os.path.join(OUT, layer, "*.bin")) if not p.endswith(".dist.bin"))
    if dist:
        print(f"{layer}: distances for {with_dist:,} of {total:,} stars ({with_dist / max(total, 1):.1%})", flush=True)
    # precision check: worst quantisation error over the layer, in arcseconds
    worst = max(v[3] / 32767 / 2 for v in index.values()) * 206264.8
    print(f"{layer}: {total:,} stars in {len(index)} tiles, {size / 1e6:.1f} MB | left out: {skipped_bright} brighter than G 6, "
          f"{skipped_near} nearby | worst position rounding {worst:.2f} arcsec", flush=True)
