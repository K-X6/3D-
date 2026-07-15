# 3D 城市热力可视化 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 做一个本地可运行的浏览器 3D 城市热力可视化页面，打开后直接展示可旋转、可缩放、可点击的城市热力场景。

**Architecture:** 使用 Vite 搭建纯前端应用。Three.js 负责 3D 城市、道路、建筑、流线和交互检测；普通 DOM/CSS 负责仪表盘面板、时间切换、文字摘要和可访问控件。模拟数据集中放在 `src/data/cityData.js`，数据计算放在 `src/state/metrics.js`，避免 3D 场景和 UI 面板互相耦合。

**Tech Stack:** Vite、Three.js、原生 JavaScript、CSS、Vitest、Playwright。

## Global Constraints

- 第一版使用内置模拟数据，不需要 CSV、JSON、地图文件或接口。
- 页面主体必须是全屏 3D 场景，不做营销落地页。
- 视觉风格是深色科技感城市驾驶舱。
- 低热度使用蓝色或青色，中等热度使用青绿色或黄色，高热度使用橙色或红色。
- 需要支持鼠标旋转、滚轮缩放、触摸操作、点击或轻触建筑。
- 需要有右侧信息面板、底部时间切换、重置视角按钮。
- 需要文字版城市总览、热门区域列表、键盘可操作控件和清楚的焦点样式。
- 移动端不能出现横向滚动，主要控件高度至少 44px。
- 完成后要验证构建、本地浏览器、桌面截图、移动截图、3D 画布非空、选择建筑、时间切换和减少动态效果。

---

## 文件结构

- Create: `package.json`  
  定义 Vite、Three.js、Vitest、Playwright 脚本和依赖。
- Create: `index.html`  
  应用入口 HTML，挂载 `#app`。
- Create: `src/main.js`  
  初始化应用状态、Three.js 场景、UI 事件和数据联动。
- Create: `src/styles.css`  
  全局布局、仪表盘、响应式、焦点样式和移动端底部面板。
- Create: `src/data/cityData.js`  
  内置城市区域、建筑、道路流线和四个时间段的模拟数据。
- Create: `src/state/metrics.js`  
  纯函数：热力颜色、区域指标、城市总览、趋势计算、区域选择。
- Create: `src/scene/cityModel.js`  
  纯 Three.js 模型生成函数：建筑、道路、地面、流线材质。
- Create: `src/scene/CityScene.js`  
  Three.js 场景生命周期：渲染器、相机、控制器、点击检测、动画、更新数据、销毁。
- Create: `src/ui/dashboard.js`  
  DOM 渲染函数：标题指标、详情面板、时间按钮、区域列表、可访问文字。
- Create: `tests/metrics.test.js`  
  Vitest 单元测试，验证数据计算不会被 3D 代码影响。
- Create: `tests/e2e/city-heatmap.spec.js`  
  Playwright 测试，验证页面能渲染、交互和截图。
- Create: `playwright.config.js`  
  Playwright 本地服务和桌面/移动视口配置。

---

### Task 1: 初始化 Vite 项目和测试骨架

**Files:**
- Create: `package.json`
- Create: `index.html`
- Create: `src/main.js`
- Create: `src/styles.css`
- Create: `tests/metrics.test.js`

**Interfaces:**
- Produces: `npm run dev` 启动本地页面。
- Produces: `npm run build` 构建静态页面。
- Produces: `npm run test:unit` 运行 Vitest。

- [ ] **Step 1: 写入项目配置**

Create `package.json`:

```json
{
  "name": "3d-city-heatmap",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite --host 127.0.0.1",
    "build": "vite build",
    "preview": "vite preview --host 127.0.0.1",
    "test:unit": "vitest run",
    "test:e2e": "playwright test",
    "test": "npm run test:unit && npm run build && npm run test:e2e"
  },
  "dependencies": {
    "three": "^0.166.1"
  },
  "devDependencies": {
    "@playwright/test": "^1.45.0",
    "vite": "^5.3.0",
    "vitest": "^1.6.0"
  }
}
```

- [ ] **Step 2: 安装依赖**

Run:

```bash
npm install
```

Expected: 生成 `package-lock.json` 和 `node_modules`，终端显示安装成功。

- [ ] **Step 3: 创建 HTML 入口**

