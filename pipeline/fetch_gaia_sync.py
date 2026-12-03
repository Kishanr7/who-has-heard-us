"""Download Gaia DR3 star layers from GAVO's synchronous TAP endpoint, in parallel declination chunks.
(The async queue was estimating a 6-hour wait; sync answers immediately.)

Usage: python -I fetch_gaia_sync.py <out_dir> <layer> [<layer> ...]
  layers: D1/D2/D3 (distances for G 6-10 / 10-12 / 12-13), L2 (10<=G<12), L3 (12<=G<13), L4 (13<=G<14), glow (G>=14, 2% sample, 0.25 deg RA/Dec grid)
Finished chunks are skipped on a re-run.
"""
import os, re, sys, time, urllib.request, urllib.parse
from concurrent.futures import ThreadPoolExecutor

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
SYNC = "https://dc.g-vo.org/tap/sync"
COLS = "source_id, ra, dec, phot_g_mean_mag, phot_bp_mean_mag, phot_rp_mean_mag"
T = "gaia.dr3lite"

def bands(n):
    edges = [-90 + 180 * k / n for k in range(n + 1)]
    edges[-1] = 90.0001
    return list(zip(edges[:-1], edges[1:]))

# GAVO indexes phot_g_mean_mag and random_index, not dec: slice by brightness (fast), never by sky band (times out)
def slices(lo, hi, step):
    out, x = [], lo
    while x < hi - 1e-9:
        out.append((round(x, 3), round(min(hi, x + step), 3))); x += step
    return out
LAYERS = {"L2": slices(10, 12, 0.25), "L3": slices(12, 13, 0.1), "L4": slices(13, 14, 0.05)}
# distances for the same stars (Bailer-Jones et al. 2021, geometric: median, 16th, 84th percentile, in parsec).
# gedr3dist.litewithdist indexes phot_g_mean_mag too; only stars with a distance estimate are in it.
DIST = {"D1": slices(6, 10, 1.0), "D2": slices(10, 12, 0.25), "D3": slices(12, 13, 0.1)}
DCOLS, DT = "source_id, r_med_geo, r_lo_geo, r_hi_geo", "gedr3dist.litewithdist"
# random_index < 36M = 2% random sample of the catalogue. GAVO cancels this aggregate
# within ~20 s ("Query timed out"). Uncached it manages ~1,200 rows/s: 20k rows take ~17 s, 50k time out.
# So chunks are 20k rows; the full 2% sample is 1,800 chunks, roughly 8-9 hours. (Glow deferred from v0.2.0.)
GLOW_CHUNK, GLOW_CHUNKS = 20000, 1800

def task(name, tmpl, lo, hi, step_min):
    """A download chunk over [lo, hi) of one indexed column. GAVO ends sync queries after about 5 minutes,
    so a chunk that runs into that limit is split into two halves (named <name>a, <name>b) and retried."""
    def split():
        mid = round((lo + hi) / 2, 6)
        if hi - lo < 2 * step_min:
            return None
        return [task(name + "a", tmpl, lo, mid, step_min), task(name + "b", tmpl, mid, hi, step_min)]
    return (name, tmpl.format(lo=lo, hi=hi), split)

def run_halves(name, halves):
    for h in halves:
        print(run(*h), flush=True)
    return f"{time.strftime('%H:%M:%S')} {name}: finished as smaller pieces"

