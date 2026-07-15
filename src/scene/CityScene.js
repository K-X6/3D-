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
