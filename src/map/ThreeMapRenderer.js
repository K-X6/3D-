import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createMapProjection, featureToShapes } from './geoGeometry.js';

export const REQUIRED_RENDERER_METHODS = Object.freeze([
  'setScope',
  'setSelection',
  'focusRegion',
  'resetView',
  'getRegionScreenPoint',
  'getDiagnostics',
  'dispose'
]);

const MOBILE_VIEWPORT_MAX = 760;
const CLICK_TOLERANCE = 8;
const BACKGROUND_COLOR = '#62717d';
const SELECTED_OFFSET = 0.22;
const CAMERA_ELEVATION_FACTOR = 1;
const CAMERA_DEPTH_FACTOR = 0.33;
const MIN_TEMPERATURE_EXTRUSION_AREA_RATIO = 0.01;

export function normalizeRendererView(view) {
  const featureAdcodes = new Set(
    (view?.geoJson?.features ?? []).map((feature) => String(feature?.properties?.adcode))
  );
  const regionAdcodes = new Set();

  for (const region of view?.regions ?? []) {
    const adcode = String(region?.adcode);
    if (regionAdcodes.has(adcode)) {
      throw new Error(`Duplicate renderer region adcode: ${adcode}`);
    }
    if (!featureAdcodes.has(adcode)) {
      throw new Error(`Renderer region ${adcode} is missing from GeoJSON`);
    }
    if (!Number.isFinite(region?.height)) {
      throw new Error(`Renderer region ${adcode} must have a finite height`);
    }
    regionAdcodes.add(adcode);
  }

  return view;
}

export class ThreeMapRenderer {
  constructor({ container, reducedMotion, onSelect, onCameraInteraction }) {
    this.container = container;
    this.reducedMotion = Boolean(reducedMotion);
    this.onSelect = onSelect ?? (() => {});
    this.onCameraInteraction = onCameraInteraction ?? (() => {});
    this.selectedAdcode = null;
    this.regionMeshes = new Map();
    this.cameraGoal = null;
    this.defaultView = null;
    this.activePointerIds = new Set();
    this.pointerDown = null;
    this.animationId = null;
    this.selectionAnimating = false;
    this.disposed = false;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#10171d');
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
    this.camera.position.set(0, 16, 9);
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.mapGroup = new THREE.Group();
    this.mapGroup.name = 'administrative-map';
    this.scene.add(this.mapGroup);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.42;
    this.controls.minDistance = 4;
    this.controls.maxDistance = 80;
    this.controls.target.set(0, 0, 0);

    this.addLights();
    this.frame = this.frame.bind(this);
    this.handleResize = this.handleResize.bind(this);
    this.handlePointerDown = this.handlePointerDown.bind(this);
    this.handlePointerUp = this.handlePointerUp.bind(this);
    this.handlePointerCancel = this.handlePointerCancel.bind(this);
    this.handleLostPointerCapture = this.handleLostPointerCapture.bind(this);
    this.handleControlStart = this.handleControlStart.bind(this);
    this.handleControlChange = this.handleControlChange.bind(this);

    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('pointercancel', this.handlePointerCancel);
    this.renderer.domElement.addEventListener('lostpointercapture', this.handleLostPointerCapture);
    this.controls.addEventListener('start', this.handleControlStart);
    this.controls.addEventListener('change', this.handleControlChange);

    this.resize();
  }