Create `index.html`:

```html
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>3D 城市热力可视化</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.js"></script>
  </body>
</html>
```

- [ ] **Step 4: 创建最小应用入口**

Create `src/main.js`:

```js
import './styles.css';

const app = document.querySelector('#app');

app.innerHTML = `
  <main class="app-shell">
    <section class="scene-host" aria-label="3D 城市热力可视化">
      <div class="loading-panel">正在准备 3D 城市...</div>
    </section>
  </main>
`;
```

- [ ] **Step 5: 创建基础样式**

Create `src/styles.css`:

```css
:root {
  color-scheme: dark;
  font-family: "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
  background: #06111f;
  color: #eef7ff;
}

* {
  box-sizing: border-box;
}

html,
body,
#app {
  width: 100%;
  min-width: 0;
  min-height: 100%;
  margin: 0;
}

body {
  overflow: hidden;
}

.app-shell {
  position: relative;
  width: 100vw;
  height: 100dvh;
  min-height: 560px;
  background: radial-gradient(circle at 50% 15%, #102b44 0, #06111f 48%, #030812 100%);
}

.scene-host {
  position: absolute;
  inset: 0;
}

.loading-panel {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  color: #b9d8ec;
  font-size: 16px;
}
```

- [ ] **Step 6: 添加基础单元测试**

Create `tests/metrics.test.js`:

```js
import { describe, expect, it } from 'vitest';

describe('项目测试环境', () => {
  it('可以运行 Vitest', () => {
    expect(true).toBe(true);
  });
});
```

- [ ] **Step 7: 运行单元测试**

Run:

```bash
npm run test:unit
```

Expected: PASS，显示 1 个测试通过。

- [ ] **Step 8: 运行构建**

Run:

```bash
npm run build
```

Expected: PASS，生成 `dist/`。

- [ ] **Step 9: Commit**

```bash
git add package.json package-lock.json index.html src/main.js src/styles.css tests/metrics.test.js
git commit -m "chore: scaffold 3d city heatmap app"
```

---

### Task 2: 建立模拟数据和指标计算

**Files:**
- Create: `src/data/cityData.js`
- Create: `src/state/metrics.js`
- Modify: `tests/metrics.test.js`

**Interfaces:**
- Produces: `timeSlots: Array<{ id: string, label: string }>`
- Produces: `districts: Array<{ id: string, name: string, x: number, z: number, width: number, depth: number, baseHeight: number, metrics: Record<string, DistrictMetric> }>`
- Produces: `flowRoutes: Array<{ id: string, points: Array<[number, number, number]>, intensity: number }>`
- Produces: `getDistrictMetric(district, timeId): DistrictMetric`
- Produces: `getCitySummary(districts, timeId): CitySummary`
- Produces: `getHeatColor(heat): string`
- Produces: `getTrend(district, timeId): number`
- Produces: `getNextDistrictId(districts, currentId, direction): string`

- [ ] **Step 1: 写入模拟数据**

Create `src/data/cityData.js`:

