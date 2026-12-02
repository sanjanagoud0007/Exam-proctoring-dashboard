/**
 * RFC 4180 CSV serializer with spreadsheet formula-injection protection.
 * Prefixes cells beginning with =, +, -, @, tab, or CR with a single quote.
 */

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function escapeCsvCell(value) {
  if (value === null || value === undefined) return "";
  let str = String(value);

  if (FORMULA_PREFIX.test(str)) {
    str = `'${str}`;
  }

  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }

  return str;
}

export function toCsv(headers, rows) {
  const headerLine = headers.map(escapeCsvCell).join(",");
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(","));
  return [headerLine, ...dataLines].join("\r\n");
}
