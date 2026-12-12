export function dateToYear(date) {
  const y = date.getUTCFullYear(), start = Date.UTC(y, 0, 1);
  return y + (date.getTime() - start) / (Date.UTC(y + 1, 0, 1) - start);
}

// Earth's first real outbound signal: the live TV broadcast of the Berlin Olympics opening, 1 August 1936.
// Earlier AM radio was mostly reflected or absorbed by the ionosphere, so a date before this counts from here.
export const FIRST_SIGNAL = Date.UTC(1936, 7, 1, 12);
export const signalStart = (date) => dateToYear(new Date(Math.max(date.getTime(), FIRST_SIGNAL)));

export const replyRadius = (sent, year) => Math.max(0, year - sent) / 2;

export async function loadCatalogue() {
  const [stars, hyg] = await Promise.all(['stars', 'stars-hyg'].map(async (file) => {
    const response = await fetch('data/' + file + '.json?v=20261208');
    if (!response.ok) throw Error('Could not load the star catalogue.');
    return response.json();
  }));
  const columns = Object.fromEntries(stars.cols.map((name, i) => [name, i]));
  hyg.rows.forEach((row, i) => {
    if (row) hyg.cols.forEach((name, j) => { if (row[j] != null) stars.rows[i][columns[name]] = row[j]; });
  });
  return { columns, rows: stars.rows, types: stars.types };
}
