import {
  ChevronLeft,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  Search,
  createIcons
} from 'lucide';
import { WEATHER_FIXTURE_LABEL } from '../data/fixtures/weatherFixture.js';
import { MISSING_TEMPERATURE_COLOR, TEMPERATURE_BANDS } from '../weather/temperatureMetrics.js';

const TEMPERATURE_LEGEND_LABELS = [
  '低于 -10°C',
  '-10°C 至 0°C',
  '0°C 至 10°C',
  '10°C 至 20°C',
  '20°C 至 28°C',
  '28°C 至 35°C',
  '35°C 及以上'
];

const ICONS = { Search, RotateCcw, Play, Pause, ChevronLeft, MapPin };

export function renderDashboard({ root, model, onIntent }) {
  const { contentRoot, liveRegion } = ensureDashboardRoots(root);
  const selectedRegion = model.regions.find((region) => region.adcode === model.selectedAdcode);
  const detailRegion = selectedRegion ?? model.summary.hottest ?? null;
  const canGoBack = model.committedPath.length > 1 && !model.loading;
  let sourceLabel = '地图尚未加载';
  if (model.provenance?.mode === 'local-only') sourceLabel = '本地地图文件';
  if (model.provenance?.mode === 'fixture') sourceLabel = '合成测试地图';

  const loadingLabel = model.loading ? '加载中' : model.error ? '更新失败' : '已更新';
  const cruiseDisabled = model.reducedMotion || model.loading;
  let cruiseTitle = model.cruiseEnabled ? '暂停巡游' : '开始巡游';
  if (model.loading) cruiseTitle = '地图加载中，自动巡游暂不可用';
  if (model.reducedMotion) cruiseTitle = '已启用减少动态效果，自动巡游不可用';

  contentRoot.innerHTML = `
    <header class="topbar">
      <div class="brand-block">
        <h1>中国实时温度地图</h1>
        <span class="fixture-badge" data-testid="data-provenance">${WEATHER_FIXTURE_LABEL}</span>
      </div>

      <dl class="summary-metrics" aria-label="当前地图统计">
        ${metricItem('当前可见地区均值', formatTemperature(model.summary.temperature))}
        ${metricItem('最热', formatRankedRegion(model.summary.hottest))}
        ${metricItem('最冷', formatRankedRegion(model.summary.coldest))}
        ${metricItem('已加载地区', `${model.regions.length} 个`)}
        ${metricItem('有效覆盖率', `${model.coveragePercent}%`)}
        ${metricItem('刷新状态', loadingLabel, model.error ? 'is-error' : model.loading ? 'is-loading' : '')}
      </dl>

      <div class="topbar-actions" aria-label="地图操作">
        <button class="icon-button" type="button" data-action="search-toggle" aria-label="搜索地区" title="搜索地区" aria-expanded="${model.searchOpen}">
          <i data-lucide="search"></i>
        </button>
        <button class="icon-button" type="button" data-action="back" aria-label="返回上级" title="返回上级" aria-disabled="${!canGoBack}">
          <i data-lucide="chevron-left"></i>
        </button>
        <button class="icon-button" type="button" data-action="reset" aria-label="重置地图视角" title="重置地图视角">
          <i data-lucide="rotate-ccw"></i>
        </button>
        <button
          class="cruise-button ${model.cruiseEnabled ? 'is-active' : ''}"
          type="button"
          data-action="cruise"
          aria-pressed="${model.cruiseEnabled}"
          title="${cruiseTitle}"
          ${cruiseDisabled ? 'disabled' : ''}
          ${model.reducedMotion ? 'aria-describedby="reduced-motion-note"' : ''}
        >
          <i data-lucide="${model.cruiseEnabled ? 'pause' : 'play'}"></i>
          <span>${model.cruiseEnabled ? '暂停巡游' : '自动巡游'}</span>
        </button>
      </div>
    </header>

    ${renderSearch(model)}

    <nav class="breadcrumbs" aria-label="行政区面包屑">
      ${model.pathNodes.map((node, index) => `
        ${index > 0 ? '<span class="breadcrumb-separator" aria-hidden="true">/</span>' : ''}
        <button
          type="button"
          data-breadcrumb-path="${escapeAttribute(model.committedPath.slice(0, index + 1).join(','))}"
          aria-disabled="${index === model.pathNodes.length - 1 || model.loading}"
          ${index === model.pathNodes.length - 1 ? 'aria-current="page"' : ''}
        >${escapeHtml(node.shortName || node.name)}</button>
      `).join('')}
    </nav>

    ${renderOperationStatus(model)}

    <section class="temperature-legend" aria-label="温度图例">
      <h2>温度图例</h2>
      <div class="legend-items">
        ${TEMPERATURE_BANDS.map((band, index) => legendItem(TEMPERATURE_LEGEND_LABELS[index], band.color)).join('')}
        ${legendItem('缺失或数据不足', MISSING_TEMPERATURE_COLOR)}
      </div>
    </section>

    ${renderDetailPanel({ detailRegion, model, sourceLabel })}

    <p id="reduced-motion-note" class="sr-only">
      ${model.reducedMotion ? '已启用减少动态效果，自动巡游已禁用。' : ''}
    </p>
  `;

  liveRegion.textContent = model.announcement;
  createIcons({ icons: ICONS, attrs: { 'aria-hidden': 'true', width: 18, height: 18 } });
  bindDashboardEvents(contentRoot, onIntent);
}