def run(name, query, split=None):
    path = os.path.join(OUT, name + ".csv")
    if os.path.exists(path) and os.path.getsize(path) > 100:
        return f"{name}: already have it"
    halves = split() if split else None
    # split already (earlier run), or an earlier chunk of this layer needed splitting: the rest are bigger, go straight to halves
    # (depth = number of halvings; start at the deepest depth this layer has needed so far)
    pat = re.compile(re.escape(name.split("_")[0]) + r"_[mr]\d\d([ab]*)\.csv$")
    depth = len(name) - len(name.rstrip("ab"))
    deepest = max((len(m.group(1)) for m in map(pat.match, os.listdir(OUT)) if m), default=0)
    if halves and (any(f.startswith((name + "a", name + "b")) for f in os.listdir(OUT)) or depth < deepest):
        return run_halves(name, halves)   # split on an earlier run: keep going with the halves
    data = urllib.parse.urlencode({"REQUEST": "doQuery", "LANG": "ADQL", "FORMAT": "csv", "MAXREC": "2000000", "QUERY": query}).encode()
    for attempt in range(1, 13):
        try:
            t0 = time.time()
            req = urllib.request.Request(SYNC, data=data, headers={"User-Agent": "research-script"})
            tmp = path + ".part"
            # 15 min without a byte counts as a failure (a stuck query otherwise hangs for an hour)
            with urllib.request.urlopen(req, timeout=900) as r, open(tmp, "wb") as f:
                while True:
                    b = r.read(1 << 20)
                    if not b:
                        break
                    f.write(b)
            # GAVO reports overflow/errors inside the payload; a CSV result must start with the header
            with open(tmp, "rb") as f:
                head = f.read(200)
            if not (head.startswith(b"source_id") or head.startswith(b"ira")):
                raise RuntimeError("unexpected payload: " + head[:120].decode(errors="replace"))
            os.replace(tmp, path)
            return f"{time.strftime('%H:%M:%S')} {name}: {os.path.getsize(path) / 1e6:.1f} MB in {time.time() - t0:.0f}s"
        except Exception as e:
            err = e
            if halves and time.time() - t0 > 240:   # hit GAVO's time limit: smaller pieces instead
                print(time.strftime("%H:%M:%S"), f"{name}: cut off after {time.time() - t0:.0f}s; splitting in two", flush=True)
                return run_halves(name, halves)
            print(time.strftime("%H:%M:%S"), f"{name}: attempt {attempt} failed after {time.time() - t0:.0f}s: {str(e)[:150]}", flush=True)
            time.sleep(60)      # back off: GAVO is a shared public service
            wait_alive()        # and do not retry until it answers again
    return f"{time.strftime('%H:%M:%S')} {name}: FAILED {err}"

tasks = []
for layer in sys.argv[2:]:
    if layer == "glow":
        for i in range(GLOW_CHUNKS):
            lo, hi = i * GLOW_CHUNK, (i + 1) * GLOW_CHUNK
            tasks.append(task(f"glow_r{i:04d}",
                          "SELECT FLOOR(ra * 4) AS ira, FLOOR((dec + 90) * 4) AS idec, COUNT(*) AS n, "
                          "SUM(POWER(10, -0.4 * phot_g_mean_mag)) AS flux, SUM(POWER(10, -0.4 * phot_bp_mean_mag)) AS flux_bp, "
                          f"SUM(POWER(10, -0.4 * phot_rp_mean_mag)) AS flux_rp FROM {T} "
                          "WHERE random_index >= {lo} AND random_index < {hi} AND phot_g_mean_mag >= 14 GROUP BY ira, idec", lo, hi, 50000))
        continue
    if layer in DIST:
        for i, (lo, hi) in enumerate(DIST[layer]):
            tasks.append(task(f"{layer}_m{i:02d}", f"SELECT {DCOLS} FROM {DT} " + "WHERE phot_g_mean_mag >= {lo} AND phot_g_mean_mag < {hi}", lo, hi, 0.005))
        continue
    for i, (lo, hi) in enumerate(LAYERS[layer]):
        tasks.append(task(f"{layer}_m{i:02d}", f"SELECT {COLS} FROM {T} " + "WHERE phot_g_mean_mag >= {lo} AND phot_g_mean_mag < {hi}", lo, hi, 0.005))

# wait politely until GAVO answers again (it stopped responding after our parallel requests)
def alive():
    try:
        q = urllib.parse.urlencode({"REQUEST": "doQuery", "LANG": "ADQL", "FORMAT": "csv", "QUERY": "SELECT TOP 1 source_id FROM gaia.dr3lite WHERE phot_g_mean_mag < 3"}).encode()
        with urllib.request.urlopen(urllib.request.Request(SYNC, data=q, headers={"User-Agent": "research-script"}), timeout=60) as r:
            return r.status == 200
    except Exception:
        return False
def wait_alive():
    while not alive():
        print(time.strftime("%H:%M:%S"), "GAVO not answering; checking again in 5 min", flush=True)
        time.sleep(300)
wait_alive()
print(time.strftime("%H:%M:%S"), "GAVO answering; downloading", len(tasks), "chunks one at a time", flush=True)
with ThreadPoolExecutor(max_workers=1) as pool:
    for msg in pool.map(lambda t: run(*t), tasks):
        print(msg, flush=True)
print("ALL DONE", flush=True)
