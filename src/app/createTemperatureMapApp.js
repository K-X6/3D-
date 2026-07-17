import { renderDashboard } from '../ui/mapDashboard.js';
import { createInitialMapState, reduceMapState } from '../state/mapState.js';
import {
  aggregateTemperature,
  getTemperatureColor,
  summarizeVisibleRegions
} from '../weather/temperatureMetrics.js';

const ROOT_ADCODE = '100000';
const CRUISE_INTERVAL_MS = 3000;
const AGGREGATE_REGION_TYPES = new Set([
  'province',
  'autonomous-region',
  'municipality',
  'special-region',
  'special-administrative-region'
]);

export function createTemperatureMapApp({
  root,
  tree,
  weatherByAdcode,
  mapRepository,
  rendererFactory,
  startupFailureMessage = '中国温度地图启动失败，请重试当前操作。'
}) {
  if (!root) throw new Error('Temperature map root is required');

  delete root.dataset.appReady;
  root.innerHTML = `
    <main class="app-shell">
      <section class="scene-host" aria-label="行政区温度地图"></section>
      <section class="dashboard-layer" aria-label="温度地图仪表盘"></section>
    </main>
  `;

  const sceneHost = root.querySelector('.scene-host');
  const dashboardRoot = root.querySelector('.dashboard-layer');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let state = createInitialMapState();
  let currentScope = null;
  let activeNavigation = null;
  let failedNavigation = null;
  let cruiseTimer = null;
  let cruiseQueue = [];
  let cruiseIndex = 0;
  let destroyed = false;
  let searchOpen = false;
  let searchQuery = '';
  let searchResults = [];
  let detailsOpen = true;
  let announcement = '正在加载全国地图。';
  let readySettled = false;
  let resolveReady;
  let rejectReady;
  const ready = new Promise((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });

  const renderer = rendererFactory({
    container: sceneHost,
    reducedMotion,
    onSelect: (adcode) => handleIntent({ type: 'SELECT', adcode }),
    onCameraInteraction: () => {
      stopCruise();
      announcement = '已暂停巡游，正在手动查看地图。';
      render();
    }
  });

  render();
  void navigate({
    targetPath: [ROOT_ADCODE],
    operation: 'startup',
    announcementText: '正在加载全国地图。',
    startup: true,
    rejectOnFailure: true
  }).catch((error) => {
    if (readySettled) return;
    readySettled = true;
    rejectReady(error);
  });

  return Object.freeze({
    ready,
    destroy,
    getDebugState
  });

  function dispatch(action) {
    state = reduceMapState(state, action);
  }

  function render() {
    if (destroyed) return;
    const regions = currentScope?.regions ?? [];
    const summary = currentScope?.summary ?? summarizeVisibleRegions([]);
    const totalSamples = regions.reduce((total, region) => total + region.totalCount, 0);
    const validSamples = regions.reduce((total, region) => total + region.validCount, 0);
    const pendingAdcode = state.pendingPath?.at(-1);

    renderDashboard({
      root: dashboardRoot,
      model: {
        regions,
        summary,
        selectedAdcode: state.selectedAdcode,
        committedPath: state.committedPath,
        pathNodes: state.committedPath.map((adcode) => tree.getNode(adcode)).filter(Boolean),
        pendingScopeName: tree.getNode(pendingAdcode)?.name ?? '',
        loading: Boolean(state.pendingPath),
        error: state.error,
        provenance: currentScope?.provenance ?? null,
        detailWeather: regions.find((region) => region.adcode === state.selectedAdcode)?.weather ?? null,
        coveragePercent: totalSamples ? Math.round((validSamples / totalSamples) * 100) : 0,
        cruiseEnabled: state.cruiseEnabled,
        reducedMotion,
        searchOpen,
        searchQuery,
        searchResults,
        detailsOpen,
        announcement
      },
      onIntent: handleIntent
    });
  }

  function handleIntent(intent) {
    if (destroyed) return undefined;

    switch (intent.type) {
      case 'SELECT':
        stopCruise();
        return selectRegion(intent.adcode, { announce: true });

      case 'DRILL_DOWN': {
        stopCruise();
        if (state.selectedAdcode !== String(intent.adcode) || !tree.canDrillDown(intent.adcode)) {
          return undefined;
        }
        const targetPath = tree.getPath(intent.adcode).map((node) => node.adcode);
        return navigate({
          targetPath,
          operation: 'drill-down',
          navigationAction: { type: 'DRILL_DOWN', adcode: intent.adcode },
          focusReturnTarget: { type: 'drill', adcode: intent.adcode, targetPath },
          failureFocusTarget: { type: 'retry' },
          announcementText: `正在进入${tree.getNode(intent.adcode)?.name ?? '目标地区'}。`
        });
      }

      case 'BACK': {
        stopCruise();
        if (state.committedPath.length <= 1) return undefined;
        const targetPath = state.committedPath.slice(0, -1);
        return navigate({
          targetPath,
          operation: 'back',
          focusReturnTarget: { type: 'back' },
          announcementText: `正在返回${tree.getNode(targetPath.at(-1))?.name ?? '上级地区'}。`
        });
      }

      case 'BREADCRUMB':
        stopCruise();
        return navigate({
          targetPath: intent.targetPath,
          operation: 'breadcrumb',
          focusReturnTarget: { type: 'breadcrumb', targetPath: intent.targetPath },
          announcementText: `正在返回${tree.getNode(intent.targetPath.at(-1))?.name ?? '所选层级'}。`
        });

      case 'RESET_VIEW':
        stopCruise();
        renderer.resetView();
        announcement = '地图视角已重置。';
        render();
        return undefined;

      case 'SEARCH_TOGGLE':
        stopCruise();
        searchOpen = !searchOpen;
        if (!searchOpen) {
          searchQuery = '';
          searchResults = [];
        }
        announcement = searchOpen ? '地区搜索已打开。' : '地区搜索已关闭。';
        render();
        return undefined;

      case 'SEARCH_CLOSE':
        stopCruise();
        searchOpen = false;
        searchQuery = '';
        searchResults = [];
        announcement = '地区搜索已关闭。';
        render();
        return undefined;

      case 'SEARCH_QUERY':
        stopCruise();
        searchQuery = intent.query ?? '';
        searchResults = tree.search(searchQuery).filter((node) => node.parentAdcode !== null);
        announcement = searchQuery ? `找到 ${searchResults.length} 个地区。` : '请输入搜索内容。';
        render();
        return undefined;

      case 'SEARCH_SELECT':
        stopCruise();
        return navigateToSearchResult(intent.adcode);

      case 'TOGGLE_CRUISE':
        if (state.cruiseEnabled) {
          stopCruise();
          announcement = '自动巡游已暂停。';
          render();
          return undefined;
        }
        return startCruise();

      case 'RETRY':
        stopCruise();
        return failedNavigation
          ? navigate({
              ...failedNavigation,
              failureFocusTarget: { type: 'retry' },
              rejectOnFailure: false
            })
          : undefined;

      case 'DETAILS_TOGGLE':
        detailsOpen = Boolean(intent.open);
        render();
        return undefined;

      default:
        return undefined;
    }
  }

  function navigateToSearchResult(adcode) {
    const target = tree.getNode(adcode);
    if (!target) return undefined;
    const fullPath = tree.getPath(adcode).map((node) => node.adcode);
    const targetPath = target.parentAdcode === null ? [ROOT_ADCODE] : fullPath.slice(0, -1);
    searchOpen = false;
    searchQuery = '';
    searchResults = [];

    return navigate({
      targetPath,
      selectedAdcode: target.adcode,
      focusAdcode: target.adcode,
      operation: 'search',
      focusReturnTarget: { type: 'search' },
      failureFocusTarget: { type: 'retry' },
      announcementText: `正在定位${target.name}。`
    });
  }

  async function navigate({
    targetPath,
    selectedAdcode = null,
    focusAdcode = null,
    operation,
    announcementText,
    startup = false,
    rejectOnFailure = false,
    focusReturnTarget = null,
    failureFocusTarget = null,
    navigationAction = null
  }) {
    if (destroyed) return;
    const normalizedPath = targetPath.map(String);
    const targetAdcode = normalizedPath.at(-1);

    const previousNavigationId = state.navigationId;
    dispatch(navigationAction
      ? { ...navigationAction, targetPath: normalizedPath, focusReturnTarget }
      : { type: 'NAVIGATE_START', targetPath: normalizedPath, focusReturnTarget });
    if (state.navigationId === previousNavigationId) return;

    activeNavigation?.controller.abort();
    const controller = new AbortController();
    const navigationId = state.navigationId;
    activeNavigation = { controller, navigationId };
    failedNavigation = null;
    announcement = announcementText;
    render();
    restoreNavigationFocus(focusReturnTarget, 'pending');

    try {
      const loadedMap = await mapRepository.loadScope(targetAdcode, { signal: controller.signal });
      if (destroyed || navigationId !== state.navigationId) return;

      const scope = buildScope(targetAdcode, loadedMap);
      renderer.setScope({ geoJson: scope.geoJson, regions: scope.regions });
      dispatch({
        type: 'NAVIGATE_COMMIT',
        navigationId,
        path: normalizedPath,
        selectedAdcode,
        cameraPose: null
      });
      currentScope = scope;
      activeNavigation = null;
      renderer.setSelection(selectedAdcode);
      if (focusAdcode) renderer.focusRegion(focusAdcode);
      announcement = selectedAdcode
        ? `已定位${tree.getNode(selectedAdcode)?.name ?? '目标地区'}。`
        : `${tree.getNode(targetAdcode)?.name ?? '目标地区'}地图加载完成。`;
      render();
      if (selectedAdcode) {
        focusRegionListEntry(selectedAdcode);
      } else {
        restoreNavigationFocus(focusReturnTarget, 'success');
      }
      markAppReady();
    } catch (error) {
      if (destroyed || navigationId !== state.navigationId || error?.name === 'AbortError') return;
      activeNavigation = null;
      const message = startup
        ? startupFailureMessage
        : `${tree.getNode(targetAdcode)?.name ?? '目标地区'}地图加载失败，请重试当前操作。`;
      dispatch({
        type: 'NAVIGATE_FAIL',
        navigationId,
        operation,
        targetAdcode,
        message
      });
      failedNavigation = {
        targetPath: normalizedPath,
        selectedAdcode,
        focusAdcode,
        operation,
        announcementText,
        startup,
        focusReturnTarget,
        failureFocusTarget,
        rejectOnFailure: false
      };
      announcement = message;
      render();
      restoreNavigationFocus(failureFocusTarget ?? focusReturnTarget, 'failure');
      if (rejectOnFailure) throw error;
    }
  }

  function buildScope(scopeAdcode, loadedMap) {
    const nodes = tree.getChildren(scopeAdcode);
    const aggregates = nodes.map(buildRegionAggregate);
    const summary = summarizeVisibleRegions(aggregates);
    const regions = aggregates.map((region) => {
      const displayTemperature = region.status === 'available' ? region.temperature : null;
      return Object.freeze({
        ...region,
        color: getTemperatureColor(displayTemperature),
        selected: region.adcode === state.selectedAdcode
      });
    });

    return Object.freeze({
      adcode: String(scopeAdcode),
      geoJson: loadedMap.geoJson,
      provenance: Object.freeze({ ...loadedMap.provenance }),
      regions: Object.freeze(regions),
      summary: summarizeVisibleRegions(regions)
    });
  }

  function buildRegionAggregate(node) {
    const aggregateFromChildren = !node.isLeaf && AGGREGATE_REGION_TYPES.has(node.type);
    const sampleNodes = aggregateFromChildren ? tree.getChildren(node.adcode) : [node];
    const records = sampleNodes
      .map((sampleNode) => weatherByAdcode[sampleNode.adcode])
      .filter(Boolean);
    const aggregate = aggregateTemperature(records, sampleNodes.length);

    return Object.freeze({
      ...node,
      ...aggregate,
      weather: weatherByAdcode[node.adcode] ?? null,
      canDrillDown: tree.canDrillDown(node.adcode),
      pathLabel: tree.getPath(node.adcode).map((pathNode) => pathNode.name).join(' / '),
      calculationNote: aggregateFromChildren
        ? `使用 ${sampleNodes.length} 个直接下属行政单位记录等权计算。`
        : '使用该行政单位自身的固定样例记录。'
    });
  }

  function selectRegion(adcode, { announce = false, focus = false } = {}) {
    const region = currentScope?.regions.find((item) => item.adcode === String(adcode));
    if (!region) return;
    dispatch({ type: 'SELECT_REGION', selectedAdcode: region.adcode });
    renderer.setSelection(region.adcode);
    if (focus) renderer.focusRegion(region.adcode);
    if (announce) announcement = `已选择${region.name}。`;
    render();
  }

  function startCruise() {
    if (state.pendingPath) {
      announcement = '地图加载中，暂时无法开始巡游。';
      render();
      return;
    }

    if (reducedMotion) {
      announcement = '已启用减少动态效果，自动巡游不可用。';
      render();
      return;
    }

    const hottest = currentScope?.summary.hottest?.adcode;
    const coldest = currentScope?.summary.coldest?.adcode;
    cruiseQueue = [...new Set([hottest, coldest].filter(Boolean))];
    if (!cruiseQueue.length) {
      announcement = '当前层级没有可巡游的有效温度地区。';
      render();
      return;
    }

    clearCruiseTimer();
    cruiseIndex = 0;
    dispatch({ type: 'SET_CRUISE', enabled: true });
    announcement = '自动巡游已开始。';
    advanceCruise();
    cruiseTimer = window.setInterval(advanceCruise, CRUISE_INTERVAL_MS);
  }

  function advanceCruise() {
    if (!state.cruiseEnabled || !cruiseQueue.length) return;
    const restoreCruiseFocus = document.activeElement === dashboardRoot.querySelector('[data-action="cruise"]');
    const adcode = cruiseQueue[cruiseIndex % cruiseQueue.length];
    cruiseIndex += 1;
    selectRegion(adcode, { focus: true });
    if (restoreCruiseFocus) {
      queueMicrotask(() => dashboardRoot.querySelector('[data-action="cruise"]')?.focus());
    }
  }

  function stopCruise() {
    clearCruiseTimer();
    cruiseQueue = [];
    cruiseIndex = 0;
    dispatch({ type: 'SET_CRUISE', enabled: false });
  }

  function clearCruiseTimer() {
    if (cruiseTimer === null) return;
    window.clearInterval(cruiseTimer);
    cruiseTimer = null;
  }

  function markAppReady() {
    root.dataset.appReady = 'true';
    if (readySettled) return;
    readySettled = true;
    resolveReady();
  }

  function focusRegionListEntry(adcode) {
    queueMicrotask(() => dashboardRoot.querySelector(`[data-region-select="${adcode}"]`)?.focus());
  }

  function restoreNavigationFocus(target, phase) {
    if (!target) return;
    queueMicrotask(() => {
      let selector;
      if (target.type === 'back') {
        selector = '[data-action="back"]';
      } else if (target.type === 'breadcrumb') {
        selector = `[data-breadcrumb-path="${target.targetPath.join(',')}"]`;
      } else if (target.type === 'drill' && phase === 'success') {
        selector = `[data-breadcrumb-path="${target.targetPath.join(',')}"]`;
      } else if (target.type === 'drill') {
        selector = `[data-region-drill="${target.adcode}"]`;
      } else if (target.type === 'search') {
        selector = '[data-action="search-toggle"]';
      } else if (target.type === 'retry') {
        selector = '[data-action="retry"]';
      }
      dashboardRoot.querySelector(selector)?.focus();
    });
  }

  function getDebugState() {
    const debugState = {
      ...state,
      reducedMotion,
      detailsOpen,
      currentScope: currentScope ? {
        adcode: currentScope.adcode,
        provenance: currentScope.provenance,
        regions: currentScope.regions,
        summary: currentScope.summary
      } : null,
      renderer: renderer.getDiagnostics()
    };
    return deepFreeze(cloneValue(debugState));
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    activeNavigation?.controller.abort();
    activeNavigation = null;
    clearCruiseTimer();
    renderer.dispose();
  }
}

function cloneValue(value) {
  if (Array.isArray(value)) return value.map(cloneValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, cloneValue(entry)]));
  }
  return value;
}

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.values(value).forEach(deepFreeze);
  return Object.freeze(value);
}