function ensureDashboardRoots(root) {
  let contentRoot = root.querySelector(':scope > .dashboard-content');
  let liveRegion = root.querySelector(':scope > [data-dashboard-live]');
  if (contentRoot && liveRegion) return { contentRoot, liveRegion };

  contentRoot = document.createElement('div');
  contentRoot.className = 'dashboard-content';
  liveRegion = document.createElement('p');
  liveRegion.className = 'sr-only';
  liveRegion.dataset.dashboardLive = 'true';
  liveRegion.setAttribute('aria-live', 'polite');
  liveRegion.setAttribute('aria-atomic', 'true');
  root.replaceChildren(contentRoot, liveRegion);
  return { contentRoot, liveRegion };
}

function renderSearch(model) {
  if (!model.searchOpen) return '';

  const results = model.searchResults.length
    ? model.searchResults.map((result) => `
        <li>
          <button type="button" data-search-result="${escapeAttribute(result.adcode)}">
            <span>${escapeHtml(result.pathLabel)}</span>
            <small>${escapeHtml(result.adcode)}</small>
          </button>
        </li>
      `).join('')
    : `<li class="search-empty">${model.searchQuery ? '未找到匹配地区' : '输入名称或行政区划代码'}</li>`;

  return `
    <section class="search-popover" aria-label="地区搜索">
      <label for="region-search">搜索省、市或区县</label>
      <input
        id="region-search"
        type="search"
        value="${escapeAttribute(model.searchQuery)}"
        autocomplete="off"
        aria-controls="search-results"
      />
      <ul id="search-results" class="search-results">${results}</ul>
    </section>
  `;
}

function renderOperationStatus(model) {
  if (model.loading) {
    return `<p class="operation-status is-loading" role="status">正在加载${escapeHtml(model.pendingScopeName || '目标地区')}，当前地图继续可用。</p>`;
  }

  if (model.error) {
    return `
      <div class="operation-status is-error" role="alert">
        <span>${escapeHtml(model.error.message)}</span>
        <button type="button" data-action="retry">重试当前操作</button>
      </div>
    `;
  }

  return '';
}

