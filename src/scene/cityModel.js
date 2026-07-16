import * as THREE from 'three';
import { getDistrictMetric, getHeatColor } from '../state/metrics.js';

export function createGround() {
  const group = new THREE.Group();
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 20),
    new THREE.MeshStandardMaterial({ color: '#061728', metalness: 0.2, roughness: 0.55 })
  );
  plane.rotation.x = -Math.PI / 2;
  plane.receiveShadow = true;
  group.add(plane);

  const grid = new THREE.GridHelper(24, 24, '#1c81a8', '#0d3754');
  grid.position.y = 0.02;
  group.add(grid);

  return group;
}

export function createRoads() {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color: '#0b2438', metalness: 0.35, roughness: 0.4 });

  [-8, -4, 0, 4, 8].forEach((x) => {
    const road = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 18), material);
    road.position.set(x, 0.04, 0);
    group.add(road);
  });

  [-6, -2, 2, 6].forEach((z) => {
    const road = new THREE.Mesh(new THREE.BoxGeometry(22, 0.05, 0.34), material);
    road.position.set(0, 0.05, z);
    group.add(road);
  });

  return group;
}

export function createSelectionHalo() {
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.92, 1.06, 72),
    new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.12;
  halo.visible = false;
  halo.userData = { baseScale: 1 };
  return halo;
}

export function createBuildings(districts, timeId) {
  const group = new THREE.Group();
  const meshes = new Map();

  districts.forEach((district) => {
    const mesh = createBuildingMesh(district, timeId, false);
    meshes.set(district.id, mesh);
    group.add(mesh);
  });

  return { group, meshes };
}

export function createBuildingMesh(district, timeId, selected) {
  const metric = getDistrictMetric(district, timeId);
  const height = district.baseHeight + metric.heat / 18;
  const color = selected ? '#ffffff' : getHeatColor(metric.heat);
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(district.width, height, district.depth),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: selected ? 0.32 : 0.12,
      metalness: 0.22,
      roughness: 0.38
    })
  );
  mesh.position.set(district.x, height / 2, district.z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData = { districtId: district.id };
  return mesh;
}

export function updateBuildingMesh(mesh, district, timeId, selected) {
  const metric = getDistrictMetric(district, timeId);
  const height = district.baseHeight + metric.heat / 18;
  const color = selected ? '#ffffff' : getHeatColor(metric.heat);
  mesh.geometry.dispose();
  mesh.geometry = new THREE.BoxGeometry(district.width, height, district.depth);
  mesh.position.set(district.x, height / 2, district.z);
  mesh.material.color.set(color);
  mesh.material.emissive.set(color);
  mesh.material.emissiveIntensity = selected ? 0.32 : 0.12;
}

export function createFlowLines(flowRoutes) {
  const group = new THREE.Group();
  const material = new THREE.LineBasicMaterial({ color: '#79f6ff', transparent: true, opacity: 0.65 });

  flowRoutes.forEach((route) => {
    const points = route.points.map(([x, y, z]) => new THREE.Vector3(x, y + 0.08, z));
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), material.clone());
    line.userData = { phase: route.intensity };
    group.add(line);
  });

  return group;
}
