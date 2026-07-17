import './styles.css';
import { createTemperatureMapApp } from './app/createTemperatureMapApp.js';
import { createAdministrativeTree } from './admin/administrativeTree.js';
import { administrativeFixture } from './data/fixtures/administrativeFixture.js';
import { mapFixtures } from './data/fixtures/mapFixtures.js';
import { weatherFixtureByAdcode } from './data/fixtures/weatherFixture.js';
import { createMapRepository } from './map/mapRepository.js';
import { ThreeMapRenderer } from './map/ThreeMapRenderer.js';

const root = document.querySelector('#app');
const tree = createAdministrativeTree(administrativeFixture);
const mapRepository = createMapRepository({ fixtures: mapFixtures });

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
