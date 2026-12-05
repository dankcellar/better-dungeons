/**
 *   Lightweight A* pathfinding inspired by aStar.js
 *   API-compatible surface with performance-focused implementation.
 */

const aStar = {};
export default aStar;

// Movement costs
const STRAIGHT_COST = 1.0;
const DIAGONAL_COST = 1.4142135623730951; // sqrt(2) for accurate diagonal distance
const DIAGONAL_ADJUSTMENT = DIAGONAL_COST - 2 * STRAIGHT_COST;

// Direction constants for lookup
const DIRS = [
  "TOP_LEFT",
  "TOP",
  "TOP_RIGHT",
  "LEFT",
  "",
  "RIGHT",
  "BOTTOM_LEFT",
  "BOTTOM",
  "BOTTOM_RIGHT",
];

// Binary min-heap of node indexes, ordered by an external f-score array.
// The sift logic (strict "<" comparisons, siftUp then siftDown on update)
// is identical to the original object-based heap, so pop order and
// tie-breaking are unchanged.
class IndexMinHeap {
  /**
   * @param {Float64Array} f - f-score per node index.
   * @param {Int32Array} heapIndex - Heap position per node index (-1 when absent).
   */
  constructor(f, heapIndex) {
    this._heap = [];
    this._f = f;
    this._pos = heapIndex;
  }

  /**
   * Gets the number of elements in the heap.
   * @returns {number} The size of the heap.
   */
  size() {
    return this._heap.length;
  }

  /**
   * Pushes a node index onto the heap.
   * @param {number} node - Node index.
   */
  push(node) {
    const idx = this._heap.length;
    this._pos[node] = idx;
    this._heap.push(node);
    this._siftUp(idx);
  }

  /**
   * Pops and returns the node index with the lowest f-score.
   * @returns {number} Node index, or -1 if empty.
   */
  pop() {
    const heap = this._heap;
    if (heap.length === 0) return -1;

    const top = heap[0];
    const last = heap.pop();

    if (heap.length > 0) {
      heap[0] = last;
      this._pos[last] = 0;
      this._siftDown(0);
    }

    return top;
  }

  /**
   * Restores heap order for a node whose f-score changed.
   * @param {number} node - Node index.
   */
  updateItem(node) {
    const idx = this._pos[node];
    if (idx === -1) return;
    this._siftUp(idx);
    this._siftDown(idx);
  }

  /**
   * Sifts a heap slot up to restore the heap property.
   * @param {number} idx - Heap position.
   */
  _siftUp(idx) {
    const heap = this._heap;
    const f = this._f;
    const pos = this._pos;

    while (idx > 0) {
      const parentIdx = (idx - 1) >> 1;
      const node = heap[idx];
      const parent = heap[parentIdx];
      if (f[node] < f[parent]) {
        heap[idx] = parent;
        heap[parentIdx] = node;
        pos[parent] = idx;
        pos[node] = parentIdx;
        idx = parentIdx;
      } else {
        break;
      }
    }
  }

  /**
   * Sifts a heap slot down to restore the heap property.
   * @param {number} idx - Heap position.
   */
  _siftDown(idx) {
    const heap = this._heap;
    const f = this._f;
    const pos = this._pos;
    const len = heap.length;

    while (true) {
      const leftIdx = (idx << 1) + 1;
      const rightIdx = leftIdx + 1;
      let minIdx = idx;

      if (leftIdx < len && f[heap[leftIdx]] < f[heap[minIdx]]) {
        minIdx = leftIdx;
      }
      if (rightIdx < len && f[heap[rightIdx]] < f[heap[minIdx]]) {
        minIdx = rightIdx;
      }

      if (minIdx !== idx) {
        const a = heap[idx];
        const b = heap[minIdx];
        heap[idx] = b;
        heap[minIdx] = a;
        pos[b] = idx;
        pos[a] = minIdx;
        idx = minIdx;
      } else {
        break;
      }
    }
  }
}

// Per-node search state.
const UNSEEN = 0;
const OPEN_STATE = 1;
const CLOSED_STATE = 2;

let nextInstanceId = 1;

/**
 * Main pathfinding system constructor.
 */
