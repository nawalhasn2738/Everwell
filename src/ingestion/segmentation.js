const normalize = value => String(value ?? '').normalize('NFC').trim();

export function segmentAge(ageValue, birthYearValue, referenceYear, bands) {
  const age = normalize(ageValue);
  const birthYear = normalize(birthYearValue);
  let youngest, oldest, year = null;
  if (age) {
    if (/^\d{1,3}$/.test(age)) youngest = oldest = Number(age);
    else {
      const range = age.match(/^(\d{1,3})\s*[-–]\s*(\d{1,3})$/);
      const plus = age.match(/^(\d{1,3})\s*\+$/);
      if (range) { youngest = Number(range[1]); oldest = Number(range[2]); }
      else if (plus) { youngest = Number(plus[1]); oldest = 120; }
      else return { error: 'Age must be an integer, an inclusive range (25-34), or an open range (65+).' };
    }
    if (youngest < 0 || oldest > 120 || youngest > oldest) return { error: 'Age must be between 0 and 120 with a correctly ordered range.' };
  }
  if (birthYear) {
    if (!/^\d{4}$/.test(birthYear) || Number(birthYear) > referenceYear || Number(birthYear) < referenceYear - 120) {
      return { error: `Birth year must be an integer between ${referenceYear - 120} and ${referenceYear}.` };
    }
    year = Number(birthYear);
    const derivedAge = referenceYear - year;
    if (age && (derivedAge < youngest || derivedAge > oldest)) return { error: 'Age and birth year conflict for the survey reference year.' };
  }
  const generationForYear = y => bands.find(b => y >= b.minYear && y <= (b.maxYear ?? Infinity))?.name || 'Unknown';
  if (year !== null) {
    const generation = generationForYear(year);
    return { age: referenceYear - year, birthYear: year, generation, ...(generation === 'Unknown' ? { warning: 'AMBIGUOUS_OR_UNSUPPORTED_AGE' } : {}) };
  }
  if (!age) return { age: null, birthYear: null, generation: 'Unknown', warning: 'MISSING_AGE' };
  const years = Array.from({ length: oldest - youngest + 1 }, (_, i) => referenceYear - youngest - i);
  const groups = new Set(years.map(generationForYear));
  const generation = groups.size === 1 ? [...groups][0] : 'Unknown';
  return {
    age: youngest === oldest ? youngest : null,
    birthYear: youngest === oldest ? referenceYear - youngest : null,
    generation,
    ...(generation === 'Unknown' ? { warning: 'AMBIGUOUS_OR_UNSUPPORTED_AGE' } : {}),
  };
}
