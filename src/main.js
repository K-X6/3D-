import './styles.css';
import { districts, flowRoutes, timeSlots } from './data/cityData.js';
import { CityScene } from './scene/CityScene.js';
import { getNextDistrictId } from './state/metrics.js';
import { renderDashboard } from './ui/dashboard.js';

const app = document.querySelector('#app');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const state = {
  timeId: timeSlots[0].id,
  selectedDistrictId: null,
  autoCruise: false
};
let cruiseTimer = null;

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
  },
  onFrame: () => syncDistrictLabels(),
  onUserCameraInteraction: () => {
    if (state.autoCruise) {
      setAutoCruise(false);
    }
  }
});

window.__citySceneDebug = Object.freeze({
  reducedMotion: cityScene.reducedMotion,
  getSelectedDistrictId: () => state.selectedDistrictId,
  isAutoCruiseEnabled: () => state.autoCruise,
  getFlowOpacities: () => cityScene.getFlowOpacities(),
  getDistrictScreenPoint: (districtId) => cityScene.getDistrictScreenPoint(districtId),
  getSceneDiagnostics: () => cityScene.getSceneDiagnostics()
});

function getNextCruiseDistrictName() {
  const currentDistrictId = state.selectedDistrictId ?? districts[0].id;
  const nextDistrictId = getNextDistrictId(districts, currentDistrictId, 1);
  return districts.find((district) => district.id === nextDistrictId)?.name ?? null;
}

function selectDistrict(districtId, options = {}) {
  state.selectedDistrictId = districtId;
  cityScene.selectDistrict(districtId);
  if (options.focus !== false) {
    cityScene.focusDistrict(districtId);
  }
  render();
}

function setAutoCruise(enabled) {
  if (state.autoCruise === enabled && !cruiseTimer) {
    return;
  }

  state.autoCruise = enabled;
  if (cruiseTimer) {
    clearInterval(cruiseTimer);
    cruiseTimer = null;
  }

  if (enabled) {
    const advance = () => {
      const currentDistrictId = state.selectedDistrictId ?? districts[0].id;
      selectDistrict(getNextDistrictId(districts, currentDistrictId, 1));
    };
    advance();
    cruiseTimer = window.setInterval(advance, 3200);
  }

  render();
}

function syncDistrictLabels() {
  districts.forEach((district) => {
    const label = dashboardLayer.querySelector(`[data-label-district="${district.id}"]`);
    if (!label) {
      return;
    }
    const point = cityScene.getDistrictScreenPoint(district.id);
    if (!point) {
      label.hidden = true;
      return;
    }
    label.hidden = false;
    label.style.left = `${point.x}px`;
    label.style.top = `${point.y}px`;
  });
}

function render() {
  renderDashboard({
    root: dashboardLayer,
    districts,
    timeSlots,
    timeId: state.timeId,
    selectedDistrictId: state.selectedDistrictId,
    autoCruise: state.autoCruise,
    nextCruiseDistrictName: state.autoCruise ? getNextCruiseDistrictName() : null,
    onTimeChange: (timeId) => {
      state.timeId = timeId;
      cityScene.updateTime(timeId);
      render();
    },
    onSelectDistrict: selectDistrict,
    onResetCamera: () => {
      setAutoCruise(false);
      cityScene.resetCamera();
    },
    onToggleCruise: () => setAutoCruise(!state.autoCruise)
  });
  syncDistrictLabels();
}

render();
app.dataset.appReady = 'true';
