export function dateToYear(date) {
  const y = date.getUTCFullYear(), start = Date.UTC(y, 0, 1);
  return y + (date.getTime() - start) / (Date.UTC(y + 1, 0, 1) - start);
}

// Use the televised Berlin Olympics opening as a dated reference, not as the first transmission.
export const FIRST_SIGNAL = Date.UTC(1936, 7, 1, 12);
export const signalStart = (date) => dateToYear(new Date(Math.max(date.getTime(), FIRST_SIGNAL)));

export function nearestIndex(distances, count = distances.length) {
  let i = -1;
  for (let j = 0; j < count; j++) {
    if (distances[j] > 0 && (i < 0 || distances[j] < distances[i])) i = j;
  }
  return i;
}

export const replyRadius = (sent, year) => Math.max(0, year - sent) / 2;

let catalogue, loaded;
export const currentCatalogue = () => loaded;
export function loadCatalogue() {
  return catalogue ??= fetchCatalogue().catch((e) => { catalogue = null; throw e; });
}

async function fetchCatalogue() {
  const [stars, hyg] = await Promise.all(['stars', 'stars-hyg'].map(async (file) => {
    const response = await fetch('data/' + file + '.json?v=20261212c');
    if (!response.ok) throw Error('Could not load the star catalogue.');
    return response.json();
  }));
  const columns = Object.fromEntries(stars.cols.map((name, i) => [name, i]));
  hyg.rows.forEach((row, i) => {
    if (row) hyg.cols.forEach((name, j) => { if (row[j] != null) stars.rows[i][columns[name]] = row[j]; });
  });
  loaded = { columns, rows: stars.rows, types: stars.types };
  return loaded;
}
