const REQUIRED_TEXT_FIELDS = ['level', 'path', 'coverage', 'version', 'crs', 'source', 'license', 'checksum', 'mode'];
const PUBLISHABLE_PROVENANCE_FIELDS = ['source', 'version', 'crs', 'license', 'checksum'];
const PUBLISHED_MAP_PATH_PREFIX = '/maps/published/';
const PUBLISHED_MODE = 'published';
const PLACEHOLDER_METADATA_PATTERN = /(^|[^a-z0-9])(unverified|test|synthetic|fixture|placeholder|example|sample|mock)(?=$|[^a-z0-9])/i;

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

export function assertPublishedMapManifest(manifest) {
  if (!manifest?.listScopes) {
    throw new Error('Published map manifest is required');
  }

  for (const scope of manifest.listScopes()) {
    assertPublishedMapScope(scope);
  }
  return manifest;
}

export function assertPublishedMapScope(scope) {
  const scopeAdcode = String(scope?.scopeAdcode ?? 'unknown');
  if (scope?.publishable !== true) {
    throw new Error(`Production map scope ${scopeAdcode} is not publishable`);
  }
  if (scope.mode !== PUBLISHED_MODE) {
    throw new Error(`Production map scope ${scopeAdcode} must use published mode`);
  }
  if (typeof scope.path !== 'string' || !scope.path.startsWith(PUBLISHED_MAP_PATH_PREFIX)) {
    throw new Error(`Production map scope ${scopeAdcode} must use a published map path`);
  }
  getPublishedMapRelativePath(scope);

  const placeholderField = PUBLISHABLE_PROVENANCE_FIELDS.find((field) => (
    typeof scope[field] !== 'string'
      || !scope[field].trim()
      || PLACEHOLDER_METADATA_PATTERN.test(scope[field])
  ));
  if (placeholderField) {
    throw new Error(`Production map scope ${scopeAdcode} has placeholder provenance: ${placeholderField}`);
  }
  return scope;
}

export function getPublishedMapRelativePath(scope) {
  const scopeAdcode = String(scope?.scopeAdcode ?? 'unknown');
  if (typeof scope?.path !== 'string' || !scope.path.startsWith(PUBLISHED_MAP_PATH_PREFIX)) {
    throw new Error(`Production map scope ${scopeAdcode} must use a published map path`);
  }

  const rawRelativePath = scope.path.slice('/maps/'.length);
  let decodedSegments;
  try {
    decodedSegments = rawRelativePath.split('/').map((segment) => decodeURIComponent(segment));
  } catch {
    throw new Error(`Production map scope ${scopeAdcode} has a non-normalized published map path`);
  }
  if (
    !rawRelativePath
    || rawRelativePath.startsWith('/')
    || rawRelativePath.includes('\\')
    || decodedSegments.some((segment) => (
      !segment
      || segment === '.'
      || segment === '..'
      || segment.includes('/')
      || segment.includes('\\')
    ))
  ) {
    throw new Error(`Production map scope ${scopeAdcode} has a non-normalized published map path`);
  }

  return decodedSegments.join('/');
}

export function isPublishedMapScopeEligible(scope) {
  try {
    assertPublishedMapScope(scope);
    return true;
  } catch {
    return false;
  }
}

function normalizeAdcode(value, field) {
  if ((typeof value !== 'string' && (typeof value !== 'number' || !Number.isFinite(value))) || !String(value).trim()) {
    throw new Error(`invalid ${field}`);
  }
  return String(value);
}
