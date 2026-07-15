import { getCitySummary, getDistrictMetric, getNextDistrictId, getTrend } from '../state/metrics.js';

const formatNumber = new Intl.NumberFormat('zh-CN');

export function renderDashboard({
  root,
  districts,
  timeSlots,
  timeId,
  selectedDistrictId,
  onTimeChange,
  onSelectDistrict,
  onResetCamera
}) {
  const summary = getCitySummary(districts, timeId);
  const selectedDistrict = districts.find((district) => district.id === selectedDistrictId);
  const activeDistrict = selectedDistrict ?? districts.find((district) => district.id === summary.hottestDistrictId);
  const activeMetric = getDistrictMetric(activeDistrict, timeId);
  const activeTrend = getTrend(activeDistrict, timeId);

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

    <aside class="detail-panel" aria-live="polite">
      <div class="panel-section">
        <p class="eyebrow">${selectedDistrict ? '已选区域' : '当前最热区域'}</p>
        <h2>${activeDistrict.name}</h2>
        <p class="summary-text">热力 ${activeMetric.heat}，人流 ${formatNumber.format(activeMetric.people)}，能耗 ${activeMetric.energy}。</p>
      </div>
      <dl class="detail-grid">
        <div><dt>热力分数</dt><dd>${activeMetric.heat}</dd></div>
        <div><dt>人流量</dt><dd>${formatNumber.format(activeMetric.people)}</dd></div>
        <div><dt>能耗</dt><dd>${activeMetric.energy}</dd></div>
        <div><dt>趋势</dt><dd>${activeTrend >= 0 ? '+' : ''}${activeTrend}</dd></div>
      </dl>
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
        <button class="tool-button" data-action="previous" type="button">上一个区域</button>
        <button class="tool-button" data-action="next" type="button">下一个区域</button>
        <button class="tool-button" data-action="reset" type="button">重置视角</button>
      </div>
    </aside>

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
      当前城市平均热力 ${summary.averageHeat}，最热区域 ${summary.hottestDistrictName}。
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
