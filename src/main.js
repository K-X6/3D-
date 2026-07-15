import './styles.css';
import { districts, flowRoutes, timeSlots } from './data/cityData.js';
import { CityScene } from './scene/CityScene.js';
import { renderDashboard } from './ui/dashboard.js';

const app = document.querySelector('#app');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const state = {
  timeId: timeSlots[0].id,
  selectedDistrictId: null
};

app.innerHTML = `
  <main class="app-shell">
    <section class="scene-host" aria-label="3D 城市热力可视化"></section>
    <section class="dashboard-layer" aria-label="城市数据仪表盘"></section>
  </main>
`;

const sceneHost = app.querySelector('.scene-host');
const dashboardLayer = app.querySelector('.dashboard-layer');

const cityScene = new CityScene({
  container: sceneHost,
  districts,
  flowRoutes,
  timeId: state.timeId,
  reducedMotion,
  onSelect: (districtId) => {
    state.selectedDistrictId = districtId;
    render();
  }
});

window.__citySceneDebug = Object.freeze({
  reducedMotion: cityScene.reducedMotion,
  getFlowOpacities: () => cityScene.getFlowOpacities(),
  getDistrictScreenPoint: (districtId) => cityScene.getDistrictScreenPoint(districtId)
});

function selectDistrict(districtId) {
  state.selectedDistrictId = districtId;
  cityScene.selectDistrict(districtId);
  render();
}

function render() {
  renderDashboard({
    root: dashboardLayer,
    districts,
    timeSlots,
    timeId: state.timeId,
    selectedDistrictId: state.selectedDistrictId,
    onTimeChange: (timeId) => {
      state.timeId = timeId;
      cityScene.updateTime(timeId);
      render();
    },
    onSelectDistrict: selectDistrict,
    onResetCamera: () => cityScene.resetCamera()
  });
}

render();