  setScope(view) {
    const normalizedView = normalizeRendererView(view);
    const projection = createMapProjection(normalizedView.geoJson);
    const regions = new Map(
      normalizedView.regions.map((region) => [String(region.adcode), region])
    );
    const nextGroup = new THREE.Group();
    nextGroup.name = 'administrative-map';
    const nextRegionMeshes = new Map();

    try {
      for (const feature of normalizedView.geoJson.features) {
        const adcode = String(feature.properties.adcode);
        const region = regions.get(adcode);
        const interactive = Boolean(region);
        const height = region?.height ?? 0;
        const shapes = featureToShapes(feature, projection);
        const shapeAreas = shapes.map((shape) => Math.abs(THREE.ShapeUtils.area(shape.getPoints())));
        const largestShapeArea = shapeAreas.reduce((maximum, area) => Math.max(maximum, area), 0);
        const minimumExtrusionArea = largestShapeArea * MIN_TEMPERATURE_EXTRUSION_AREA_RATIO;
        const meshes = shapes.map((shape, index) => this.createRegionMesh({
          shape,
          adcode,
          color: region?.color ?? BACKGROUND_COLOR,
          height: shapeAreas[index] >= minimumExtrusionArea ? height : 0,
          interactive
        }));

        for (const mesh of meshes) nextGroup.add(mesh);
        const existingMeshes = nextRegionMeshes.get(adcode);
        if (existingMeshes) {
          existingMeshes.push(...meshes);
        } else {
          nextRegionMeshes.set(adcode, meshes);
        }
      }
    } catch (error) {
      disposeObjectResources(nextGroup);
      nextGroup.clear();
      throw error;
    }

    this.commitScope(nextGroup, nextRegionMeshes);
    this.fitCameraToMap();

    const selectedRegion = normalizedView.regions.find((region) => region.selected);
    this.setSelection(selectedRegion?.adcode ?? null);
    this.requestRender();
  }

  commitScope(nextGroup, nextRegionMeshes) {
    const previousGroup = this.mapGroup;
    const previousRegionMeshes = this.regionMeshes;

    this.scene.remove(previousGroup);
    this.mapGroup = nextGroup;
    this.regionMeshes = nextRegionMeshes;
    this.selectedAdcode = null;
    this.cameraGoal = null;
    this.defaultView = null;
    this.selectionAnimating = false;
    this.scene.add(nextGroup);

    disposeObjectResources(previousGroup);
    previousGroup.clear();
    previousRegionMeshes.clear();
  }

  setSelection(adcode) {
    const nextAdcode = adcode == null ? null : String(adcode);
    const nextMeshes = nextAdcode == null ? null : this.regionMeshes.get(nextAdcode);
    this.selectedAdcode = nextMeshes?.some((mesh) => mesh.userData.interactive)
      ? nextAdcode
      : null;
    this.selectionAnimating = false;

    for (const [regionAdcode, meshes] of this.regionMeshes) {
      const selected = regionAdcode === this.selectedAdcode;
      for (const mesh of meshes) {
        mesh.material.emissive.set(selected ? mesh.material.color : '#000000');
        mesh.material.emissiveIntensity = selected ? 0.38 : 0;
        mesh.userData.targetY = selected ? SELECTED_OFFSET : 0;
        if (this.reducedMotion) {
          mesh.position.y = mesh.userData.targetY;
        } else if (Math.abs(mesh.position.y - mesh.userData.targetY) > 0.001) {
          this.selectionAnimating = true;
        }
      }
    }

    this.requestRender();
  }

  focusRegion(adcode) {
    const meshes = this.regionMeshes.get(String(adcode));
    if (!meshes?.length) return;

    const bounds = new THREE.Box3();
    for (const mesh of meshes) bounds.expandByObject(mesh);
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    const distance = this.getCameraDistance(size, 1.7);
    const goal = {
      position: new THREE.Vector3(
        center.x,
        center.y + distance * CAMERA_ELEVATION_FACTOR,
        center.z + distance * CAMERA_DEPTH_FACTOR
      ),
      target: center
    };

    if (this.reducedMotion) {
      this.applyCameraView(goal);
      this.cameraGoal = null;
    } else {
      this.cameraGoal = goal;
    }
    this.requestRender();
  }

  resetView() {
    if (!this.defaultView) return;

    if (this.reducedMotion) {
      this.applyCameraView(this.defaultView);
      this.cameraGoal = null;
    } else {
      this.cameraGoal = cloneCameraView(this.defaultView);
    }
    this.requestRender();
  }

  getRegionScreenPoint(adcode) {
    const meshes = this.regionMeshes.get(String(adcode));
    if (!meshes?.length) return null;

    this.scene.updateMatrixWorld(true);
    this.camera.updateMatrixWorld();
    const bounds = new THREE.Box3();
    for (const mesh of meshes) bounds.expandByObject(mesh);
    const point = bounds.getCenter(new THREE.Vector3()).project(this.camera);
    const { width, height } = this.renderer.domElement.getBoundingClientRect();

    return {
      x: ((point.x + 1) / 2) * width,
      y: ((1 - point.y) / 2) * height
    };
  }

