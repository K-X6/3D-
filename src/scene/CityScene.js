import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  createBuildings,
  createFlowLines,
  createGround,
  createRoads,
  createSelectionHalo,
  updateBuildingMesh
} from './cityModel.js';

export class CityScene {
  constructor({ container, districts, flowRoutes, timeId, reducedMotion, onSelect, onFrame, onUserCameraInteraction }) {
    this.container = container;
    this.districts = districts;
    this.timeId = timeId;
    this.reducedMotion = reducedMotion;
    this.onSelect = onSelect;
    this.onFrame = onFrame ?? (() => {});
    this.onUserCameraInteraction = onUserCameraInteraction ?? (() => {});
    this.selectedDistrictId = null;
    this.cameraGoal = null;
    this.pointer = new THREE.Vector2();
    this.raycaster = new THREE.Raycaster();
    this.pointerDownPosition = null;
    this.pointerDownId = null;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#06111f');
    this.scene.fog = new THREE.Fog('#06111f', 18, 36);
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
    this.selectionHalo = createSelectionHalo();
    this.scene.add(this.selectionHalo);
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
    this.handlePointerUp = this.handlePointerUp.bind(this);
    this.handlePointerCancel = this.handlePointerCancel.bind(this);
    this.handleControlStart = this.handleControlStart.bind(this);
    window.addEventListener('resize', this.handleResize);
    this.controls.addEventListener('start', this.handleControlStart);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('pointercancel', this.handlePointerCancel);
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
    this.pointerDownPosition = { x: event.clientX, y: event.clientY };
    this.pointerDownId = event.pointerId;
    event.currentTarget?.setPointerCapture?.(event.pointerId);
  }

  handlePointerUp(event) {
    if (!this.pointerDownPosition || event.pointerId !== this.pointerDownId) {
      return;
    }

    const deltaX = event.clientX - this.pointerDownPosition.x;
    const deltaY = event.clientY - this.pointerDownPosition.y;
    const isClick = Math.hypot(deltaX, deltaY) <= 6;
    this.pointerDownPosition = null;
    this.pointerDownId = null;
    event.currentTarget?.releasePointerCapture?.(event.pointerId);

    if (!isClick) {
      return;
    }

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

  handlePointerCancel(event) {
    if (event.pointerId === this.pointerDownId) {
      this.pointerDownPosition = null;
      this.pointerDownId = null;
    }
  }

  handleControlStart() {
    this.cameraGoal = null;
    this.onUserCameraInteraction();
  }

  selectDistrict(districtId) {
    this.selectedDistrictId = districtId;
    this.refreshBuildings();
    this.updateSelectionHalo();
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

  updateSelectionHalo() {
    const district = this.districts.find((item) => item.id === this.selectedDistrictId);
    if (!district) {
      this.selectionHalo.visible = false;
      return;
    }

    const baseScale = Math.max(district.width, district.depth) * 0.72;
    this.selectionHalo.position.set(district.x, 0.14, district.z);
    this.selectionHalo.scale.set(baseScale, baseScale, 1);
    this.selectionHalo.userData.baseScale = baseScale;
    this.selectionHalo.visible = true;
  }

  resetCamera() {
    this.cameraGoal = null;
    this.camera.position.set(10, 12, 14);
    this.controls.target.set(0, 0.5, 0);
    this.controls.update();
  }

  focusDistrict(districtId) {
    const district = this.districts.find((item) => item.id === districtId);
    if (!district) {
      return;
    }

    const cameraHeight = Math.max(8, district.baseHeight + 7);
    this.cameraGoal = {
      position: new THREE.Vector3(district.x + 7, cameraHeight, district.z + 9),
      target: new THREE.Vector3(district.x, 1.2, district.z)
    };
  }

  updateCameraGoal() {
    if (!this.cameraGoal) {
      return;
    }

    this.camera.position.lerp(this.cameraGoal.position, 0.075);
    this.controls.target.lerp(this.cameraGoal.target, 0.075);

    if (
      this.camera.position.distanceTo(this.cameraGoal.position) < 0.04 &&
      this.controls.target.distanceTo(this.cameraGoal.target) < 0.04
    ) {
      this.camera.position.copy(this.cameraGoal.position);
      this.controls.target.copy(this.cameraGoal.target);
      this.cameraGoal = null;
    }
  }

  getFlowOpacities() {
    return this.flowGroup.children.map((line) => line.material.opacity);
  }

  getSceneDiagnostics() {
    return {
      hasFog: Boolean(this.scene.fog),
      selectedDistrictId: this.selectedDistrictId,
      selectedHaloVisible: this.selectionHalo.visible,
      selectedHaloScale: this.selectionHalo.scale.x
    };
  }

  getDistrictScreenPoint(districtId) {
    const mesh = this.buildingMeshes.get(districtId);
    if (!mesh) {
      return null;
    }

    this.scene.updateMatrixWorld(true);
    this.camera.updateMatrixWorld();
    const projected = mesh.getWorldPosition(new THREE.Vector3()).project(this.camera);
    const { width, height } = this.renderer.domElement.getBoundingClientRect();
    return {
      x: ((projected.x + 1) / 2) * width,
      y: ((1 - projected.y) / 2) * height
    };
  }

  animate() {
    if (!this.reducedMotion) {
      this.flowGroup.children.forEach((line, index) => {
        line.material.opacity = 0.35 + Math.sin(Date.now() * 0.003 + index + line.userData.phase) * 0.25;
      });
      if (this.selectionHalo.visible) {
        const pulse = 1 + Math.sin(Date.now() * 0.004) * 0.06;
        const baseScale = this.selectionHalo.userData.baseScale;
        this.selectionHalo.scale.set(baseScale * pulse, baseScale * pulse, 1);
      }
    }
    this.updateCameraGoal();
    this.controls.update();
    this.onFrame();
    this.renderer.render(this.scene, this.camera);
    this.animationId = requestAnimationFrame(this.animate);
  }

  dispose() {
    cancelAnimationFrame(this.animationId);
    window.removeEventListener('resize', this.handleResize);
    this.controls.removeEventListener('start', this.handleControlStart);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('pointercancel', this.handlePointerCancel);
    this.controls.dispose();
    const geometries = new Set();
    const materials = new Set();
    this.scene.traverse((object) => {
      if (object.geometry && !geometries.has(object.geometry)) {
        geometries.add(object.geometry);
        object.geometry.dispose();
      }
      const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
      objectMaterials.forEach((material) => {
        if (material && !materials.has(material)) {
          materials.add(material);
          material.dispose();
        }
      });
    });
    this.renderer.dispose();
    this.container.replaceChildren();
  }
}
