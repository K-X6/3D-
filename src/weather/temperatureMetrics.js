export const TEMPERATURE_BANDS = Object.freeze([
  { min: -Infinity, color: '#174a8b' },
  { min: -10, color: '#2878c8' },
  { min: 0, color: '#27b6c7' },
  { min: 10, color: '#43b66e' },
  { min: 20, color: '#d6bd35' },
  { min: 28, color: '#f08a24' },
  { min: 35, color: '#dd4b39' }
]);

export const MISSING_TEMPERATURE_COLOR = '#62717d';

export function roundTemperature(value) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value * 10) / 10 : null;
}

export function getTemperatureColor(value) {
  const temperature = roundTemperature(value);

  if (temperature === null) {
    return MISSING_TEMPERATURE_COLOR;
  }

  return TEMPERATURE_BANDS.reduce(
    (color, band) => (temperature >= band.min ? band.color : color),
    MISSING_TEMPERATURE_COLOR
  );
}

export function getRelativeTemperatureHeight(value, minimum, maximum) {
  const roundedValue = roundTemperature(value);
  const roundedMinimum = roundTemperature(minimum);
  const roundedMaximum = roundTemperature(maximum);

  if (roundedValue === null || roundedMinimum === null || roundedMaximum === null || roundedMaximum === roundedMinimum) {
    return 0;
  }

  return Math.min(0.65, Math.max(0, ((roundedValue - roundedMinimum) / (roundedMaximum - roundedMinimum)) * 0.65));
}

export function aggregateTemperature(records, totalSamples) {
  const totalCount = Number.isInteger(totalSamples) && totalSamples > 0 ? totalSamples : 0;
  const validRecords = (Array.isArray(records) ? records : []).filter(
    (record) => roundTemperature(record?.temperature) !== null
  );
  const validCount = validRecords.length;
  const freshCount = validRecords.filter((record) => record.freshness === 'fresh').length;
  const staleCount = validRecords.filter((record) => record.freshness === 'stale').length;
  const validTimes = validRecords
    .map((record) => ({ value: record.validAt, timestamp: Date.parse(record.validAt) }))
    .filter(({ timestamp }) => Number.isFinite(timestamp))
    .sort((left, right) => left.timestamp - right.timestamp);
  const temperature = validCount
    ? Math.round((validRecords.reduce((sum, record) => sum + record.temperature, 0) / validCount) * 10) / 10
    : null;

  return {
    status: validCount >= Math.ceil(totalCount / 2) && validCount > 0 ? 'available' : 'insufficient',
    validCount,
    totalCount,
    freshCount,
    staleCount,
    earliestValidAt: validTimes[0]?.value ?? null,
    latestValidAt: validTimes.at(-1)?.value ?? null,
    temperature
  };
}

export function summarizeVisibleRegions(regions) {
  const visibleRegions = (Array.isArray(regions) ? regions : []).filter(
    (region) => region.status !== 'insufficient' && roundTemperature(region.temperature) !== null
  );
  const ranked = [...visibleRegions].sort(
    (left, right) =>
      roundTemperature(right.temperature) - roundTemperature(left.temperature) ||
      String(left.adcode).localeCompare(String(right.adcode))
  );
  const temperature = ranked.length
    ? Math.round((ranked.reduce((sum, region) => sum + region.temperature, 0) / ranked.length) * 10) / 10
    : null;

  return {
    temperature,
    hottest: ranked[0] ?? null,
    coldest: ranked.at(-1) ?? null,
    ranked
  };
}