aStar.run = function () {
  // Configuration
  let syncEnabled = false;
  let diagonalsEnabled = false;
  let allowCornerCutting = true;
  let iterationsPerCalculation = Number.MAX_VALUE;

  // Grid data
  let collisionGrid;
  let gridWidth = 0;
  let gridHeight = 0;

  // Tile and cost configuration
  let acceptableTilesSet = null;
  const costMap = new Map(); // tile -> cost multiplier
  // Per-point additional costs. Stored in a flat array (NaN = unset) once the
  // grid size is known; points set before setGrid() wait in pendingPointCosts.
  let pointCosts = null;
  const pendingPointCosts = new Map(); // coordKey -> cost
  const pointsToAvoid = new Set(); // coordKey
  const directionalConditions = new Map(); // coordKey -> [directions]

  // Path instances
  const instances = new Map();
  const instanceQueue = [];

  const neighbors4 = [
    [0, -1, STRAIGHT_COST, false], // Top
    [1, 0, STRAIGHT_COST, false], // Right
    [0, 1, STRAIGHT_COST, false], // Bottom
    [-1, 0, STRAIGHT_COST, false], // Left
  ];

  const neighbors8 = [
    ...neighbors4,
    [-1, -1, DIAGONAL_COST, true], // Top-left
    [1, -1, DIAGONAL_COST, true], // Top-right
    [1, 1, DIAGONAL_COST, true], // Bottom-right
    [-1, 1, DIAGONAL_COST, true], // Bottom-left
  ];

  // Lookup table mirroring acceptableTilesSet for integer tiles 0..255,
  // which avoids a Set lookup per neighbor for the common case.
  const acceptableSmallTiles = new Uint8Array(256);
  const isSmallTile = (tile) => (tile & 0xff) === tile;

  // Helper to create coordinate key (much faster than string interpolation)
  const coordKey = (x, y) => (x << 16) | (y & 0xffff);

  const inBounds = (x, y) =>
    x >= 0 && y >= 0 && x < gridWidth && y < gridHeight;

  /**
   * Sets which tiles are walkable.
   * @param {Array|Number} tiles - Acceptable tile types
   */
  this.setAcceptableTiles = function (tiles) {
    if (Array.isArray(tiles)) {
      acceptableTilesSet = new Set(tiles);
    } else if (typeof tiles === "number" && isFinite(tiles)) {
      acceptableTilesSet = new Set([tiles]);
    } else {
      throw new Error(
        "setAcceptableTiles requires a number or an array of numbers",
      );
    }
    acceptableSmallTiles.fill(0);
    acceptableTilesSet.forEach((tile) => {
      if (isSmallTile(tile)) {
        acceptableSmallTiles[tile] = 1;
      }
    });
  };

  /**
   * Sets the collision grid.
   * @param {Array} grid - 2D array of tile types
   */
  this.setGrid = function (grid) {
    const previousWidth = gridWidth;
    const previousHeight = gridHeight;
    const previousCosts = pointCosts;

    collisionGrid = grid;
    gridHeight = grid.length;
    gridWidth = gridHeight > 0 ? grid[0].length : 0;

    if (
      previousCosts === null ||
      previousWidth !== gridWidth ||
      previousHeight !== gridHeight
    ) {
      pointCosts = new Float64Array(gridWidth * gridHeight).fill(NaN);
      if (previousCosts !== null) {
        // Carry over point costs that still fall inside the new grid.
        for (let y = 0; y < previousHeight && y < gridHeight; y++) {
          for (let x = 0; x < previousWidth && x < gridWidth; x++) {
            pointCosts[y * gridWidth + x] =
              previousCosts[y * previousWidth + x];
          }
        }
      }
    }

    pendingPointCosts.forEach((cost, key) => {
      const x = key >> 16;
      const y = key & 0xffff;
      if (inBounds(x, y)) {
        pointCosts[y * gridWidth + x] = cost;
      }
    });
    pendingPointCosts.clear();
  };

  /**
   * Sets the cost multiplier for a tile type.
   * @param {Number} tileType - The tile type
   * @param {Number} cost - Cost multiplier
   */
  this.setTileCost = function (tileType, cost) {
    costMap.set(tileType, cost);
  };

  /**
   * Sets additional cost for a specific point.
   * @param {Number} x - X coordinate
   * @param {Number} y - Y coordinate
   * @param {Number} cost - Cost multiplier
   */
  this.setAdditionalPointCost = function (x, y, cost) {
    if (pointCosts === null) {
      pendingPointCosts.set(coordKey(x, y), cost);
    } else if (inBounds(x, y)) {
      pointCosts[y * gridWidth + x] = cost;
    }
  };

  /**
   * Replaces all additional point costs at once from a flat, row-major array
   * of length width * height. Must be called after setGrid(). The array is
   * used directly (not copied), so later writes to it are visible to the
   * pathfinder.
   * @param {Float64Array} costs - Cost per cell, index y * width + x.
   */
  this.setAdditionalPointCosts = function (costs) {
    if (!collisionGrid) {
      throw new Error("setAdditionalPointCosts requires setGrid() first.");
    }
    if (costs.length !== gridWidth * gridHeight) {
      throw new Error("setAdditionalPointCosts expects width * height costs.");
    }
    pointCosts = costs;
  };

  /**
   * Removes additional cost for a specific point.
   * @param {Number} x - X coordinate
   * @param {Number} y - Y coordinate
   */
  this.removeAdditionalPointCost = function (x, y) {
    if (pointCosts === null) {
      pendingPointCosts.delete(coordKey(x, y));
    } else if (inBounds(x, y)) {
      pointCosts[y * gridWidth + x] = NaN;
    }
  };

  /**
   * Removes all additional point costs.
   */
  this.removeAllAdditionalPointCosts = function () {
    pendingPointCosts.clear();
    if (pointCosts !== null) {
      pointCosts.fill(NaN);
    }
  };

  /**
   * Sets directional condition for a point.
   * @param {Number} x - X coordinate
   * @param {Number} y - Y coordinate
   * @param {Array<String>} allowedDirections - Allowed approach directions
   */
  this.setDirectionalCondition = function (x, y, allowedDirections) {
    directionalConditions.set(coordKey(x, y), allowedDirections);
  };

  /**
   * Removes all directional conditions.
   */
  this.removeAllDirectionalConditions = function () {
    directionalConditions.clear();
  };

  /**
   * Sets iterations per calculate() call.
   * @param {Number} iterations - Number of iterations
   */
  this.setIterationsPerCalculation = function (iterations) {
    iterationsPerCalculation = iterations;
  };

  /**
   * Marks a point to avoid.
   * @param {Number} x - X coordinate
   * @param {Number} y - Y coordinate
   */
  this.avoidAdditionalPoint = function (x, y) {
    pointsToAvoid.add(coordKey(x, y));
  };

  /**
   * Stops avoiding a point.
   * @param {Number} x - X coordinate
   * @param {Number} y - Y coordinate
   */
  this.stopAvoidingAdditionalPoint = function (x, y) {
    pointsToAvoid.delete(coordKey(x, y));
  };

  /**
   * Stops avoiding all additional points.
   */
  this.stopAvoidingAllAdditionalPoints = function () {
    pointsToAvoid.clear();
  };

  /**
   * Enables synchronous pathfinding callbacks.
   */
  this.enableSync = function () {
    syncEnabled = true;
  };

  /**
   * Disables synchronous pathfinding callbacks.
   */
  this.disableSync = function () {
    syncEnabled = false;
  };

  /**
   * Enables diagonal movement.
   */
  this.enableDiagonals = function () {
    diagonalsEnabled = true;
  };

  /**
   * Disables diagonal movement.
   */
  this.disableDiagonals = function () {
    diagonalsEnabled = false;
  };

  /**
   * Enables diagonal movement passing through corners.
   */
  this.enableCornerCutting = function () {
    allowCornerCutting = true;
  };

  /**
   * Disables diagonal movement passing through corners.
   */
  this.disableCornerCutting = function () {
    allowCornerCutting = false;
  };

  /**
   * Find a path from start to end.
   * @param {Number} startX - Start X coordinate
   * @param {Number} startY - Start Y coordinate
   * @param {Number} endX - End X coordinate
   * @param {Number} endY - End Y coordinate
   * @param {Function} callback - Called with path array or null
   * @return {Number} Instance ID for this pathfinding request
   */
  this.findPath = function (startX, startY, endX, endY, callback) {
    // Validation
    if (!acceptableTilesSet) {
      throw new Error(
        "You can't set a path without first calling setAcceptableTiles() on aStar.",
      );
    }
    if (!collisionGrid) {
      throw new Error(
        "You can't set a path without first calling setGrid() on aStar.",
      );
    }
    if (
      startX < 0 ||
      startY < 0 ||
      endX < 0 ||
      endY < 0 ||
      startX >= gridWidth ||
      startY >= gridHeight ||
      endX >= gridWidth ||
      endY >= gridHeight
    ) {
      throw new Error(
        "Your start or end point is outside the scope of your grid.",
      );
    }

    // Wrapper for sync vs async callback
    const callbackWrapper = (result) => {
      if (syncEnabled) {
        callback(result);
      } else {
        setTimeout(() => callback(result), 0);
      }
    };

    // Early returns
    if (startX === endX && startY === endY) {
      callbackWrapper([]);
      return 0;
    }

    if (!acceptableTilesSet.has(collisionGrid[endY][endX])) {
      callbackWrapper(null);
      return 0;
    }

    // Create pathfinding instance. Node state lives in flat typed arrays
    // indexed by y * width + x instead of per-node objects in a Map.
    const instanceId = nextInstanceId++;
    const size = gridWidth * gridHeight;
    const g = new Float64Array(size);
    const h = new Float64Array(size);
    const f = new Float64Array(size);
    const parent = new Int32Array(size);
    const heapIndex = new Int32Array(size);
    const state = new Uint8Array(size); // UNSEEN

    const instance = {
      openList: new IndexMinHeap(f, heapIndex),
      g,
      h,
      f,
      parent,
      heapIndex,
      state,
      width: gridWidth,
      startX,
      startY,
      endX,
      endY,
      callback: callbackWrapper,
    };

    // Create start node
    const startIndex = startY * gridWidth + startX;
    g[startIndex] = 0;
    h[startIndex] = heuristic(startX, startY, endX, endY);
    f[startIndex] = g[startIndex] + h[startIndex];
    parent[startIndex] = -1;
    heapIndex[startIndex] = -1;
    state[startIndex] = OPEN_STATE;
    instance.openList.push(startIndex);

    instances.set(instanceId, instance);
    instanceQueue.push(instanceId);

    return instanceId;
  };

  /**
   * Cancel a pathfinding request.
   * @param {Number} instanceId - The instance ID to cancel
   * @return {Boolean} True if cancelled
   */
  this.cancelPath = function (instanceId) {
    return instances.delete(instanceId);
  };

  /**
   * Process pathfinding calculations.
   * Call repeatedly until all paths are found.
   */
  this.calculate = function () {
    if (instanceQueue.length === 0 || !collisionGrid || !acceptableTilesSet) {
      return;
    }

    let iterations = 0;

    while (iterations < iterationsPerCalculation && instanceQueue.length > 0) {
      if (syncEnabled) {
        iterations = 0; // Reset for sync mode
      }

      const instanceId = instanceQueue[0];
      const instance = instances.get(instanceId);

      if (!instance) {
        // Cancelled
        instanceQueue.shift();
        continue;
      }

      const { openList, state, parent, width, endX, endY, callback } = instance;

      if (openList.size() === 0) {
        // No path found
        callback(null);
        instances.delete(instanceId);
        instanceQueue.shift();
        continue;
      }

      const current = openList.pop();
      state[current] = CLOSED_STATE;
      const cx = current % width;
      const cy = (current - cx) / width;

      // Found the goal
      if (cx === endX && cy === endY) {
        const path = [];
        let node = current;
        while (node !== -1) {
          const nx = node % width;
          path.push({ x: nx, y: (node - nx) / width });
          node = parent[node];
        }
        path.reverse();
        callback(path);
        instances.delete(instanceId);
        instanceQueue.shift();
        continue;
      }

      // Explore neighbors
      exploreNeighbors(instance, current, cx, cy);
      iterations++;
    }
  };

  // Helper: Calculate heuristic distance
  function heuristic(x1, y1, x2, y2) {
    const dx = Math.abs(x1 - x2);
    const dy = Math.abs(y1 - y2);

    if (diagonalsEnabled) {
      // Octile distance
      const min = dx < dy ? dx : dy;
      return STRAIGHT_COST * (dx + dy) + DIAGONAL_ADJUSTMENT * min;
    } else {
      // Manhattan distance
      return STRAIGHT_COST * (dx + dy);
    }
  }

  // Helper: Get tile cost at position
  function getTileCost(x, y) {
    const pointCost = pointCosts[y * gridWidth + x];
    if (pointCost === pointCost) {
      // Not NaN: an additional point cost is set.
      return pointCost;
    }
    const tileType = collisionGrid[y][x];
    return costMap.get(tileType) || 1;
  }

  // Helper: Check if a tile type is in the acceptable set
  function isAcceptableTile(tile) {
    return isSmallTile(tile)
      ? acceptableSmallTiles[tile] === 1
      : acceptableTilesSet.has(tile);
  }

  // Helper: Check if tile is walkable
  function isWalkable(x, y, fromX, fromY) {
    // Check if avoided
    if (pointsToAvoid.size > 0 && pointsToAvoid.has(coordKey(x, y))) {
      return false;
    }

    // Check if acceptable tile
    if (!isAcceptableTile(collisionGrid[y][x])) {
      return false;
    }

    // Check directional conditions
    if (directionalConditions.size > 0) {
      const allowed = directionalConditions.get(coordKey(x, y));
      if (allowed !== undefined) {
        const direction = DIRS[fromX - x + 1 + (fromY - y + 1) * 3];
        if (!allowed.includes(direction)) {
          return false;
        }
      }
    }

    return true;
  }

  // Helper: Explore neighbors of current node
  function exploreNeighbors(instance, current, x, y) {
    const { openList, g, h, f, parent, state, endX, endY } = instance;
    const currentG = g[current];

    const neighbors = diagonalsEnabled ? neighbors8 : neighbors4;
    // Without avoided points or directional conditions, walkability depends
    // only on the tile type, so the cheaper tile lookup can be used directly.
    const simpleWalkable =
      pointsToAvoid.size === 0 && directionalConditions.size === 0;

    for (let i = 0; i < neighbors.length; i++) {
      const neighborDef = neighbors[i];
      const dx = neighborDef[0];
      const dy = neighborDef[1];
      const nx = x + dx;
      const ny = y + dy;

      // Bounds check
      if (nx < 0 || ny < 0 || nx >= gridWidth || ny >= gridHeight) {
        continue;
      }

      if (simpleWalkable) {
        // Diagonal corner cutting check
        if (
          neighborDef[3] &&
          !allowCornerCutting &&
          (!isAcceptableTile(collisionGrid[y][nx]) ||
            !isAcceptableTile(collisionGrid[ny][x]))
        ) {
          continue;
        }

        // Check walkability
        if (!isAcceptableTile(collisionGrid[ny][nx])) {
          continue;
        }
      } else {
        // Diagonal corner cutting check
        if (neighborDef[3] && !allowCornerCutting) {
          // Check if both adjacent tiles are walkable
          if (!isWalkable(x + dx, y, x, y) || !isWalkable(x, y + dy, x, y)) {
            continue;
          }
        }

        // Check walkability
        if (!isWalkable(nx, ny, x, y)) {
          continue;
        }
      }

      const neighbor = ny * gridWidth + nx;
      const neighborState = state[neighbor];

      // Skip closed nodes (their cost is not needed).
      if (neighborState === CLOSED_STATE) {
        continue;
      }

      const moveCost = neighborDef[2] * getTileCost(nx, ny);
      const tentativeG = currentG + moveCost;

      if (neighborState === UNSEEN) {
        // New node
        const nh = heuristic(nx, ny, endX, endY);
        g[neighbor] = tentativeG;
        h[neighbor] = nh;
        f[neighbor] = tentativeG + nh;
        parent[neighbor] = current;
        state[neighbor] = OPEN_STATE;
        openList.push(neighbor);
      } else if (tentativeG < g[neighbor]) {
        // Better path found
        g[neighbor] = tentativeG;
        f[neighbor] = tentativeG + h[neighbor];
        parent[neighbor] = current;
        openList.updateItem(neighbor);
      }
    }
  }
};

// Direction constants for API compatibility
aStar.TOP = "TOP";
aStar.TOP_RIGHT = "TOP_RIGHT";
aStar.RIGHT = "RIGHT";
aStar.BOTTOM_RIGHT = "BOTTOM_RIGHT";
aStar.BOTTOM = "BOTTOM";
aStar.BOTTOM_LEFT = "BOTTOM_LEFT";
aStar.LEFT = "LEFT";
aStar.TOP_LEFT = "TOP_LEFT";
