export const DEFAULT_BANDS = [
  { name: 'Gen Z', minYear: 1997, maxYear: null },
  { name: 'Millennials', minYear: 1981, maxYear: 1996 },
  { name: 'Gen X', minYear: 1965, maxYear: 1980 },
  { name: 'Boomers', minYear: 1946, maxYear: 1964 },
];

function integer(env, name, fallback, min, max) {
  const value = Number(env[name] ?? fallback);
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(`${name} must be an integer between ${min} and ${max}`);
  return value;
}
export function ingestionConfig(env = process.env) {
  const bands = env.GENERATION_BANDS_JSON ? JSON.parse(env.GENERATION_BANDS_JSON) : structuredClone(DEFAULT_BANDS);
  if (!Array.isArray(bands) || !bands.length || bands.length > 20 || bands.some(b =>
    typeof b.name !== 'string' || !b.name.trim() || b.name.trim() !== b.name || b.name.length > 60 || ['unknown', 'overall'].includes(b.name.toLowerCase())
    || !Number.isInteger(b.minYear) || b.minYear < 1800
    || (b.maxYear !== null && (!Number.isInteger(b.maxYear) || b.maxYear < b.minYear)))
    || new Set(bands.map(b => b.name)).size !== bands.length
    || bands.some((b, i) => bands.some((other, j) => i !== j && b.minYear <= (other.maxYear ?? Infinity) && other.minYear <= (b.maxYear ?? Infinity)))) {
    throw new Error('GENERATION_BANDS_JSON must contain unique, non-overlapping birth-year bands');
  }
  return {
    maxFileBytes: integer(env, 'CSV_MAX_FILE_BYTES', 10 * 1024 * 1024, 1024, 50 * 1024 * 1024),
    maxRows: integer(env, 'CSV_MAX_ROWS', 10000, 1, 100000),
    maxColumns: integer(env, 'CSV_MAX_COLUMNS', 100, 2, 200),
    maxCellChars: integer(env, 'CSV_MAX_CELL_CHARS', 10000, 100, 50000),
    lowSampleThreshold: integer(env, 'LOW_SAMPLE_THRESHOLD', 10, 1, 10000),
    generationBands: bands,
  };
}
