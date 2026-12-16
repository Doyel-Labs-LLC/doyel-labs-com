export type CsvRows = (string | number | boolean)[][];

// Treat labels from analytics providers as untrusted, including in spreadsheets.
export function analyticsCsv(rows: CsvRows) {
  return "\uFEFF" + rows.map(row => row.map(value => {
    const cell = String(value);
    const prefix = typeof value === "string" && /^(?:[\t\r\n]|\s*[=+@\-＝＋＠－])/.test(cell) ? "'" : "";
    return '"' + prefix + cell.replaceAll('"', '""') + '"';
  }).join(",")).join("\r\n") + "\r\n";
}
