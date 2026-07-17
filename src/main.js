import './styles.css';
import { createTemperatureMapApp } from './app/createTemperatureMapApp.js';
import { createAdministrativeTree } from './admin/administrativeTree.js';
import { administrativeFixture } from './data/fixtures/administrativeFixture.js';
import { mapFixtures } from './data/fixtures/mapFixtures.js';
import { mapManifestFixture } from './data/fixtures/mapManifestFixture.js';
import { weatherFixtureByAdcode } from './data/fixtures/weatherFixture.js';
import { localPrototypeMapManifest } from './data/localPrototypeMapManifest.js';
import { createMapRepository } from './map/mapRepository.js';
import { ThreeMapRenderer } from './map/ThreeMapRenderer.js';

const root = document.querySelector('#app');
const tree = createAdministrativeTree(administrativeFixture);
const fixtureMode = import.meta.env.DEV
  && new URLSearchParams(window.location.search).get('fixtures') === '1';
const mapRepository = createMapRepository({
  fixtures: mapFixtures,
  manifest: fixtureMode ? mapManifestFixture : localPrototypeMapManifest,
  allowFixtureFallback: fixtureMode
});

const app = createTemperatureMapApp({
  root,
  tree,
  weatherByAdcode: weatherFixtureByAdcode,
  mapRepository,
  rendererFactory: (options) => new ThreeMapRenderer(options)
});

app.ready.catch((error) => {
  console.error('Temperature map startup failed', error);
});

window.__temperatureMapDebug = Object.freeze({
  getState: () => app.getDebugState()
});
