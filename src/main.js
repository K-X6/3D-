import './styles.css';
import { districts, flowRoutes, timeSlots } from './data/cityData.js';
import { CityScene } from './scene/CityScene.js';

const app = document.querySelector('#app');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

app.innerHTML = `
  <main class="app-shell">
    <section class="scene-host" aria-label="3D 城市热力可视化"></section>
  </main>
`;

const sceneHost = app.querySelector('.scene-host');

new CityScene({
  container: sceneHost,
  districts,
  flowRoutes,
  timeId: timeSlots[0].id,
  reducedMotion,
  onSelect: () => {}
});