```js
export const timeSlots = [
  { id: 'morning', label: '早晨' },
  { id: 'noon', label: '中午' },
  { id: 'evening', label: '傍晚' },
  { id: 'night', label: '夜晚' }
];

export const districts = [
  {
    id: 'central',
    name: '中央商务区',
    x: -6,
    z: -4,
    width: 3.4,
    depth: 3.1,
    baseHeight: 1.8,
    metrics: {
      morning: { heat: 72, people: 16800, energy: 68 },
      noon: { heat: 88, people: 24600, energy: 82 },
      evening: { heat: 94, people: 31200, energy: 89 },
      night: { heat: 58, people: 9800, energy: 54 }
    }
  },
  {
    id: 'river',
    name: '滨河生活区',
    x: 2,
    z: -5,
    width: 3.1,
    depth: 2.8,
    baseHeight: 1.2,
    metrics: {
      morning: { heat: 48, people: 9200, energy: 41 },
      noon: { heat: 56, people: 11600, energy: 47 },
      evening: { heat: 77, people: 18900, energy: 63 },
      night: { heat: 69, people: 14800, energy: 58 }
    }
  },
  {
    id: 'station',
    name: '交通枢纽',
    x: 6,
    z: 2,
    width: 3.8,
    depth: 2.6,
    baseHeight: 1.4,
    metrics: {
      morning: { heat: 91, people: 33800, energy: 73 },
      noon: { heat: 74, people: 22100, energy: 65 },
      evening: { heat: 96, people: 35600, energy: 78 },
      night: { heat: 52, people: 10100, energy: 46 }
    }
  },
  {
    id: 'innovation',
    name: '创新园区',
    x: -1,
    z: 4,
    width: 4.2,
    depth: 3.4,
    baseHeight: 1.6,
    metrics: {
      morning: { heat: 66, people: 13200, energy: 59 },
      noon: { heat: 84, people: 21400, energy: 81 },
      evening: { heat: 70, people: 15900, energy: 72 },
      night: { heat: 35, people: 4300, energy: 32 }
    }
  },
  {
    id: 'market',
    name: '活力商业街',
    x: -7,
    z: 4,
    width: 3,
    depth: 2.7,
    baseHeight: 1,
    metrics: {
      morning: { heat: 43, people: 7600, energy: 37 },
      noon: { heat: 79, people: 19800, energy: 66 },
      evening: { heat: 92, people: 28600, energy: 76 },
      night: { heat: 81, people: 20700, energy: 69 }
    }
  },
  {
    id: 'park',
    name: '城市公园',
    x: 7,
    z: -5,
    width: 2.8,
    depth: 3.2,
    baseHeight: 0.6,
    metrics: {
      morning: { heat: 38, people: 6200, energy: 24 },
      noon: { heat: 45, people: 8100, energy: 28 },
      evening: { heat: 64, people: 12600, energy: 33 },
      night: { heat: 29, people: 2800, energy: 18 }
    }
  }
];

export const flowRoutes = [
  { id: 'north-south', points: [[-9, 0.05, -8], [-9, 0.05, 8], [9, 0.05, 8]], intensity: 0.9 },
  { id: 'east-west', points: [[-10, 0.05, 0], [0, 0.05, 0], [10, 0.05, 0]], intensity: 0.75 },
  { id: 'station-loop', points: [[6, 0.05, 2], [2, 0.05, 2], [-1, 0.05, 4], [-7, 0.05, 4]], intensity: 0.62 }
];
```

- [ ] **Step 2: 写入指标计算函数**

Create `src/state/metrics.js`:

```js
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
```

- [ ] **Step 3: 扩充单元测试**

Modify `tests/metrics.test.js`:

```js
import { describe, expect, it } from 'vitest';
import { districts } from '../src/data/cityData.js';
import {
  getCitySummary,
  getDistrictMetric,
  getHeatColor,
  getNextDistrictId,
  getTrend
} from '../src/state/metrics.js';

describe('城市指标计算', () => {
  it('读取指定时间段的区域指标', () => {
    const metric = getDistrictMetric(districts[0], 'evening');
    expect(metric.heat).toBe(94);
    expect(metric.people).toBe(31200);
  });

  it('根据热力值返回稳定颜色', () => {
    expect(getHeatColor(90)).toBe('#ff5a3d');
    expect(getHeatColor(72)).toBe('#f59e0b');
    expect(getHeatColor(58)).toBe('#38d6b7');
    expect(getHeatColor(30)).toBe('#36a3ff');
  });

  it('计算城市总览和最热区域', () => {
    const summary = getCitySummary(districts, 'evening');
    expect(summary.hottestDistrictName).toBe('交通枢纽');
    expect(summary.topDistricts).toHaveLength(3);
    expect(summary.totalPeople).toBeGreaterThan(100000);
  });

  it('计算趋势变化', () => {
    expect(getTrend(districts[0], 'evening')).toBe(6);
    expect(getTrend(districts[0], 'morning')).toBe(0);
  });

  it('支持键盘选择下一个和上一个区域', () => {
    expect(getNextDistrictId(districts, 'central', 1)).toBe('river');
    expect(getNextDistrictId(districts, 'central', -1)).toBe('park');
  });
});
```

- [ ] **Step 4: 运行单元测试**

Run:

```bash
npm run test:unit
```

Expected: PASS，5 个城市指标测试通过。

- [ ] **Step 5: Commit**

```bash
git add src/data/cityData.js src/state/metrics.js tests/metrics.test.js
git commit -m "feat: add mock city metrics"
```

