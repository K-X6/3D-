import { assertScopeMatchesManifest, MapValidationError } from './mapRepository.js';

const PUBLISHED_MAP_PATH_PREFIX = '/maps/published/';
const PUBLISHED_MODE = 'published';
const PUBLICATION_METADATA_FIELDS = ['source', 'license', 'version', 'crs', 'checksum'];
const PLACEHOLDER_METADATA_PATTERN = /(^|[^a-z0-9])(unverified|test|synthetic|fixture|placeholder|example|sample|mock)(?=$|[^a-z0-9])/i;

export async function auditMapPackage({ manifest, loadGeoJson }) {
  const issues = [];
  const scopes = manifest.listScopes();

  for (const scope of scopes) {
    if (!scope.publishable) {
      issues.push({ scopeAdcode: scope.scopeAdcode, code: 'not-publishable' });
    }
    if (!isApprovedPublication(scope)) {
      issues.push({ scopeAdcode: scope.scopeAdcode, code: 'unapproved-publication' });
    }

    let geoJson;
    try {
      geoJson = await loadGeoJson(scope);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      issues.push({ scopeAdcode: scope.scopeAdcode, code: 'load-failed', message });
      continue;
    }

    if (!geoJson) {
      issues.push({ scopeAdcode: scope.scopeAdcode, code: 'missing-file' });
      continue;
    }

    try {
      assertScopeMatchesManifest(geoJson, scope);
    } catch (error) {
      const message = error instanceof MapValidationError ? error.message : String(error);
      issues.push({ scopeAdcode: scope.scopeAdcode, code: 'invalid-map', message });
    }
  }

  return Object.freeze({
    ok: issues.length === 0,
    issues: Object.freeze(issues),
    checkedScopes: scopes.length
  });
}

function isApprovedPublication(scope) {
  return scope.publishable
    && scope.mode === PUBLISHED_MODE
    && scope.path.startsWith(PUBLISHED_MAP_PATH_PREFIX)
    && PUBLICATION_METADATA_FIELDS.every(
      (field) => !PLACEHOLDER_METADATA_PATTERN.test(scope[field])
    );
}
