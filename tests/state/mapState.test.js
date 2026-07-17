import { describe, expect, it } from 'vitest';
import { createInitialMapState, reduceMapState } from '../../src/state/mapState.js';

describe('map navigation state', () => {
  it('creates the documented initial state', () => {
    expect(createInitialMapState()).toEqual({
      committedPath: ['100000'],
      pendingPath: null,
      navigationId: 0,
      selectedAdcode: null,
      cameraHistory: [],
      focusReturnTarget: null,
      cruiseEnabled: false,
      cruiseSessionId: 0,
      error: null
    });
  });

  it('starts navigation with a copied pending path and stops cruise', () => {
    const state = {
      ...createInitialMapState(),
      committedPath: ['100000', '440000'],
      cruiseEnabled: true,
      cruiseSessionId: 4
    };
    const targetPath = ['100000', '440000', '440100'];
    const next = reduceMapState(state, {
      type: 'NAVIGATE_START',
      targetPath,
      focusReturnTarget: { adcode: '440106' }
    });

    expect(next).toMatchObject({
      committedPath: ['100000', '440000'],
      pendingPath: targetPath,
      navigationId: 1,
      cruiseEnabled: false,
      cruiseSessionId: 4,
      focusReturnTarget: { adcode: '440106' },
      error: null
    });
    expect(next.pendingPath).not.toBe(targetPath);
    expect(next.committedPath).not.toBe(state.committedPath);
  });

  it('commits only a navigation with the current id and records its camera pose', () => {
    const state = reduceMapState(createInitialMapState(), {
      type: 'NAVIGATE_START',
      targetPath: ['100000', '440000'],
      focusReturnTarget: null
    });
    const path = ['100000', '440000'];
    const cameraPose = { position: [1, 2, 3], target: [0, 0, 0] };
    const next = reduceMapState(state, {
      type: 'NAVIGATE_COMMIT',
      navigationId: state.navigationId,
      path,
      selectedAdcode: '440000',
      cameraPose
    });

    expect(next).toMatchObject({
      committedPath: path,
      pendingPath: null,
      selectedAdcode: '440000',
      error: null
    });
    expect(next.committedPath).not.toBe(path);
    expect(next.cameraHistory).toEqual([cameraPose]);
    expect(next.cameraHistory).not.toBe(state.cameraHistory);
  });

  it('returns the exact same state for stale commit and fail actions', () => {
    const state = { ...createInitialMapState(), navigationId: 3 };

    expect(
      reduceMapState(state, {
        type: 'NAVIGATE_COMMIT',
        navigationId: 2,
        path: ['100000'],
        selectedAdcode: '100000',
        cameraPose: null
      })
    ).toBe(state);
    expect(
      reduceMapState(state, {
        type: 'NAVIGATE_FAIL',
        navigationId: 2,
        operation: 'load',
        targetAdcode: '440000',
        message: 'stale'
      })
    ).toBe(state);
  });

  it('fails current navigation without changing committed path or selection', () => {
    const state = {
      ...createInitialMapState(),
      committedPath: ['100000', '440000'],
      pendingPath: ['100000', '440000', '440100'],
      navigationId: 2,
      selectedAdcode: '440000'
    };
    const next = reduceMapState(state, {
      type: 'NAVIGATE_FAIL',
      navigationId: 2,
      operation: 'load-scope',
      targetAdcode: '440100',
      message: 'network error'
    });

    expect(next.pendingPath).toBeNull();
    expect(next.committedPath).toEqual(state.committedPath);
    expect(next.committedPath).not.toBe(state.committedPath);
    expect(next.selectedAdcode).toBe('440000');
    expect(next.error).toEqual({
      operation: 'load-scope',
      targetAdcode: '440100',
      message: 'network error'
    });
    expect(next.error).not.toBe(state.error);
  });

  it('selects a region without changing the committed path', () => {
    const state = createInitialMapState();
    const next = reduceMapState(state, { type: 'SELECT_REGION', selectedAdcode: '440106' });

    expect(next.selectedAdcode).toBe('440106');
    expect(next.committedPath).toEqual(state.committedPath);
  });

  it('starts drill-down only when its target is the selected region', () => {
    const selected = reduceMapState(createInitialMapState(), {
      type: 'SELECT_REGION',
      selectedAdcode: '440000'
    });
    const rejected = reduceMapState(selected, {
      type: 'DRILL_DOWN',
      adcode: '110000',
      targetPath: ['100000', '110000'],
      focusReturnTarget: { type: 'drill', adcode: '110000' }
    });
    const accepted = reduceMapState(selected, {
      type: 'DRILL_DOWN',
      adcode: '440000',
      targetPath: ['100000', '440000'],
      focusReturnTarget: { type: 'drill', adcode: '440000' }
    });

    expect(rejected).toBe(selected);
    expect(accepted).toMatchObject({
      navigationId: selected.navigationId + 1,
      pendingPath: ['100000', '440000'],
      selectedAdcode: '440000'
    });
  });

  it('resets navigation to the root and changes the cruise session', () => {
    const state = {
      ...createInitialMapState(),
      committedPath: ['100000', '440000'],
      pendingPath: ['100000', '440000', '440100'],
      selectedAdcode: '440000',
      cameraHistory: [{ position: [1, 2, 3] }],
      focusReturnTarget: { adcode: '440000' },
      cruiseEnabled: true,
      cruiseSessionId: 7,
      error: { operation: 'load', targetAdcode: '440100', message: 'failed' }
    };
    const next = reduceMapState(state, { type: 'RESET' });

    expect(next).toMatchObject({
      committedPath: ['100000'],
      pendingPath: null,
      selectedAdcode: null,
      cameraHistory: [],
      focusReturnTarget: null,
      cruiseEnabled: false,
      cruiseSessionId: 8,
      error: null
    });
    expect(next.committedPath).not.toBe(state.committedPath);
    expect(next.cameraHistory).not.toBe(state.cameraHistory);
  });

  it('increments cruise session for every SET_CRUISE action', () => {
    const state = createInitialMapState();
    const enabled = reduceMapState(state, { type: 'SET_CRUISE', enabled: true });
    const disabled = reduceMapState(enabled, { type: 'SET_CRUISE', enabled: false });

    expect(enabled).toMatchObject({ cruiseEnabled: true, cruiseSessionId: 1 });
    expect(disabled).toMatchObject({ cruiseEnabled: false, cruiseSessionId: 2 });
  });
});