function renderDetailPanel({ detailRegion, model, sourceLabel }) {
  const detailTitle = detailRegion?.name ?? '当前层级概览';
  const pathLabel = detailRegion?.pathLabel ?? model.pathNodes.map((node) => node.name).join(' / ');

  return `
    <details class="detail-panel" data-controller-open="${model.detailsOpen}" ${model.detailsOpen ? 'open' : ''}>
      <summary>
        <span class="detail-summary-title"><i data-lucide="map-pin"></i>${escapeHtml(detailTitle)}</span>
        <span class="detail-summary-value">${formatRegionTemperature(detailRegion)}</span>
      </summary>
      <div class="detail-content">
        <section class="region-detail" aria-labelledby="detail-title">
          <p class="section-label">地区详情</p>
          <h2 id="detail-title">${escapeHtml(detailTitle)}</h2>
          <p class="path-label">${escapeHtml(pathLabel)}</p>
          ${detailRegion ? `
            ${renderWeatherGrid(model.detailWeather)}
            ${detailRegion.canDrillDown ? `
              <button class="drill-primary" type="button" data-region-drill="${escapeAttribute(detailRegion.adcode)}">进入下一级</button>
            ` : '<p class="leaf-note">该地区已是当前行政树的叶子节点。</p>'}
          ` : '<p class="empty-detail">从地图或下方列表选择一个地区查看温度详情。</p>'}
        </section>

        <section class="region-list-section" aria-labelledby="region-list-title">
          <div class="section-heading">
            <div>
              <p class="section-label">当前范围</p>
              <h2 id="region-list-title">全部可见地区</h2>
            </div>
            <span>${model.regions.length} 个</span>
          </div>
          <div class="region-list">
            ${model.regions.length ? model.regions.map((region) => renderRegionRow(region, model.selectedAdcode)).join('') : '<p class="empty-detail">地图加载完成后将在这里显示地区。</p>'}
          </div>
        </section>

        <section class="data-notes" aria-labelledby="data-notes-title">
          <p class="section-label">数据说明</p>
          <h2 id="data-notes-title">来源与口径</h2>
          <dl>
            <div><dt>地图来源</dt><dd>${sourceLabel}</dd></div>
            <div><dt>地图版本</dt><dd>${escapeHtml(formatWeatherValue(model.provenance?.version))}</dd></div>
            <div><dt>坐标参考系</dt><dd>${escapeHtml(formatWeatherValue(model.provenance?.crs))}</dd></div>
            <div><dt>地图许可</dt><dd>${escapeHtml(formatMapLicense(model.provenance))}</dd></div>
            <div><dt>天气数据</dt><dd>${WEATHER_FIXTURE_LABEL}</dd></div>
          </dl>
          ${detailRegion ? `<p class="calculation-note">${escapeHtml(detailRegion.calculationNote)}</p>` : ''}
          <p>非叶子省级行政区使用其直接子节点记录等权计算；其他地区使用自身记录。缺失记录不补齐，不足半数时不参与当前层排名。</p>
        </section>
      </div>
    </details>
  `;
}

function renderWeatherGrid(weather) {
  const source = weather?.source === 'fixture'
    ? WEATHER_FIXTURE_LABEL
    : formatWeatherValue(weather?.source);
  const highLow = Number.isFinite(weather?.high) && Number.isFinite(weather?.low)
    ? `${weather.high}°C / ${weather.low}°C`
    : '暂无数据';
  const wind = weather?.windDirection && weather?.windLevel
    ? `${weather.windDirection} ${weather.windLevel}`
    : '暂无数据';

  return `
    <dl class="weather-grid" aria-label="所选地区天气">
      ${weatherItem('当前温度', formatWeatherValue(weather?.temperature, '°C'))}
      ${weatherItem('天气状况', formatWeatherValue(weather?.condition))}
      ${weatherItem('体感温度', formatWeatherValue(weather?.feelsLike, '°C'))}
      ${weatherItem('今日高 / 低', highLow)}
      ${weatherItem('湿度', formatWeatherValue(weather?.humidity, '%'))}
      ${weatherItem('风向与风力', wind)}
      ${weatherItem('更新时间', formatWeatherValue(weather?.observedAt))}
      ${weatherItem('数据来源', source)}
    </dl>
  `;
}

function weatherItem(label, value) {
  return `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`;
}

function formatWeatherValue(value, suffix = '') {
  if (value === null || value === undefined || value === '') return '暂无数据';
  return `${value}${suffix}`;
}

function formatMapLicense(provenance) {
  if (provenance?.publishable) return provenance.license;
  if (provenance?.mode === 'fixture') return '测试专用，不可发布';
  return '来源或许可未核实，不可发布';
}

function renderRegionRow(region, selectedAdcode) {
  return `
    <div class="region-row ${region.adcode === selectedAdcode ? 'is-selected' : ''}">
      <button
        class="region-select"
        type="button"
        data-region-select="${escapeAttribute(region.adcode)}"
        aria-pressed="${region.adcode === selectedAdcode}"
      >
        <span>
          <strong>${escapeHtml(region.name)}</strong>
          <small>${region.status === 'available' ? `${region.validCount}/${region.totalCount} 有效` : '数据不足'}</small>
        </span>
        <b>${formatRegionTemperature(region)}</b>
      </button>
      ${region.canDrillDown ? `<button class="region-drill" type="button" data-region-drill="${escapeAttribute(region.adcode)}">进入</button>` : ''}
    </div>
  `;
}

