import { mapManifestFixture } from './fixtures/mapManifestFixture.js';
import { createMapManifest } from '../map/mapManifest.js';

export const localPrototypeMapManifest = createMapManifest(
  mapManifestFixture.listScopes().map((scope) => ({
    ...scope,
    source: 'unverified-local-file',
    license: 'unverified',
    checksum: `unverified:${scope.scopeAdcode}`,
    publishable: false,
    mode: 'local-only'
  }))
);
