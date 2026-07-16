import { getCitySummary, getDistrictMetric, getNextDistrictId, getTrend } from '../state/metrics.js';

const formatNumber = new Intl.NumberFormat('zh-CN');

export function renderDashboard({
  root,
  districts,
  timeSlots,
  timeId,
  selectedDistrictId,
  autoCruise,
  nextCruiseDistrictName,
  onTimeChange,
  onSelectDistrict,
  onResetCamera,
  onToggleCruise
}) {
  const summary = getCitySummary(districts, timeId);
  const selectedDistrict = districts.find((district) => district.id === selectedDistrictId);
  const activeDistrict = selectedDistrict ?? districts.find((district) => district.id === summary.hottestDistrictId);
  const activeMetric = getDistrictMetric(activeDistrict, timeId);
  const activeTrend = getTrend(activeDistrict, timeId);
  const cruiseLabel = autoCruise ? '暂停巡航' : '自动巡航';
  const cruiseState = autoCruise ? '巡航中' : '手动浏览';
  const cruiseNextText = autoCruise && nextCruiseDistrictName ? `下一个：${nextCruiseDistrictName}` : '巡航未开启';

  root.innerHTML = `
    <header class="hud-header">
      <p class="eyebrow">实时模拟数据</p>
      <h1>3D 城市热力可视化</h1>
      <div class="metric-strip" aria-label="城市总览">
        <span><strong>${summary.averageHeat}</strong>平均热力</span>
        <span><strong>${formatNumber.format(summary.totalPeople)}</strong>模拟人流</span>
        <span><strong>${summary.totalEnergy}</strong>能耗指数</span>
      </div>
    </header>

    <aside class="overview-panel" aria-label="城市运行总览">
      <div>
        <p class="eyebrow">城市运行总览</p>
        <h2>智慧城市大屏</h2>
      </div>
      <dl class="overview-grid">
        <div><dt>平均热力</dt><dd>${summary.averageHeat}</dd></div>
        <div><dt>模拟人流</dt><dd>${formatNumber.format(summary.totalPeople)}</dd></div>
        <div><dt>能耗指数</dt><dd>${summary.totalEnergy}</dd></div>
        <div><dt>最热城区</dt><dd>${summary.hottestDistrictName}</dd></div>
      </dl>
      <button class="tool-button cruise-button ${autoCruise ? 'is-active' : ''}" data-action="cruise" data-cruise-placement="overview" type="button">
        <span>${cruiseLabel}</span>
        <strong>${cruiseState}</strong>
      </button>
    </aside>

    <aside class="detail-panel" aria-live="polite">
      <div class="panel-section">
        <p class="eyebrow">${selectedDistrict ? '已选城区' : '当前最热城区'}</p>
        <h2>${activeDistrict.name}</h2>
        <p class="summary-text">热力 ${activeMetric.heat}，人流 ${formatNumber.format(activeMetric.people)}，能耗 ${activeMetric.energy}。</p>
        <p class="cruise-next">${cruiseNextText}</p>
      </div>
      <dl class="detail-grid">
        <div><dt>热力分数</dt><dd>${activeMetric.heat}</dd></div>
        <div><dt>人流量</dt><dd>${formatNumber.format(activeMetric.people)}</dd></div>
        <div><dt>能耗</dt><dd>${activeMetric.energy}</dd></div>
        <div><dt>趋势</dt><dd>${activeTrend >= 0 ? '+' : ''}${activeTrend}</dd></div>
      </dl>
      <div class="heat-legend" aria-label="热力图例">
        <span><i class="legend-swatch is-low"></i>低热力</span>
        <span><i class="legend-swatch is-mid"></i>中热力</span>
        <span><i class="legend-swatch is-raised"></i>较高热力</span>
        <span><i class="legend-swatch is-high"></i>高热力</span>
      </div>
      <div class="panel-section">
        <p class="eyebrow">热门区域</p>
        <div class="district-list">
          ${summary.topDistricts
            .map(
              ({ district, metric }) => `
                <button class="district-button" data-district="${district.id}" type="button">
                  <span>${district.name}</span>
                  <strong>${metric.heat}</strong>
                </button>
              `
            )
            .join('')}
        </div>
      </div>
      <div class="panel-actions">
        <button class="tool-button" data-action="previous" type="button">上一个城区</button>
        <button class="tool-button" data-action="next" type="button">下一个城区</button>
        <button class="tool-button" data-action="reset" type="button">重置视角</button>
        <button class="tool-button ${autoCruise ? 'is-active' : ''}" data-action="cruise" data-cruise-placement="detail" type="button">${cruiseLabel}</button>
      </div>
    </aside>

    <div class="district-label-layer" aria-label="城区快捷选择">
      ${districts
        .map((district) => {
          const metric = getDistrictMetric(district, timeId);
          return `
            <button
              class="district-label ${district.id === selectedDistrictId ? 'is-active' : ''}"
              data-label-district="${district.id}"
              type="button"
            >
              <span>${district.name}</span>
              <strong>${metric.heat}</strong>
            </button>
          `;
        })
        .join('')}
    </div>

    <nav class="time-control" aria-label="时间切换">
      ${timeSlots
        .map(
          (slot) => `
            <button class="time-button ${slot.id === timeId ? 'is-active' : ''}" data-time="${slot.id}" type="button">
              ${slot.label}
            </button>
          `
        )
        .join('')}
    </nav>

    <p class="sr-only">
      当前城市平均热力 ${summary.averageHeat}，最热城区 ${summary.hottestDistrictName}。
    </p>
  `;

  root.querySelectorAll('[data-time]').forEach((button) => {
    button.addEventListener('click', () => {
      const timeId = button.dataset.time;
      onTimeChange(timeId);
      root.querySelector(`[data-time="${timeId}"]`)?.focus();
    });
  });
  root.querySelectorAll('[data-district]').forEach((button) => {
    button.addEventListener('click', () => {
      const districtId = button.dataset.district;
      onSelectDistrict(districtId);
      root.querySelector(`[data-district="${districtId}"]`)?.focus();
    });
  });
  root.querySelectorAll('[data-label-district]').forEach((button) => {
    button.addEventListener('click', () => {
      const districtId = button.dataset.labelDistrict;
      onSelectDistrict(districtId);
      root.querySelector(`[data-label-district="${districtId}"]`)?.focus();
    });
  });
  root.querySelectorAll('[data-action="cruise"]').forEach((button) => {
    button.addEventListener('click', () => {
      const placement = button.dataset.cruisePlacement;
      onToggleCruise();
      root.querySelector(`[data-action="cruise"][data-cruise-placement="${placement}"]`)?.focus();
    });
  });
  root.querySelector('[data-action="reset"]').addEventListener('click', () => {
    onResetCamera();
    root.querySelector('[data-action="reset"]')?.focus();
  });
  root.querySelector('[data-action="previous"]').addEventListener('click', () => {
    onSelectDistrict(getNextDistrictId(districts, activeDistrict.id, -1));
    root.querySelector('[data-action="previous"]')?.focus();
  });
  root.querySelector('[data-action="next"]').addEventListener('click', () => {
    onSelectDistrict(getNextDistrictId(districts, activeDistrict.id, 1));
    root.querySelector('[data-action="next"]')?.focus();
  });
}
