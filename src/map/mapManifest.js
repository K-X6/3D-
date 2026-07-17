const REQUIRED_TEXT_FIELDS = ['level', 'path', 'coverage', 'version', 'crs', 'source', 'license', 'checksum', 'mode'];
const PUBLISHABLE_PROVENANCE_FIELDS = ['source', 'version', 'crs', 'license', 'checksum'];

export function createMapManifest(entries) {
  if (!Array.isArray(entries)) {
    throw new Error('map manifest entries must be an array');
  }

  const scopes = new Map();

  for (const sourceEntry of entries) {
    if (!sourceEntry || typeof sourceEntry !== 'object' || Array.isArray(sourceEntry)) {
      throw new Error('invalid map manifest entry');
    }

    const scopeAdcode = normalizeAdcode(sourceEntry.scopeAdcode, 'scopeAdcode');
    if (scopes.has(scopeAdcode)) throw new Error(`duplicate scope: ${scopeAdcode}`);

    if (!Array.isArray(sourceEntry.expectedChildAdcodes)) {
      throw new Error(`invalid expectedChildAdcodes: ${scopeAdcode}`);
    }
    const expectedChildAdcodes = sourceEntry.expectedChildAdcodes
      .map((adcode) => normalizeAdcode(adcode, 'expected child adcode'));
    if (new Set(expectedChildAdcodes).size !== expectedChildAdcodes.length) {
      throw new Error(`duplicate child in scope: ${scopeAdcode}`);
    }
    if (sourceEntry.parentAdcode !== null) {
      normalizeAdcode(sourceEntry.parentAdcode, 'parentAdcode');
    }
    if (typeof sourceEntry.publishable !== 'boolean') {
      throw new Error(`invalid publishable: ${scopeAdcode}`);
    }
    for (const field of REQUIRED_TEXT_FIELDS) {
      if (typeof sourceEntry[field] !== 'string') throw new Error(`invalid ${field}: ${scopeAdcode}`);
    }
    if (sourceEntry.publishable) {
      for (const field of PUBLISHABLE_PROVENANCE_FIELDS) {
        if (!sourceEntry[field].trim()) {
          throw new Error(`publishable scope requires ${field}: ${scopeAdcode}`);
        }
      }
    }
    if (sourceEntry.publishable && sourceEntry.coverage !== 'exact') {
      throw new Error(`publishable scope requires exact coverage: ${scopeAdcode}`);
    }
    if (!['exact', 'subset'].includes(sourceEntry.coverage)) {
      throw new Error(`invalid coverage: ${scopeAdcode}`);
    }

    scopes.set(scopeAdcode, Object.freeze({
      ...sourceEntry,
      scopeAdcode,
      parentAdcode: sourceEntry.parentAdcode === null ? null : String(sourceEntry.parentAdcode),
      expectedChildAdcodes: Object.freeze(expectedChildAdcodes)
    }));
  }

  return Object.freeze({
    getScope: (adcode) => scopes.get(String(adcode)),
    listScopes: () => Object.freeze([...scopes.values()])
  });
}

function normalizeAdcode(value, field) {
  if ((typeof value !== 'string' && (typeof value !== 'number' || !Number.isFinite(value))) || !String(value).trim()) {
    throw new Error(`invalid ${field}`);
  }
  return String(value);
}
