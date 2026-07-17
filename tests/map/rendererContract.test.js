import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  REQUIRED_RENDERER_METHODS,
  ThreeMapRenderer,
  normalizeRendererView
} from '../../src/map/ThreeMapRenderer.js';

const REQUIRED_METHODS = [
  'setScope',
  'setSelection',
  'focusRegion',
  'resetView',
  'getRegionScreenPoint',
  'getDiagnostics',
  'dispose'
];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ThreeMapRenderer contract', () => {
  it('exports the exact required renderer methods in contract order', () => {
    expect(REQUIRED_RENDERER_METHODS).toStrictEqual(REQUIRED_METHODS);
  });

  it('implements every required method on the renderer prototype', () => {
    for (const method of REQUIRED_RENDERER_METHODS) {
      expect(ThreeMapRenderer.prototype[method], method).toBeTypeOf('function');
    }
  });

  it('rejects duplicate business-region adcodes', () => {
    const view = rendererView([
      region('440100'),
      region('440100')
    ]);

    expect(() => normalizeRendererView(view)).toThrow(/duplicate.*440100/i);
  });

  it('rejects a business region missing from the GeoJSON', () => {
    const view = rendererView([region('440300')]);

    expect(() => normalizeRendererView(view)).toThrow(/440300.*GeoJSON/i);
  });

  it('accepts GeoJSON features that are absent from the business regions', () => {
    const view = rendererView([region('440100')]);

    expect(normalizeRendererView(view)).toEqual(view);
  });

  it('aggregates meshes from every feature sharing an adcode', () => {
    const renderer = rendererPrototypeHarness();
    const view = {
      geoJson: {
        type: 'FeatureCollection',
        features: [
          polygonFeature('440100'),
          polygonFeature('440100', 2)
        ]
      },
      regions: [region('440100')]
    };

    renderer.setScope(view);

    expect(renderer.regionMeshes.get('440100')).toHaveLength(2);
    expect(renderer.getDiagnostics()).toEqual(expect.objectContaining({
      regionCount: 1,
      meshCount: 2
    }));
  });

  it('keeps tiny MultiPolygon members visible without business height input', () => {
    const renderer = rendererPrototypeHarness();
    const view = {
      geoJson: {
        type: 'FeatureCollection',
        features: [{
          type: 'Feature',
          properties: { adcode: '460000' },
          geometry: {
            type: 'MultiPolygon',
            coordinates: [
              [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]],
              [[[20, 0], [20.1, 0], [20.1, 0.1], [20, 0.1], [20, 0]]]
            ]
          }
        }]
      },
      regions: [region('460000')]
    };

    renderer.setScope(view);

    expect(renderer.meshOptions).toHaveLength(2);
    expect(renderer.meshOptions.every((options) => !Object.hasOwn(options, 'height'))).toBe(true);
  });

  it('uses the same shallow depth for hot and cold regions', () => {
    const renderer = Object.assign(Object.create(ThreeMapRenderer.prototype), {
      renderer: { shadowMap: { enabled: true } }
    });
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(4, 0);
    shape.lineTo(4, 3);
    shape.lineTo(0, 3);

    const hot = renderer.createRegionMesh({
      shape,
      adcode: '460000',
      color: '#dd4b39',
      interactive: true
    });
    const cold = renderer.createRegionMesh({
      shape,
      adcode: '110000',
      color: '#2878c8',
      interactive: true
    });
    hot.geometry.computeBoundingBox();
    cold.geometry.computeBoundingBox();

    expect(hot.geometry.boundingBox.max.z).toBeCloseTo(0.18, 5);
    expect(cold.geometry.boundingBox.max.z).toBeCloseTo(0.18, 5);

    hot.geometry.dispose();
    hot.material.dispose();
    hot.children[0].geometry.dispose();
    hot.children[0].material.dispose();
    cold.geometry.dispose();
    cold.material.dispose();
    cold.children[0].geometry.dispose();
    cold.children[0].material.dispose();
  });

  it('draws administrative boundaries only on the top face of extruded regions', () => {
    const renderer = Object.assign(Object.create(ThreeMapRenderer.prototype), {
      renderer: { shadowMap: { enabled: true } }
    });
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(4, 0);
    shape.lineTo(4, 3);
    shape.lineTo(0, 3);
    const depth = 0.18;

    const mesh = renderer.createRegionMesh({
      shape,
      adcode: '440100',
      color: '#f97316',
      interactive: true
    });
    const boundary = mesh.children.find((child) => child.isLineSegments);
    boundary.geometry.computeBoundingBox();

    expect(boundary.geometry.boundingBox.min.z + boundary.position.z).toBeCloseTo(depth, 2);
    expect(boundary.geometry.boundingBox.max.z + boundary.position.z).toBeCloseTo(depth, 2);

    mesh.geometry.dispose();
    mesh.material.dispose();
    boundary.geometry.dispose();
    boundary.material.dispose();
  });

  it('keeps the committed scope when a later scope fails during mesh construction', () => {
    const renderer = rendererPrototypeHarness();
    renderer.setScope(rendererView([region('440100')]));
    renderer.selectedAdcode = '440100';

    const committedGroup = renderer.mapGroup;
    const committedIndex = renderer.regionMeshes;
    const committedMesh = committedIndex.get('440100')[0];
    const committedGeometryDispose = vi.spyOn(committedMesh.geometry, 'dispose');
    const committedMaterialDispose = vi.spyOn(committedMesh.material, 'dispose');
    renderer.createdMeshes.length = 0;

    const failingView = {
      geoJson: {
        type: 'FeatureCollection',
        features: [
          polygonFeature('440100'),
          degeneratePolygonFeature('440200')
        ]
      },
      regions: [region('440100')]
    };

    expect(() => renderer.setScope(failingView)).toThrow(/three distinct points/i);

    const temporaryMesh = renderer.createdMeshes[0];
    expect(renderer.mapGroup).toBe(committedGroup);
    expect(renderer.regionMeshes).toBe(committedIndex);
    expect(renderer.selectedAdcode).toBe('440100');
    expect(renderer.scene.children).toContain(committedGroup);
    expect(committedGeometryDispose).not.toHaveBeenCalled();
    expect(committedMaterialDispose).not.toHaveBeenCalled();
    expect(temporaryMesh.geometry.dispose).toHaveBeenCalledOnce();
    expect(temporaryMesh.material.dispose).toHaveBeenCalledOnce();
  });

  it.each([
    ['right', 2],
    ['middle', 1]
  ])('ignores the %s mouse button', (_name, button) => {
    const renderer = pointerRendererHarness();
    const target = pointerTarget();

    renderer.handlePointerDown(pointerEvent({ button, currentTarget: target }));
    renderer.handlePointerUp(pointerEvent({ button, currentTarget: target }));

    expect(renderer.onSelect).not.toHaveBeenCalled();
    expect(renderer.raycaster.setFromCamera).not.toHaveBeenCalled();
  });

  it('cancels a pending click when a second pointer becomes active', () => {
    const renderer = pointerRendererHarness();
    const target = pointerTarget();

    renderer.handlePointerDown(pointerEvent({ pointerId: 1, currentTarget: target }));
    renderer.handlePointerDown(pointerEvent({
      pointerId: 2,
      isPrimary: false,
      currentTarget: target
    }));
    renderer.handlePointerUp(pointerEvent({
      pointerId: 2,
      isPrimary: false,
      currentTarget: target
    }));
    renderer.handlePointerUp(pointerEvent({ pointerId: 1, currentTarget: target }));

    expect(renderer.onSelect).not.toHaveBeenCalled();
    expect(renderer.raycaster.setFromCamera).not.toHaveBeenCalled();
  });

  it('clears pending pointer state on cancel and lost capture', () => {
    const renderer = pointerRendererHarness();
    const target = pointerTarget();

    renderer.handlePointerDown(pointerEvent({ pointerId: 1, currentTarget: target }));
    renderer.handlePointerCancel(pointerEvent({ pointerId: 1, currentTarget: target }));
    expect(renderer.pointerDown).toBeNull();

    renderer.handlePointerDown(pointerEvent({ pointerId: 2, currentTarget: target }));
    renderer.handleLostPointerCapture(pointerEvent({ pointerId: 2, currentTarget: target }));
    expect(renderer.pointerDown).toBeNull();
  });

  it('recomputes the default camera fit after a wide-to-narrow resize without moving the current camera', () => {
    vi.stubGlobal('window', {
      devicePixelRatio: 1,
      innerWidth: 1200,
      requestAnimationFrame: vi.fn()
    });
    const mapGroup = new THREE.Group();
    const mapMesh = new THREE.Mesh(new THREE.BoxGeometry(20, 1, 10));
    mapGroup.add(mapMesh);
    const scene = new THREE.Scene();
    scene.add(mapGroup);
    const container = { clientWidth: 1200, clientHeight: 600 };
    const camera = new THREE.PerspectiveCamera(45, 2, 0.1, 200);
    const renderer = Object.assign(Object.create(ThreeMapRenderer.prototype), {
      camera,
      container,
      controls: { target: new THREE.Vector3(), update: vi.fn() },
      defaultView: null,
      disposed: false,
      mapGroup,
      regionMeshes: new Map([['440100', [mapMesh]]]),
      renderer: {
        setPixelRatio: vi.fn(),
        setSize: vi.fn(),
        shadowMap: { enabled: true }
      },
      scene,
      requestRender: vi.fn()
    });

    renderer.fitCameraToMap();
    const wideDistance = renderer.defaultView.position.distanceTo(renderer.defaultView.target);
    const elevation = renderer.defaultView.position.y - renderer.defaultView.target.y;
    const depthOffset = renderer.defaultView.position.z - renderer.defaultView.target.z;
    expect(elevation / depthOffset).toBeGreaterThanOrEqual(3);
    camera.position.set(40, 30, 20);
    renderer.controls.target.set(4, 3, 2);
    const manualPosition = camera.position.clone();
    const manualTarget = renderer.controls.target.clone();

    container.clientWidth = 400;
    window.innerWidth = 400;
    renderer.resize();

    const narrowDistance = renderer.defaultView.position.distanceTo(renderer.defaultView.target);
    expect(narrowDistance).toBeGreaterThan(wideDistance);
    expect(camera.position).toEqual(manualPosition);
    expect(renderer.controls.target).toEqual(manualTarget);
    expect(renderer.renderer.shadowMap.enabled).toBe(false);
    expect(mapMesh.castShadow).toBe(false);
    expect(mapMesh.receiveShadow).toBe(false);

    container.clientWidth = 1200;
    window.innerWidth = 1200;
    renderer.resize();
    expect(renderer.renderer.shadowMap.enabled).toBe(true);
    expect(mapMesh.castShadow).toBe(true);
    expect(mapMesh.receiveShadow).toBe(true);

    renderer.reducedMotion = true;
    renderer.resetView();
    expect(camera.position).toEqual(renderer.defaultView.position);
    mapMesh.geometry.dispose();
  });
});