  getDiagnostics() {
    return {
      regionCount: this.regionMeshes.size,
      meshCount: [...this.regionMeshes.values()].reduce((count, meshes) => count + meshes.length, 0),
      selectedAdcode: this.selectedAdcode,
      triangles: this.renderer.info.render.triangles,
      calls: this.renderer.info.render.calls,
      geometryCount: this.renderer.info.memory.geometries,
      textureCount: this.renderer.info.memory.textures
    };
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;

    if (this.animationId !== null) {
      window.cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('pointercancel', this.handlePointerCancel);
    this.renderer.domElement.removeEventListener('lostpointercapture', this.handleLostPointerCapture);
    this.controls.removeEventListener('start', this.handleControlStart);
    this.controls.removeEventListener('change', this.handleControlChange);
    this.controls.dispose();
    disposeObjectResources(this.scene);
    this.scene.clear();
    this.regionMeshes.clear();
    this.activePointerIds.clear();
    this.pointerDown = null;
    this.renderer.dispose();
    this.container.replaceChildren();
  }

  addLights() {
    const ambient = new THREE.HemisphereLight('#d7ecff', '#31404a', 1.25);
    const key = new THREE.DirectionalLight('#ffffff', 2.1);
    key.position.set(8, 16, 10);
    key.castShadow = true;
    this.scene.add(ambient, key);
  }

  createRegionMesh({ shape, adcode, color, height, interactive }) {
    const depth = 0.25 + height;
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: false
    });
    const material = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.72,
      metalness: 0.04
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.castShadow = this.renderer.shadowMap.enabled;
    mesh.receiveShadow = this.renderer.shadowMap.enabled;
    mesh.userData.adcode = adcode;
    mesh.userData.interactive = interactive;
    mesh.userData.targetY = 0;