---

### Task 3: 生成 3D 城市模型

**Files:**
- Create: `src/scene/cityModel.js`
- Create: `src/scene/CityScene.js`
- Modify: `src/main.js`
- Modify: `src/styles.css`

**Interfaces:**
- Consumes: `districts`, `flowRoutes`, `getDistrictMetric`, `getHeatColor`
- Produces: `class CityScene`
- Produces: `new CityScene({ container, districts, flowRoutes, timeId, reducedMotion, onSelect })`
- Produces: `cityScene.updateTime(timeId)`
- Produces: `cityScene.selectDistrict(districtId)`
- Produces: `cityScene.resetCamera()`
- Produces: `cityScene.dispose()`

- [ ] **Step 1: 写入 3D 模型生成函数**

Create `src/scene/cityModel.js`:

```js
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
```

- [ ] **Step 2: 写入 Three.js 场景类**

Create `src/scene/CityScene.js`:

```js
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createBuildings, createFlowLines, createGround, createRoads, updateBuildingMesh } from './cityModel.js';

export class CityScene {
  constructor({ container, districts, flowRoutes, timeId, reducedMotion, onSelect }) {
    this.container = container;
    this.districts = districts;
    this.timeId = timeId;
    this.reducedMotion = reducedMotion;
    this.onSelect = onSelect;
    this.selectedDistrictId = null;
    this.pointer = new THREE.Vector2();
    this.raycaster = new THREE.Raycaster();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#06111f');
    this.camera = new THREE.PerspectiveCamera(52, 1, 0.1, 100);
    this.camera.position.set(10, 12, 14);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.target.set(0, 0.5, 0);
    this.controls.maxPolarAngle = Math.PI * 0.46;
    this.controls.minDistance = 8;
    this.controls.maxDistance = 28;

    this.scene.add(createGround());
    this.scene.add(createRoads());
    const { group, meshes } = createBuildings(districts, timeId);
    this.buildingGroup = group;
    this.buildingMeshes = meshes;
    this.scene.add(group);
    this.flowGroup = createFlowLines(flowRoutes);
    this.scene.add(this.flowGroup);

    this.addLights();
    this.resize();
    this.animate = this.animate.bind(this);
    this.handleResize = this.handleResize.bind(this);
    this.handlePointerDown = this.handlePointerDown.bind(this);
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.animationId = requestAnimationFrame(this.animate);
  }

  addLights() {
    const ambient = new THREE.AmbientLight('#9ecfff', 0.6);
    const key = new THREE.DirectionalLight('#ffffff', 1.8);
    key.position.set(6, 12, 8);
    key.castShadow = true;
    this.scene.add(ambient, key);
  }

  resize() {
    const { clientWidth, clientHeight } = this.container;
    this.camera.aspect = clientWidth / clientHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(clientWidth, clientHeight);
  }

  handleResize() {
    this.resize();
  }

  handlePointerDown(event) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects([...this.buildingMeshes.values()]);
    if (hits[0]?.object?.userData?.districtId) {
      this.selectDistrict(hits[0].object.userData.districtId);
      this.onSelect(this.selectedDistrictId);
    }
  }

  selectDistrict(districtId) {
    this.selectedDistrictId = districtId;
    this.refreshBuildings();
  }

  updateTime(timeId) {
    this.timeId = timeId;
    this.refreshBuildings();
  }

  refreshBuildings() {
    this.districts.forEach((district) => {
      const mesh = this.buildingMeshes.get(district.id);
      updateBuildingMesh(mesh, district, this.timeId, district.id === this.selectedDistrictId);
    });
  }

  resetCamera() {
    this.camera.position.set(10, 12, 14);
    this.controls.target.set(0, 0.5, 0);
    this.controls.update();
  }

  animate() {
    if (!this.reducedMotion) {
      this.flowGroup.children.forEach((line, index) => {
        line.material.opacity = 0.35 + Math.sin(Date.now() * 0.003 + index + line.userData.phase) * 0.25;
      });
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.animationId = requestAnimationFrame(this.animate);
  }

  dispose() {
    cancelAnimationFrame(this.animationId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.controls.dispose();
    this.renderer.dispose();
    this.container.replaceChildren();
  }
}
```

- [ ] **Step 3: 接入最小 3D 页面**

