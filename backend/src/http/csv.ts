export type CsvCell = string | number | null;

/** Spreadsheet apps run a cell that starts with one of these as a formula (CSV injection). */
const FORMULA_TRIGGERS = /^[=+\-@\t\r]/;

function escapeCell(cell: CsvCell): string {
  if (cell === null) return '';
  // Numbers are written as they are, so a refund such as -1499.00 stays a negative number.
  if (typeof cell === 'number') return String(cell);
  // Text can come from users (a customer's name), so it is never left to start a formula.
  const text = FORMULA_TRIGGERS.test(cell) ? `'${cell}` : cell;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/**
 * Builds an RFC 4180 CSV document (CRLF line endings, quoted where needed).
 * It starts with a UTF-8 byte order mark so Excel reads names in any script correctly.
 */
export function toCsv(header: readonly string[], rows: readonly (readonly CsvCell[])[]): string {
  const lines = [header, ...rows].map((row) => row.map(escapeCell).join(','));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
