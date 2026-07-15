import { timeSlots } from '../data/cityData.js';

export function getDistrictMetric(district, timeId) {
  return district.metrics[timeId] ?? district.metrics[timeSlots[0].id];
}

export function getHeatColor(heat) {
  if (heat >= 85) return '#ff5a3d';
  if (heat >= 70) return '#f59e0b';
  if (heat >= 55) return '#38d6b7';
  return '#36a3ff';
}

export function getTrend(district, timeId) {
  const index = timeSlots.findIndex((slot) => slot.id === timeId);
  const previousSlot = timeSlots[Math.max(0, index - 1)];
  const current = getDistrictMetric(district, timeId).heat;
  const previous = getDistrictMetric(district, previousSlot.id).heat;
  return current - previous;
}

export function getCitySummary(districts, timeId) {
  const metrics = districts.map((district) => ({
    district,
    metric: getDistrictMetric(district, timeId),
    trend: getTrend(district, timeId)
  }));
  const totalPeople = metrics.reduce((sum, item) => sum + item.metric.people, 0);
  const averageHeat = Math.round(metrics.reduce((sum, item) => sum + item.metric.heat, 0) / metrics.length);
  const totalEnergy = metrics.reduce((sum, item) => sum + item.metric.energy, 0);
  const hottest = [...metrics].sort((a, b) => b.metric.heat - a.metric.heat)[0];
  const topDistricts = [...metrics].sort((a, b) => b.metric.heat - a.metric.heat).slice(0, 3);

  return {
    averageHeat,
    totalPeople,
    totalEnergy,
    hottestDistrictId: hottest.district.id,
    hottestDistrictName: hottest.district.name,
    topDistricts
  };
}

export function getNextDistrictId(districts, currentId, direction) {
  const currentIndex = Math.max(0, districts.findIndex((district) => district.id === currentId));
  const nextIndex = (currentIndex + direction + districts.length) % districts.length;
  return districts[nextIndex].id;
}
