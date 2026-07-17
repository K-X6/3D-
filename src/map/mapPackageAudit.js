import { assertScopeMatchesManifest, MapValidationError } from './mapRepository.js';

export async function auditMapPackage({ manifest, loadGeoJson }) {
  const issues = [];
  const scopes = manifest.listScopes();

  for (const scope of scopes) {
    if (!scope.publishable) {
      issues.push({ scopeAdcode: scope.scopeAdcode, code: 'not-publishable' });
    }

    const geoJson = await loadGeoJson(scope);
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
