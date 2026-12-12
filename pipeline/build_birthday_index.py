"""Small index for the first screen, so a birthday result never waits for the full catalogue.

Reads the built catalogue (web/data/stars.json and its HYG companion stars-hyg.json) and writes two files:

  web/data/birthday.json      values that come from Gaia / Hipparcos (stars.json)
  web/data/birthday-hyg.json  values that come from HYG (stars-hyg.json), CC BY-SA 4.0

The split mirrors the catalogue's own: every value taken from HYG stays in the HYG file, so ShareAlike data
never mixes with Gaia's NonCommercial data. The browser merges the two by position, as it does for the catalogue.

Each file holds:
  far    the far end (84th percentile) of every star's distance range out to MAX_LY light-years, in thousandths of a
         light-year, sorted and stored as gaps from the previous value. A star counts as passed once the signal
         is beyond this far end, exactly as the full page counts it.
  named  named naked-eye stars (not a bare catalogue number, magnitude MAG_LIMIT or brighter), one row each, columns in `cols`;
         a value is null in the file it did not come from.

Usage: python -I pipeline/build_birthday_index.py web/data
"""
import json
import re
import sys
from pathlib import Path

MAX_LY = 150.0      # signals from 1936 pass 150 light-years in 2086; rebuild well before then
MAG_LIMIT = 6.5     # visible to the naked eye somewhere dark; the page calls the brighter proper-named ones well known
NAMED_MAX_LY = 200.0
COLS = ['name', 'ra', 'dec', 'mag', 'd16', 'd50', 'd84', 'con']
CATALOGUE_ID = re.compile(r'^(HIP|Gaia|Gl |GJ)')  # a bare catalogue number is not a name anyone would know


def load(data):
    base = json.loads((data / 'stars.json').read_text(encoding='utf-8'))
    hyg = json.loads((data / 'stars-hyg.json').read_text(encoding='utf-8'))
    bc = {n: i for i, n in enumerate(base['cols'])}
    hc = {n: i for i, n in enumerate(hyg['cols'])}
    if len(hyg['rows']) != len(base['rows']):
        raise SystemExit('stars-hyg.json must have one row per stars.json row')
    return base, hyg, bc, hc


def value(base_row, hyg_row, bc, hc, col):
    """(value, from_hyg) for one column, preferring HYG as the browser does."""
    if hyg_row and col in hc and hyg_row[hc[col]] is not None:
        return hyg_row[hc[col]], True
    return (base_row[bc[col]] if col in bc else None), False


def gaps(values):
    out, prev = [], 0
    for v in sorted(values):
        out.append(v - prev)
        prev = v
    return out


def build(data):
    base, hyg, bc, hc = load(data)
    far = {False: [], True: []}
    named = []
    for row, hrow in zip(base['rows'], hyg['rows']):
        d50, d50_h = value(row, hrow, bc, hc, 'd50')
        if d50 is None:
            continue  # no reliable distance: never counted as reached
        d84, d84_h = value(row, hrow, bc, hc, 'd84')
        if d84 is None:
            d84, d84_h = d50, d50_h
        if d84 <= MAX_LY:
            far[d84_h].append(round(d84 * 1000))
        mag, _ = value(row, hrow, bc, hc, 'mag')
        if mag is None:  # as the page does: V is about G + 0.4 for the faint red dwarfs that lack V
            g, _ = value(row, hrow, bc, hc, 'g')
            mag = g + 0.4 if g is not None else None
        name, _ = value(row, hrow, bc, hc, 'name')
        # Include faint neighbours too. The first arrival is independent of naked-eye visibility.
        if d50 < 5 or (mag is not None and mag <= MAG_LIMIT and name and not CATALOGUE_ID.match(name) and d50 <= NAMED_MAX_LY):
            named.append((d50, [value(row, hrow, bc, hc, c) for c in COLS]))
    named.sort(key=lambda x: x[0])
    files = {}
    for from_hyg, file in ((False, 'birthday.json'), (True, 'birthday-hyg.json')):
        files[file] = {
            'note': ('Index for the first screen, built by pipeline/build_birthday_index.py from '
                     + ('stars-hyg.json (HYG Database v4.1, CC BY-SA 4.0)' if from_hyg else 'stars.json (Gaia DR3 and Hipparcos; see README for licences)')
                     + '. far: 84th-percentile distances in thousandths of a light-year, sorted, as gaps. named: rows in the same order in both files; null where the value lives in the other file.'),
            'maxLy': MAX_LY, 'unitsPerLy': 1000,
            'cols': COLS,
            'far': gaps(far[from_hyg]),
            'named': [[v if h == from_hyg else None for v, h in cells] for _, cells in named],
        }
    return files


def main():
    data = Path(sys.argv[1] if len(sys.argv) > 1 else 'web/data')
    for file, content in build(data).items():
        (data / file).write_text(json.dumps(content, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')
        print(file, len(content['far']), 'distances,', len(content['named']), 'named stars')


if __name__ == '__main__':
    main()