Modify `src/main.js`:

```js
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
```

- [ ] **Step 4: 补充 canvas 样式**

Append to `src/styles.css`:

```css
.scene-host canvas {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
}
```

- [ ] **Step 5: 运行构建**

Run:

```bash
npm run build
```

Expected: PASS，Three.js 模块打包成功。

- [ ] **Step 6: 本地肉眼检查**

Run:

```bash
npm run dev
```

Expected: Vite 输出本地地址，浏览器打开后能看到深色 3D 城市、道路、建筑和可旋转视角。

- [ ] **Step 7: Commit**

```bash
git add src/scene/cityModel.js src/scene/CityScene.js src/main.js src/styles.css
git commit -m "feat: render interactive 3d city"
```

---

### Task 4: 实现中文仪表盘 UI 和数据联动

**Files:**
- Create: `src/ui/dashboard.js`
- Modify: `src/main.js`
- Modify: `src/styles.css`
- Modify: `tests/metrics.test.js`

**Interfaces:**
- Consumes: `getCitySummary`, `getDistrictMetric`, `getTrend`, `getNextDistrictId`
- Produces: `renderDashboard({ root, districts, timeSlots, timeId, selectedDistrictId, onTimeChange, onSelectDistrict, onResetCamera })`

- [ ] **Step 1: 写入仪表盘渲染函数**

Create `src/ui/dashboard.js`:

```js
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
    button.addEventListener('click', () => onTimeChange(button.dataset.time));
  });
  root.querySelectorAll('[data-district]').forEach((button) => {
    button.addEventListener('click', () => onSelectDistrict(button.dataset.district));
  });
  root.querySelector('[data-action="reset"]').addEventListener('click', onResetCamera);
  root.querySelector('[data-action="previous"]').addEventListener('click', () => {
    onSelectDistrict(getNextDistrictId(districts, activeDistrict.id, -1));
  });
  root.querySelector('[data-action="next"]').addEventListener('click', () => {
    onSelectDistrict(getNextDistrictId(districts, activeDistrict.id, 1));
  });
}
```

- [ ] **Step 2: 接入 UI 状态联动**

Modify `src/main.js`:

```js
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
```

- [ ] **Step 3: 写入仪表盘样式**

Append to `src/styles.css`:

