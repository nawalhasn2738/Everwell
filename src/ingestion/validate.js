import { segmentAge } from './segmentation.js';
import { computeStatistics } from './statistics.js';

export const MAPPING_FIELDS = ['respondent_id', 'age', 'birth_year', 'region', 'rating', 'likes', 'dislikes', 'text'];
const clean = value => String(value ?? '').replace(/\r\n?/g, '\n').normalize('NFC').trim();
const injectionPattern = /ignore\s+(all\s+)?(previous|prior|above)\s+instructions|system\s*prompt|<\/?\s*(system|script)\b|\[INST\]|you are now|reveal\s+(secrets|credentials)/i;

export function validateDataset(csv, inputMapping, settings) {
  const errors = [], warnings = [];
  let errorCount = 0, warningCount = 0;
  const issue = (severity, row, field, code, message) => {
    const list = severity === 'error' ? errors : warnings;
    if (severity === 'error') errorCount++; else warningCount++;
    if (list.length < 100) list.push({ row, field, code, message });
  };
  const mapping = Object.fromEntries(MAPPING_FIELDS.filter(f => typeof inputMapping?.[f] === 'string' && inputMapping[f]).map(f => [f, inputMapping[f]]));
  for (const [field, header] of Object.entries(mapping)) if (!csv.headers.includes(header)) issue('error', null, field, 'UNKNOWN_COLUMN', 'Mapped column does not exist.');
  if (!mapping.respondent_id) issue('error', null, 'respondent_id', 'MISSING_MAPPING', 'Map a respondent ID column.');
  if (!['text', 'likes', 'dislikes'].some(f => mapping[f])) issue('error', null, 'text', 'MISSING_MAPPING', 'Map at least one text, likes or dislikes column.');
  if (new Set(Object.values(mapping)).size !== Object.values(mapping).length) issue('error', null, null, 'REUSED_COLUMN', 'A column can map to only one field.');
  const cleaned = [], seen = new Map();
  let duplicateRows = 0;
  if (!errorCount) {
    for (const [index, cells] of csv.rows.entries()) {
      const row = index + 2;
      const source = Object.fromEntries(csv.headers.map((h, i) => [h, cells[i]]));
      const values = Object.fromEntries(MAPPING_FIELDS.map(f => [f, mapping[f] ? clean(source[mapping[f]]) : '']));
      const startErrors = errorCount;
      if (!values.respondent_id || values.respondent_id.length > 200) issue('error', row, 'respondent_id', 'INVALID_RESPONDENT_ID', 'Respondent ID is required and must be at most 200 characters.');
      if (![values.text, values.likes, values.dislikes].some(Boolean)) issue('error', row, 'text', 'MISSING_RESPONSE', 'At least one response text field must be non-empty.');
      const segmentation = segmentAge(values.age, values.birth_year, settings.referenceYear, settings.generationBands);
      if (segmentation.error) issue('error', row, 'age', 'INVALID_AGE', segmentation.error);
      else if (segmentation.warning) issue('warning', row, 'age', segmentation.warning, 'Assigned to Unknown; no demographic inference was made.');
      let rating = null;
      if (values.rating) {
        if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(values.rating) || !Number.isFinite(Number(values.rating))) issue('error', row, 'rating', 'INVALID_RATING', 'Rating must be a finite decimal number or blank.');
        else rating = Number(values.rating);
      } else if (mapping.rating) issue('warning', row, 'rating', 'MISSING_RATING', 'Missing rating is stored as null, not zero.');
      if (!values.region) issue('warning', row, 'region', 'MISSING_REGION', 'Missing region is assigned Unknown.');
      if (values.region.length > 200) issue('error', row, 'region', 'INVALID_REGION', 'Region must be at most 200 characters.');
      const suspicious = [values.text, values.likes, values.dislikes].some(v => injectionPattern.test(v));
      if (suspicious) issue('warning', row, 'text', 'UNTRUSTED_INSTRUCTIONS', 'Instruction-like text retained as untrusted survey data. It is never executed.');
      const fingerprint = JSON.stringify(values);
      const previous = seen.get(values.respondent_id);
      if (previous) {
        duplicateRows++;
        if (previous.fingerprint === fingerprint) issue('warning', row, 'respondent_id', 'EXACT_DUPLICATE', `Duplicate of record ${previous.row}; later copy removed.`);
        else issue('error', row, 'respondent_id', 'CONFLICTING_DUPLICATE', `Respondent ID conflicts with record ${previous.row}; correct the source CSV.`);
        continue;
      }
      seen.set(values.respondent_id, { fingerprint, row });
      if (startErrors === errorCount) cleaned.push({
        sourceRow: row, respondentId: values.respondent_id,
        age: segmentation.age, birthYear: segmentation.birthYear, generation: segmentation.generation,
        region: values.region || 'Unknown', rating, likes: values.likes, dislikes: values.dislikes,
        text: [values.text, values.likes, values.dislikes].filter(Boolean).join('\n'),
        untrustedInstructions: suspicious, rawValues: source,
      });
    }
  }
  if (!cleaned.length && !errorCount) issue('error', null, null, 'NO_VALID_RESPONSES', 'Dataset contains no responses.');
  const valid = errorCount === 0;
  const report = {
    valid, inputRows: csv.rows.length, acceptedRows: valid ? cleaned.length : 0,
    duplicateRows, errorCount, warningCount, errors, warnings,
    issuesTruncated: errorCount > errors.length || warningCount > warnings.length,
  };
  return { mapping, report, responses: valid ? cleaned : [], statistics: valid ? computeStatistics(cleaned, settings, csv.rows.length, duplicateRows) : null };
}
