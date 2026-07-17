const REQUIRED_TEXT_FIELDS = ['level', 'path', 'coverage', 'version', 'crs', 'source', 'license', 'checksum', 'mode'];

export function createMapManifest(entries) {
  const scopes = new Map();

  for (const sourceEntry of entries) {
    const scopeAdcode = String(sourceEntry.scopeAdcode);
    if (scopes.has(scopeAdcode)) throw new Error(`duplicate scope: ${scopeAdcode}`);

    const expectedChildAdcodes = sourceEntry.expectedChildAdcodes.map(String);
    if (new Set(expectedChildAdcodes).size !== expectedChildAdcodes.length) {
      throw new Error(`duplicate child in scope: ${scopeAdcode}`);
    }
    for (const field of REQUIRED_TEXT_FIELDS) {
      if (typeof sourceEntry[field] !== 'string') throw new Error(`invalid ${field}: ${scopeAdcode}`);
    }
    if (sourceEntry.publishable && !sourceEntry.license.trim()) {
      throw new Error(`publishable scope requires license: ${scopeAdcode}`);
    }
    if (sourceEntry.publishable && !sourceEntry.checksum.trim()) {
      throw new Error(`publishable scope requires checksum: ${scopeAdcode}`);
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
