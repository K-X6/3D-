const NUMERIC_FIELDS = ['temperature', 'feelsLike', 'high', 'low', 'humidity'];
const TEXT_FIELDS = ['condition', 'windDirection', 'windLevel', 'observedAt', 'source'];
const VALID_STATUSES = new Set(['available', 'stale', 'missing', 'error']);

export function normalizeWeatherSnapshot(record) {
  const snapshot = { adcode: String(record.adcode) };

  for (const field of NUMERIC_FIELDS) {
    snapshot[field] = Number.isFinite(record[field]) ? record[field] : null;
  }

  for (const field of TEXT_FIELDS) {
    snapshot[field] = typeof record[field] === 'string' && record[field].trim()
      ? record[field].trim()
      : null;
  }

  const inferredStatus = snapshot.temperature === null ? 'missing' : 'available';
  snapshot.status = VALID_STATUSES.has(record.status) ? record.status : inferredStatus;
  snapshot.freshness = record.freshness ?? 'fresh';
  snapshot.validAt = record.validAt ?? snapshot.observedAt;
  snapshot.fetchedAt = record.fetchedAt ?? snapshot.observedAt;

  return Object.freeze(snapshot);
}
