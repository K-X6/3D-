export function createAdministrativeTree(nodes) {
  const nodeByAdcode = new Map();
  const childrenByAdcode = new Map();
  const orderedNodes = [];
  const emptyChildren = Object.freeze([]);
  let root;

  for (const sourceNode of nodes) {
    const adcode = String(sourceNode.adcode);
    const parentAdcode = sourceNode.parentAdcode === null ? null : String(sourceNode.parentAdcode);

    if (nodeByAdcode.has(adcode)) {
      throw new Error(`duplicate adcode: ${adcode}`);
    }

    const node = Object.freeze({ ...sourceNode, adcode, parentAdcode });
    nodeByAdcode.set(adcode, node);
    childrenByAdcode.set(adcode, []);
    orderedNodes.push(node);

    if (parentAdcode === null) {
      if (root) {
        throw new Error('multiple root nodes');
      }
      root = node;
    }
  }

  for (const node of orderedNodes) {
    if (node.parentAdcode === null) {
      continue;
    }

    const children = childrenByAdcode.get(node.parentAdcode);
    if (!children) {
      throw new Error(`missing parent: ${node.parentAdcode}`);
    }
    children.push(node);
  }

  if (!root) {
    throw new Error('missing root node');
  }

  for (const children of childrenByAdcode.values()) {
    Object.freeze(children);
  }

  function getNode(adcode) {
    return nodeByAdcode.get(String(adcode));
  }

  function getChildren(adcode) {
    return childrenByAdcode.get(String(adcode)) || emptyChildren;
  }

  function getPath(adcode) {
    const path = [];
    const visited = new Set();
    let node = getNode(adcode);

    while (node) {
      if (visited.has(node.adcode)) {
        throw new Error(`parent cycle: ${node.adcode}`);
      }
      visited.add(node.adcode);
      path.unshift(node);
      node = node.parentAdcode === null ? undefined : getNode(node.parentAdcode);
    }

    return Object.freeze(path);
  }

  function canDrillDown(adcode) {
    const node = getNode(adcode);
    return Boolean(node && !node.isLeaf && getChildren(adcode).length > 0);
  }

  function search(query) {
    const normalizedQuery = String(query).trim();
    if (!normalizedQuery) {
      return [];
    }

    return orderedNodes
      .filter((node) =>
        [node.adcode, node.name, node.shortName].some((value) => value.includes(normalizedQuery))
      )
      .slice(0, 20)
      .map((node) => ({
        ...node,
        pathLabel: getPath(node.adcode).map((pathNode) => pathNode.name).join(' / ')
      }));
  }

  return Object.freeze({
    getNode,
    getChildren,
    getPath,
    canDrillDown,
    search,
    getRoot: () => root
  });
}
