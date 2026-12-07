import { parse } from 'csv-parse/sync';
import { domainError } from '../security/errors.js';

export function ingestionError(message, status = 400) { return domainError(message, { status }); }

export function readCsv(buffer, settings) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) throw ingestionError('EMPTY_FILE: Choose a non-empty CSV file.');
  if (buffer.length > settings.maxFileBytes) throw ingestionError(`FILE_TOO_LARGE: Maximum upload size is ${settings.maxFileBytes} bytes.`, 413);
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(buffer); }
  catch { throw ingestionError('INVALID_ENCODING: Save the CSV as UTF-8 (BOM is optional). UTF-16 and legacy encodings are not accepted.'); }
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(text)) throw ingestionError('BINARY_OR_CONTROL_DATA: CSV contains unsupported control characters.');
  let records;
  try {
    records = parse(text, {
      bom: true, skip_empty_lines: true, relax_column_count: false,
      max_record_size: Math.min(settings.maxFileBytes, settings.maxCellChars * settings.maxColumns + settings.maxColumns),
      to: settings.maxRows + 2,
    });
  } catch (error) {
    throw ingestionError(`MALFORMED_CSV: Check quoting and column counts near line ${error.lines || 1}.`);
  }
  if (records.length < 2) throw ingestionError('NO_RESPONSES: CSV requires a header and at least one data record.');
  if (records.length - 1 > settings.maxRows) throw ingestionError(`TOO_MANY_ROWS: Maximum ${settings.maxRows} data records.`, 413);
  const headers = records[0].map(h => h.normalize('NFC').trim());
  if (headers.length > settings.maxColumns) throw ingestionError(`TOO_MANY_COLUMNS: Maximum ${settings.maxColumns} columns.`);
  if (headers.some(h => !h || h.length > 200)) throw ingestionError('INVALID_HEADERS: Headers must be non-empty and at most 200 characters.');
  if (new Set(headers).size !== headers.length) throw ingestionError('DUPLICATE_HEADERS: Header names must be unique after trimming.');
  for (const [index, cells] of records.slice(1).entries()) {
    if (cells.some(cell => cell.length > settings.maxCellChars)) throw ingestionError(`CELL_TOO_LONG: Record ${index + 2} exceeds ${settings.maxCellChars} characters per cell.`);
  }
  return { headers, rows: records.slice(1) };
}