function rendererView(regions) {
  return {
    geoJson: {
      type: 'FeatureCollection',
      features: [polygonFeature('440100'), polygonFeature('440200')]
    },
    regions
  };
}

function region(adcode, overrides = {}) {
  return {
    adcode,
    color: '#e95d39',
    selected: false,
    ...overrides
  };
}

function polygonFeature(adcode, longitudeOffset = 0) {
  return {
    type: 'Feature',
    properties: { adcode },
    geometry: {
      type: 'Polygon',
      coordinates: [[
        [113 + longitudeOffset, 23],
        [114 + longitudeOffset, 23],
        [114 + longitudeOffset, 24],
        [113 + longitudeOffset, 24],
        [113 + longitudeOffset, 23]
      ]]
    }
  };
}

function degeneratePolygonFeature(adcode) {
  return {
    type: 'Feature',
    properties: { adcode },
    geometry: {
      type: 'Polygon',
      coordinates: [[
        [113, 23],
        [113, 23],
        [114, 24],
        [113, 23]
      ]]
    }
  };
}

function rendererPrototypeHarness() {
  const scene = new THREE.Scene();
  const mapGroup = new THREE.Group();
  scene.add(mapGroup);
  const renderer = Object.assign(Object.create(ThreeMapRenderer.prototype), {
    createdMeshes: [],
    meshOptions: [],
    regionMeshes: new Map(),
    mapGroup,
    scene,
    renderer: {
      info: {
        render: { triangles: 0, calls: 0 },
        memory: { geometries: 0, textures: 0 }
      }
    },
    createRegionMesh: (options) => {
      const { adcode, interactive } = options;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
      mesh.userData.adcode = adcode;
      mesh.userData.interactive = interactive;
      vi.spyOn(mesh.geometry, 'dispose');
      vi.spyOn(mesh.material, 'dispose');
      renderer.meshOptions.push(options);
      renderer.createdMeshes.push(mesh);
      return mesh;
    },
    fitCameraToMap: vi.fn(),
    requestRender: vi.fn(),
    setSelection: vi.fn()
  });
  return renderer;
}

function pointerRendererHarness() {
  const interactiveMesh = { userData: { adcode: '440100', interactive: true } };
  return Object.assign(Object.create(ThreeMapRenderer.prototype), {
    activePointerIds: new Set(),
    camera: {},
    onSelect: vi.fn(),
    pointer: { set: vi.fn() },
    pointerDown: null,
    raycaster: {
      intersectObjects: vi.fn(() => [{ object: interactiveMesh }]),
      setFromCamera: vi.fn()
    },
    regionMeshes: new Map([['440100', [interactiveMesh]]]),
    renderer: {
      domElement: {
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 })
      }
    }
  });
}

function pointerTarget() {
  return {
    releasePointerCapture: vi.fn(),
    setPointerCapture: vi.fn()
  };
}

function pointerEvent(overrides = {}) {
  return {
    button: 0,
    clientX: 20,
    clientY: 20,
    currentTarget: pointerTarget(),
    isPrimary: true,
    pointerId: 1,
    ...overrides
  };
}
