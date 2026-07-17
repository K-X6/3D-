const ROOT_PATH = ['100000'];

function cloneValue(value) {
  if (Array.isArray(value)) return value.map(cloneValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, cloneValue(entry)]));
  }
  return value;
}

function copyState(state) {
  return {
    ...state,
    committedPath: cloneValue(state.committedPath),
    pendingPath: cloneValue(state.pendingPath),
    cameraHistory: cloneValue(state.cameraHistory),
    focusReturnTarget: cloneValue(state.focusReturnTarget),
    error: cloneValue(state.error)
  };
}

export function createInitialMapState() {
  return {
    committedPath: [...ROOT_PATH],
    pendingPath: null,
    navigationId: 0,
    selectedAdcode: null,
    cameraHistory: [],
    focusReturnTarget: null,
    cruiseEnabled: false,
    cruiseSessionId: 0,
    error: null
  };
}

export function reduceMapState(state, action) {
  switch (action.type) {
    case 'NAVIGATE_START':
      return startNavigation(state, action);

    case 'DRILL_DOWN':
      if (state.selectedAdcode !== String(action.adcode)) return state;
      return startNavigation(state, action);

    case 'NAVIGATE_COMMIT':
      if (action.navigationId !== state.navigationId) return state;
      return {
        ...copyState(state),
        committedPath: cloneValue(action.path),
        pendingPath: null,
        selectedAdcode: action.selectedAdcode,
        cameraHistory: [...cloneValue(state.cameraHistory), cloneValue(action.cameraPose)],
        focusReturnTarget: null,
        error: null
      };

    case 'NAVIGATE_FAIL':
      if (action.navigationId !== state.navigationId) return state;
      return {
        ...copyState(state),
        pendingPath: null,
        error: {
          operation: action.operation,
          targetAdcode: action.targetAdcode,
          message: action.message
        }
      };

    case 'SELECT_REGION':
      return { ...copyState(state), selectedAdcode: action.selectedAdcode };

    case 'RESET':
      return {
        ...createInitialMapState(),
        navigationId: state.navigationId + 1,
        cruiseSessionId: state.cruiseSessionId + 1
      };

    case 'SET_CRUISE':
      return {
        ...copyState(state),
        cruiseEnabled: action.enabled,
        cruiseSessionId: state.cruiseSessionId + 1
      };

    default:
      return state;
  }
}

function startNavigation(state, action) {
  return {
    ...copyState(state),
    navigationId: state.navigationId + 1,
    pendingPath: cloneValue(action.targetPath),
    focusReturnTarget: cloneValue(action.focusReturnTarget),
    cruiseEnabled: false,
    error: null
  };
}
