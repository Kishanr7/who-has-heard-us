"""Builds web/data/coast.json from Natural Earth 110m coastlines (public domain, https://www.naturalearthdata.com/).
Input (not committed, 140 KB): https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_coastline.geojson
Usage: python pipeline/build_coast.py ne_110m_coastline.geojson
Output: a list of lines, each a flat list [lon, lat, lon, lat, ...] in degrees rounded to 0.1 (about 11 km, finer than the 110m data's own accuracy)."""
import json, sys
d = json.load(open(sys.argv[1], encoding='utf-8'))
out = []
for f in d['features']:
    g = f['geometry']
    for line in ([g['coordinates']] if g['type'] == 'LineString' else g['coordinates']):
        out.append([round(v, 1) for p in line for v in p[:2]])
json.dump(out, open('web/data/coast.json', 'w'), separators=(',', ':'))
print(len(out), 'lines,', sum(len(l) // 2 for l in out), 'points')