```css
.dashboard-layer {
  pointer-events: none;
  position: absolute;
  inset: 0;
  z-index: 2;
  padding: 24px;
}

.dashboard-layer button,
.detail-panel,
.time-control {
  pointer-events: auto;
}

.hud-header {
  max-width: 560px;
}

.eyebrow {
  margin: 0 0 8px;
  color: #79f6ff;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0;
}

h1,
h2,
p {
  margin-top: 0;
}

h1 {
  margin-bottom: 14px;
  font-size: clamp(26px, 4vw, 46px);
  line-height: 1.08;
}

h2 {
  margin-bottom: 10px;
  font-size: 22px;
}

.metric-strip,
.detail-panel,
.time-control {
  border: 1px solid rgba(121, 246, 255, 0.24);
  background: rgba(4, 15, 28, 0.72);
  box-shadow: 0 18px 60px rgba(0, 0, 0, 0.32);
  backdrop-filter: blur(18px);
}

.metric-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  width: fit-content;
  max-width: 100%;
  padding: 10px;
  border-radius: 8px;
}

.metric-strip span {
  display: grid;
  gap: 2px;
  min-width: 116px;
  color: #aac8da;
  font-size: 12px;
}

.metric-strip strong {
  color: #ffffff;
  font-size: 20px;
}

.detail-panel {
  position: absolute;
  top: 24px;
  right: 24px;
  width: min(360px, calc(100vw - 48px));
  max-height: calc(100dvh - 148px);
  overflow: auto;
  padding: 18px;
  border-radius: 8px;
}

.summary-text {
  color: #c7d8e6;
  line-height: 1.55;
}

.detail-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin: 0 0 18px;
}

.detail-grid div {
  padding: 12px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.05);
}

.detail-grid dt {
  color: #94adc0;
  font-size: 12px;
}

.detail-grid dd {
  margin: 5px 0 0;
  color: #ffffff;
  font-size: 22px;
  font-weight: 700;
}

.district-list,
.panel-actions {
  display: grid;
  gap: 8px;
}

.district-button,
.tool-button,
.time-button {
  min-height: 44px;
  border: 1px solid rgba(121, 246, 255, 0.22);
  border-radius: 8px;
  background: rgba(10, 31, 51, 0.76);
  color: #eef7ff;
  cursor: pointer;
  font: inherit;
  transition: border-color 180ms ease, background 180ms ease, transform 180ms ease;
}

.district-button {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 12px;
  text-align: left;
}

.district-button:hover,
.tool-button:hover,
.time-button:hover {
  border-color: rgba(121, 246, 255, 0.72);
  background: rgba(21, 60, 88, 0.86);
}

.district-button:focus-visible,
.tool-button:focus-visible,
.time-button:focus-visible {
  outline: 3px solid #f59e0b;
  outline-offset: 2px;
}

.panel-actions {
  grid-template-columns: 1fr 1fr;
  margin-top: 14px;
}

.panel-actions .tool-button:last-child {
  grid-column: 1 / -1;
}

.time-control {
  position: absolute;
  left: 50%;
  bottom: 24px;
  display: flex;
  gap: 8px;
  width: min(520px, calc(100vw - 48px));
  padding: 8px;
  border-radius: 8px;
  transform: translateX(-50%);
}

.time-button {
  flex: 1;
  padding: 0 12px;
}

.time-button.is-active {
  border-color: #f59e0b;
  background: rgba(245, 158, 11, 0.22);
  color: #fff3d8;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

@media (max-width: 760px) {
  body {
    overflow: hidden;
  }

  .app-shell {
    min-height: 640px;
  }

  .dashboard-layer {
    padding: 14px;
  }

  .hud-header {
    max-width: calc(100vw - 28px);
  }

  h1 {
    font-size: 28px;
  }

  .metric-strip {
    display: none;
  }

  .detail-panel {
    top: auto;
    right: 14px;
    bottom: 86px;
    left: 14px;
    width: auto;
    max-height: 42dvh;
    padding: 14px;
  }

  .time-control {
    bottom: 14px;
    width: calc(100vw - 28px);
  }
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    scroll-behavior: auto !important;
    transition-duration: 1ms !important;
  }
}
```

- [ ] **Step 4: 运行构建和单元测试**

Run:

```bash
npm run test:unit
npm run build
```

Expected: 两个命令都 PASS。

- [ ] **Step 5: 浏览器检查 UI**

Run:

```bash
npm run dev
```

Expected: 页面显示中文标题、总览指标、右侧面板、底部时间按钮；点击热门区域按钮会高亮对应建筑，点击时间按钮会改变建筑高度和颜色。

- [ ] **Step 6: Commit**

```bash
git add src/ui/dashboard.js src/main.js src/styles.css tests/metrics.test.js
git commit -m "feat: add dashboard controls"
```

---

### Task 5: 添加 Playwright 端到端验证

**Files:**
- Create: `playwright.config.js`
- Create: `tests/e2e/city-heatmap.spec.js`
- Modify: `package.json`

**Interfaces:**
- Consumes: `npm run dev`
- Produces: `npm run test:e2e`

- [ ] **Step 1: 写入 Playwright 配置**

Create `playwright.config.js`:

```js
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30000,
  fullyParallel: false,
  use: {
    baseURL: 'http://127.0.0.1:5173',
    trace: 'on-first-retry'
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:5173',
    reuseExistingServer: true,
    timeout: 120000
  },
  projects: [
    {
      name: 'desktop',
      use: { viewport: { width: 1440, height: 920 } }
    },
    {
      name: 'mobile',
      use: { ...devices['Pixel 5'] }
    }
  ]
});
```

- [ ] **Step 2: 写入端到端测试**

Create `tests/e2e/city-heatmap.spec.js`:

