import { assertScopeMatchesManifest, MapValidationError } from './mapRepository.js';
import { isPublishedMapScopeEligible } from './mapManifest.js';

export async function auditMapPackage({ manifest, loadGeoJson }) {
  const issues = [];
  const scopes = manifest.listScopes();

  for (const scope of scopes) {
    if (!scope.publishable) {
      issues.push({ scopeAdcode: scope.scopeAdcode, code: 'not-publishable' });
    }
    if (!isPublishedMapScopeEligible(scope)) {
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
