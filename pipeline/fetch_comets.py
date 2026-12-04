"""Downloads comet orbital elements from NASA/JPL's Small-Body Database query API (https://ssd-api.jpl.nasa.gov/doc/sbdb_query.html) for comets whose perihelion
falls within about three years of the snapshot date and whose total-magnitude parameter M1 is 13 or brighter, and writes web/data/comets.json.
usage: python -I pipeline/fetch_comets.py web/data/comets.json"""
import json, sys, urllib.parse, urllib.request, datetime
out = sys.argv[1]
SNAP = datetime.date.today()
jd_now = (datetime.datetime(SNAP.year, SNAP.month, SNAP.day) - datetime.datetime(1858, 11, 17)).days + 2400000.5
fields = 'full_name,e,q,i,om,w,tp,M1,K1,epoch'
url = 'https://ssd-api.jpl.nasa.gov/sbdb_query.api?' + urllib.parse.urlencode({'fields': fields, 'sb-kind': 'c', 'sb-cdata': json.dumps({'AND': ['M1|RG|0|13']})})
req = urllib.request.Request(url, headers={'User-Agent': 'heard-us-project/1.0 (portfolio, non-commercial)'})
d = json.load(urllib.request.urlopen(req, timeout=120))
rows = []
for r in d['data']:
    name, e, q, i, om, w, tp, m1, k1, ep = r
    if None in (e, q, i, om, w, tp, m1) or abs(float(tp) - jd_now) > 1100: continue
    rows.append({'name': name.strip(), 'e': float(e), 'q': float(q), 'i': float(i), 'om': float(om), 'w': float(w), 'tp': float(tp), 'M1': float(m1), 'K1': float(k1) if k1 is not None else 10.0})
rows.sort(key=lambda x: x['M1'])
json.dump({'source': 'NASA/JPL Small-Body Database query API (ssd-api.jpl.nasa.gov), elements referred to the ecliptic and equinox of J2000', 'snapshot': SNAP.isoformat(), 'comets': rows}, open(out, 'w'), indent=0)
print(len(rows), 'comets; brightest M1 first:', [(x['name'], x['M1']) for x in rows[:8]])