    const topGeometry = new THREE.ShapeGeometry(shape);
    const boundaryGeometry = new THREE.EdgesGeometry(topGeometry);
    topGeometry.dispose();
    const boundary = new THREE.LineSegments(
      boundaryGeometry,
      new THREE.LineBasicMaterial({ color: '#c8d0d5', transparent: true, opacity: 0.58 })
    );
    boundary.position.z = depth + 0.002;
    boundary.userData.interactive = false;
    boundary.renderOrder = 2;
    mesh.add(boundary);
    return mesh;
  }

  fitCameraToMap({ applyView = true } = {}) {
    this.scene.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(this.mapGroup);
    if (bounds.isEmpty()) return;

    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    const distance = this.getCameraDistance(size, 1.25);
    this.defaultView = {
      position: new THREE.Vector3(
        center.x,
        center.y + distance * CAMERA_ELEVATION_FACTOR,
        center.z + distance * CAMERA_DEPTH_FACTOR
      ),
      target: center
    };
    if (applyView) {
      this.cameraGoal = null;
      this.applyCameraView(this.defaultView);
    }
  }

  getCameraDistance(size, padding) {
    const verticalSize = Math.max(size.z, size.y * 2, 1);
    const horizontalSize = Math.max(size.x / Math.max(this.camera.aspect, 0.1), 1);
    const halfFov = THREE.MathUtils.degToRad(this.camera.fov / 2);
    return Math.max(5, (Math.max(verticalSize, horizontalSize) * padding) / (2 * Math.tan(halfFov)));
  }

  applyCameraView(view) {
    this.camera.position.copy(view.position);
    this.controls.target.copy(view.target);
    this.camera.updateProjectionMatrix();
    this.controls.update();
  }

  resize() {
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    const mobile = window.innerWidth <= MOBILE_VIEWPORT_MAX;
    const pixelRatioCap = mobile ? 1.5 : 2;
    const shadowsEnabled = !mobile;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap));
    this.renderer.shadowMap.enabled = shadowsEnabled;
    for (const meshes of this.regionMeshes.values()) {
      for (const mesh of meshes) {
        mesh.castShadow = shadowsEnabled;
        mesh.receiveShadow = shadowsEnabled;
      }
    }
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.fitCameraToMap({ applyView: false });
    this.renderer.setSize(width, height, false);
    this.requestRender();
  }

  handleResize() {
    this.resize();
  }

  handlePointerDown(event) {
    this.activePointerIds.add(event.pointerId);
    if (this.activePointerIds.size > 1 || !event.isPrimary || event.button !== 0) {
      this.pointerDown = null;
      return;
    }

    this.pointerDown = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget?.setPointerCapture?.(event.pointerId);
  }

  handlePointerUp(event) {
    this.activePointerIds.delete(event.pointerId);
    if (!this.pointerDown || event.pointerId !== this.pointerDown.pointerId) return;

    const distance = Math.hypot(
      event.clientX - this.pointerDown.x,
      event.clientY - this.pointerDown.y
    );
    this.pointerDown = null;
    event.currentTarget?.releasePointerCapture?.(event.pointerId);
    if (!event.isPrimary || event.button !== 0 || distance > CLICK_TOLERANCE) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const interactiveMeshes = [...this.regionMeshes.values()]
      .flat()
      .filter((mesh) => mesh.userData.interactive);
    const seenAdcodes = new Set();
    for (const hit of this.raycaster.intersectObjects(interactiveMeshes, false)) {
      const adcode = hit.object.userData.adcode;
      if (!adcode || seenAdcodes.has(adcode)) continue;
      seenAdcodes.add(adcode);
      this.onSelect(adcode);
      break;
    }
  }

  handlePointerCancel(event) {
    this.activePointerIds.delete(event.pointerId);
    if (event.pointerId !== this.pointerDown?.pointerId) return;
    this.pointerDown = null;
    event.currentTarget?.releasePointerCapture?.(event.pointerId);
  }

  handleLostPointerCapture(event) {
    this.activePointerIds.delete(event.pointerId);
    if (event.pointerId === this.pointerDown?.pointerId) {
      this.pointerDown = null;
    }
  }

  handleControlStart() {
    this.cameraGoal = null;
    this.onCameraInteraction();
  }

  handleControlChange() {
    this.requestRender();
  }

  updateCameraGoal() {
    if (!this.cameraGoal) return false;

    this.camera.position.lerp(this.cameraGoal.position, 0.12);
    this.controls.target.lerp(this.cameraGoal.target, 0.12);
    const finished = this.camera.position.distanceTo(this.cameraGoal.position) < 0.025
      && this.controls.target.distanceTo(this.cameraGoal.target) < 0.025;
    if (finished) {
      this.applyCameraView(this.cameraGoal);
      this.cameraGoal = null;
      return false;
    }
    return true;
  }

  updateSelectionAnimation() {
    if (!this.selectionAnimating) return false;

    let animating = false;
    for (const meshes of this.regionMeshes.values()) {
      for (const mesh of meshes) {
        mesh.position.y = THREE.MathUtils.lerp(mesh.position.y, mesh.userData.targetY, 0.2);
        if (Math.abs(mesh.position.y - mesh.userData.targetY) < 0.002) {
          mesh.position.y = mesh.userData.targetY;
        } else {
          animating = true;
        }
      }
    }
    this.selectionAnimating = animating;
    return animating;
  }

  requestRender() {
    if (this.disposed || this.animationId !== null) return;
    this.animationId = window.requestAnimationFrame(this.frame);
  }

  frame() {
    this.animationId = null;
    const cameraAnimating = this.updateCameraGoal();
    const selectionAnimating = this.updateSelectionAnimation();
    const controlsChanged = this.controls.update();
    this.renderer.render(this.scene, this.camera);

    if (cameraAnimating || selectionAnimating || controlsChanged) {
      this.requestRender();
    }
  }
}

function cloneCameraView(view) {
  return {
    position: view.position.clone(),
    target: view.target.clone()
  };
}

function disposeObjectResources(root) {
  const geometries = new Set();
  const materials = new Set();
  root.traverse((object) => {
    if (object.geometry && !geometries.has(object.geometry)) {
      geometries.add(object.geometry);
      object.geometry.dispose();
    }
    const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of objectMaterials) {
      if (material && !materials.has(material)) {
        materials.add(material);
        material.dispose();
      }
    }
  });
}
