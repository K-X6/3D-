import { mapFixtures } from './fixtures/mapFixtures.js';
import { mapManifestFixture } from './fixtures/mapManifestFixture.js';
import { localPrototypeMapManifest } from './localPrototypeMapManifest.js';

const fixtureMode = new URLSearchParams(window.location.search).get('fixtures') === '1';

export const mapRuntime = Object.freeze({
  fixtures: fixtureMode ? mapFixtures : {},
  manifest: fixtureMode ? mapManifestFixture : localPrototypeMapManifest,
  allowFixtureFallback: fixtureMode
});