function bindDashboardEvents(root, onIntent) {
  root.querySelector('[data-action="search-toggle"]')?.addEventListener('click', (event) => {
    const wasOpen = event.currentTarget.getAttribute('aria-expanded') === 'true';
    onIntent({ type: 'SEARCH_TOGGLE' });
    queueMicrotask(() => {
      const selector = wasOpen ? '[data-action="search-toggle"]' : '#region-search';
      root.querySelector(selector)?.focus();
    });
  });

  root.querySelector('[data-action="back"]')?.addEventListener('click', (event) => {
    if (event.currentTarget.getAttribute('aria-disabled') === 'true') return;
    onIntent({ type: 'BACK' });
  });
  root.querySelector('[data-action="reset"]')?.addEventListener('click', () => {
    onIntent({ type: 'RESET_VIEW' });
    queueMicrotask(() => root.querySelector('[data-action="reset"]')?.focus());
  });
  root.querySelector('[data-action="cruise"]')?.addEventListener('click', () => {
    onIntent({ type: 'TOGGLE_CRUISE' });
    queueMicrotask(() => root.querySelector('[data-action="cruise"]')?.focus());
  });
  root.querySelector('[data-action="retry"]')?.addEventListener('click', () => onIntent({ type: 'RETRY' }));

  root.querySelectorAll('[data-breadcrumb-path]').forEach((button) => {
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-disabled') === 'true') return;
      onIntent({
        type: 'BREADCRUMB',
        targetPath: button.dataset.breadcrumbPath.split(',')
      });
    });
  });

  root.querySelectorAll('[data-region-select]').forEach((button) => {
    button.addEventListener('click', () => {
      const adcode = button.dataset.regionSelect;
      onIntent({ type: 'SELECT', adcode });
      queueMicrotask(() => root.querySelector(`[data-region-select="${adcode}"]`)?.focus());
    });
  });

  root.querySelectorAll('[data-region-drill]').forEach((button) => {
    button.addEventListener('click', () => onIntent({ type: 'DRILL_DOWN', adcode: button.dataset.regionDrill }));
  });

  const searchInput = root.querySelector('#region-search');
  const submitSearchInput = () => {
    const cursor = searchInput.selectionStart;
    onIntent({ type: 'SEARCH_QUERY', query: searchInput.value });
    queueMicrotask(() => {
      const nextInput = root.querySelector('#region-search');
      nextInput?.focus();
      nextInput?.setSelectionRange(cursor, cursor);
    });
  };
  searchInput?.addEventListener('input', (event) => {
    if (event.isComposing) return;
    submitSearchInput();
  });
  searchInput?.addEventListener('compositionend', submitSearchInput);

  root.querySelector('.search-popover')?.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    onIntent({ type: 'SEARCH_CLOSE' });
    queueMicrotask(() => root.querySelector('[data-action="search-toggle"]')?.focus());
  });

  root.querySelectorAll('[data-search-result]').forEach((button) => {
    button.addEventListener('click', () => onIntent({ type: 'SEARCH_SELECT', adcode: button.dataset.searchResult }));
  });

  const detailPanel = root.querySelector('.detail-panel');
  detailPanel?.addEventListener('toggle', () => {
    const controllerOpen = detailPanel.dataset.controllerOpen === 'true';
    if (detailPanel.open === controllerOpen) return;
    onIntent({ type: 'DETAILS_TOGGLE', open: detailPanel.open });
  });
}

function metricItem(label, value, className = '') {
  return `<div class="metric-item ${className}"><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`;
}

function legendItem(label, color) {
  return `<span><i class="legend-swatch" style="--swatch: ${escapeAttribute(color)}"></i>${escapeHtml(label)}</span>`;
}

function formatTemperature(temperature) {
  return Number.isFinite(temperature) ? `${temperature.toFixed(1)}°C` : '暂无数据';
}

function formatRegionTemperature(region) {
  if (!region || region.status !== 'available') return '数据不足';
  return formatTemperature(region.temperature);
}

function formatRankedRegion(region) {
  return region ? `${region.shortName || region.name} ${formatTemperature(region.temperature)}` : '暂无数据';
}

function formatValidRange(region) {
  if (!region.earliestValidAt || !region.latestValidAt) return '暂无';
  if (region.earliestValidAt === region.latestValidAt) return formatDateTime(region.latestValidAt);
  return `${formatDateTime(region.earliestValidAt)} 至 ${formatDateTime(region.latestValidAt)}`;
}

function formatDateTime(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '暂无';
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(date);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function escapeAttribute(value) {
  return escapeHtml(value);
}
