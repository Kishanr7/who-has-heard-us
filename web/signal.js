export function dateToYear(date) {
  const y = date.getUTCFullYear(), start = Date.UTC(y, 0, 1);
  return y + (date.getTime() - start) / (Date.UTC(y + 1, 0, 1) - start);
}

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