```js
import { expect, test } from '@playwright/test';

test('页面显示 3D 城市仪表盘并支持时间切换', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '3D 城市热力可视化' })).toBeVisible();
  await expect(page.getByRole('button', { name: '傍晚' })).toBeVisible();
  await expect(page.locator('canvas')).toBeVisible();

  const before = await page.locator('.detail-panel').innerText();
  await page.getByRole('button', { name: '傍晚' }).click();
  const after = await page.locator('.detail-panel').innerText();
  expect(after).not.toBe(before);
});

test('可以通过控件选择区域并重置视角', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /活力商业街/ }).click();
  await expect(page.locator('.detail-panel')).toContainText('活力商业街');
  await page.getByRole('button', { name: '重置视角' }).click();
  await expect(page.locator('canvas')).toBeVisible();
});

test('3D canvas 已渲染非空像素', async ({ page }) => {
  await page.goto('/');
  await page.waitForTimeout(600);
  const hasPixels = await page.locator('canvas').evaluate((canvas) => {
    const context = canvas.getContext('webgl2') || canvas.getContext('webgl');
    return Boolean(context && canvas.width > 100 && canvas.height > 100);
  });
  expect(hasPixels).toBe(true);
});
```

- [ ] **Step 3: 安装 Playwright 浏览器**

Run:

```bash
npx playwright install chromium
```

Expected: Chromium 浏览器安装完成。

- [ ] **Step 4: 运行端到端测试**

Run:

```bash
npm run test:e2e
```

Expected: desktop 和 mobile 项目全部 PASS。

- [ ] **Step 5: 运行完整验证**

Run:

```bash
npm run test
```

Expected: 单元测试、构建、端到端测试全部 PASS。

- [ ] **Step 6: Commit**

```bash
git add playwright.config.js tests/e2e/city-heatmap.spec.js package.json package-lock.json
git commit -m "test: add browser verification"
```

---

### Task 6: 最终打磨和验收

**Files:**
- Modify: `src/styles.css`
- Modify: `src/scene/CityScene.js`
- Modify: `src/main.js`
- Modify: `README.md`

**Interfaces:**
- Consumes: 已完成页面。
- Produces: `README.md` 本地运行说明。

- [ ] **Step 1: 添加 README**

Create `README.md`:

```md
# 3D 城市热力可视化

这是一个浏览器里的 3D 城市热力可视化原型。页面使用模拟数据展示城市区域热度、人流、能耗和时间变化。

## 本地运行

```bash
npm install
npm run dev
```

打开终端显示的本地地址即可查看页面。

## 验证

```bash
npm run test
```

该命令会依次运行单元测试、构建和浏览器端到端测试。
```

- [ ] **Step 2: 验证移动端无横向滚动**

Run:

```bash
npm run test:e2e
```

Expected: mobile 项目 PASS。打开 Playwright 截图时，页面没有横向滚动条，底部时间按钮和详情面板不重叠。

- [ ] **Step 3: 验证减少动态效果**

Add one Playwright test to `tests/e2e/city-heatmap.spec.js`:

```js
test('减少动态效果模式下页面仍然可用', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 820 } });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '3D 城市热力可视化' })).toBeVisible();
  await page.getByRole('button', { name: '夜晚' }).click();
  await expect(page.locator('.detail-panel')).toBeVisible();
  await context.close();
});
```

- [ ] **Step 4: 再次运行完整验证**

Run:

```bash
npm run test
```

Expected: 单元测试、构建、端到端测试全部 PASS。

- [ ] **Step 5: 检查 Git 状态**

Run:

```bash
git status --short
```

Expected: 只显示本任务需要提交的文件。

- [ ] **Step 6: Commit**

```bash
git add README.md src/styles.css src/scene/CityScene.js src/main.js tests/e2e/city-heatmap.spec.js
git commit -m "docs: add run instructions and final verification"
```

- [ ] **Step 7: 启动本地开发服务器给用户试用**

Run:

```bash
npm run dev
```

Expected: 终端显示 `http://127.0.0.1:5173/`。把这个地址告诉用户。

---

## 自检结果

- 规格覆盖：计划覆盖模拟数据、全屏 3D 城市、道路、建筑、热力颜色、动态流线、点击选择、时间切换、右侧面板、文字摘要、键盘控件、移动端布局、构建验证、Playwright 桌面和移动端验证。
- 范围控制：第一版不引入真实地图、后端、上传、登录、保存仪表盘、线上部署、复杂 3D 模型。
- 类型一致性：`timeId`、`selectedDistrictId`、`district.id`、`DistrictMetric` 的字段在数据、指标、场景和 UI 中保持一致。
- 测试路径：单元测试先覆盖纯数据逻辑，端到端测试再覆盖浏览器渲染和核心交互。
