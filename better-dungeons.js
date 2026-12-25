import mulberry from "./utils/mulberry.js";
import hashString from "./utils/hash.js";
import aStar from "./utils/astar.js";
import getPremadeRooms from "./utils/premade-rooms.js";
import RouteFinder from "./utils/route-finder.js";

const TILE = {
  WALKABLE: 0,
  WALL: 1,
  ROOM: 2,
  HALLWAY: 3,
  DOOR: 4,
};

// Per-tile cost used when a hallway stamp covers that tile (see
// createHallwayPathfinder). Indexed by tile value; any other value costs 0.
const HALLWAY_TILE_COST = [100, 1000, 10, 1];
const OUT_OF_BOUNDS_HALLWAY_COST = 1000;

// Value in dungeon.roomIndexes for tiles that belong to no room.
const NO_ROOM = -1;

// Sizes of the pre-made rooms without their outer walls. The sides are Fibonacci
// numbers, and the largest room is a golden rectangle. The number of rooms of a
// size per 10,000 tiles is limited by a Fibonacci number as well, so there are
// few large rooms and many small ones.
const PREMADE_ROOM_SIZES = [
  { short: 13, long: 21, limit: 1 },
  { short: 13, long: 13, limit: 2 },
  { short: 8, long: 21, limit: 2 },
  { short: 5, long: 21, limit: 2 },
  { short: 8, long: 13, limit: 5 },
  { short: 5, long: 13, limit: 5 },
  { short: 8, long: 8, limit: 8 },
  { short: 5, long: 8, limit: 13 },
  { short: 5, long: 5, limit: 21 },
];

// Tiles between two pre-made rooms: their outer walls and a hallway in between.
const PREMADE_ROOM_SPACING = 4;

// Cost of a hallway to a pre-made room for each 2x2 block along its route.
const ROUTE_COST = { HALLWAY: 1, CAVE: 3, ROCK: 5 };

// Extra hallways between pre-made rooms, which add loops to the map: the chance
// for each unused entrance to get one, and the highest cost of its route.
const LOOP_CHANCE = 0.38;
const MAX_LOOP_COST = 89;

// Doors to hallways that are closer than this would look like an airlock.
const MIN_DOOR_DISTANCE = 8;

// Tiles for the symbols in the drawings of pre-made rooms.
const SYMBOL_TILES = { "#": TILE.WALL, ".": TILE.ROOM, "+": TILE.DOOR };

/**
 * Copies a grid row by row so each generation step gets its own snapshot.
 * @param {number[][]} grid - Grid to copy.
 * @returns {number[][]} A new grid with copied rows.
 */
const cloneGrid = (grid) => grid.map((row) => row.slice());

/**
 * Converts a numeric argument to a number. Numeric strings are accepted, and
 * blank strings are rejected because Number("") would turn them into 0.
 * @param {string} name - Argument name for the error message.
 * @param {number|string} value - Value passed by the caller.
 * @returns {number} The value as a number.
 */
const toNumber = (name, value) => {
  const isNumeric =
    typeof value === "number" ||
    (typeof value === "string" && value.trim() !== "");
  const number = isNumeric ? Number(value) : NaN;
  if (Number.isNaN(number)) {
    throw new TypeError(`${name} must be a number, got ${String(value)}`);
  }
  return number;
};

/**
 * Validates a grid dimension.
 * @param {string} name - Argument name for the error message.
 * @param {number|string} value - Value passed by the caller.
 * @returns {number} A whole number of cells, 0 or more.
 */
const toGridSize = (name, value) => {
  const size = toNumber(name, value);
  if (!Number.isInteger(size) || size < 0) {
    throw new RangeError(`${name} must be a whole number, 0 or more, got ${size}`);
  }
  return size;
};

/**
 * Validates a minimum room size. Fractions are rounded up, because a room made
 * of whole cells has to be 3 wide to be at least 2.5 wide.
 * @param {string} name - Argument name for the error message.
 * @param {number|string} value - Value passed by the caller.
 * @returns {number} A whole number of cells, 0 or more.
 */
const toRoomSize = (name, value) => {
  const size = toNumber(name, value);
  if (size < 0) {
    throw new RangeError(`${name} must be 0 or more, got ${size}`);
  }
  return Math.ceil(size);
};

/**
 * Validates the wall probability.
 * @param {string} name - Argument name for the error message.
 * @param {number|string} value - Value passed by the caller.
 * @returns {number} A number from 0 to 1.
 */
const toProbability = (name, value) => {
  const probability = toNumber(name, value);
  if (probability < 0 || probability > 1) {
    throw new RangeError(`${name} must be from 0 to 1, got ${probability}`);
  }
  return probability;
};

/**
 * Validates the optional features and fills in their defaults.
 * @param {{premadeRooms?: boolean}} options - Value passed by the caller.
 * @returns {{premadeRooms: boolean}} Every option with its value.
 */
const toOptions = (options) => {
  if (typeof options !== "object" || options === null) {
    throw new TypeError(`options must be an object, got ${String(options)}`);
  }
  const { premadeRooms = false } = options;
  if (typeof premadeRooms !== "boolean") {
    throw new TypeError(
      `options.premadeRooms must be true or false, got ${String(premadeRooms)}`,
    );
  }
  return { premadeRooms };
};

class Dungeon {
  /**
   * Initializes a new Dungeon instance and its internal state.
   * @param {number} gridWidth - The total width of the dungeon grid.
   * @param {number} gridLength - The total length (height) of the dungeon grid.
   * @param {number} percentWalls - The probability (0.0 to 1.0) of a cell initially becoming a wall.
   * @param {number} minRoomWidth - The minimum required width for a valid room.
   * @param {number} minRoomLength - The minimum required length for a valid room.
   * @param {string} seed - The string seed for the random number generator.
   * @param {{premadeRooms?: boolean}} options - Optional features, all off by default.
   * @throws {TypeError|RangeError} When a numeric argument is missing or out of
   *   range, or an option is invalid.
   */
  constructor(
    gridWidth,
    gridLength,
    percentWalls,
    minRoomWidth,
    minRoomLength,
    seed,
    options,
  ) {
    this.seed = seed;
    // Not enumerable, because structuredClone() and postMessage() reject objects
    // that hold a function.
    Object.defineProperty(this, "prng", {
      value: mulberry(hashString(String(seed))),
    });
    this.gridWidth = toGridSize("gridWidth", gridWidth);
    this.gridLength = toGridSize("gridLength", gridLength);
    this.percentWalls = toProbability("percentWalls", percentWalls);
    this.minRoomWidth = toRoomSize("minRoomWidth", minRoomWidth);
    this.minRoomLength = toRoomSize("minRoomLength", minRoomLength);
    this.options = toOptions(options);

    this.rooms = [];
    this.roomNames = [];
    this.roomCenters = [];
    this.connectedRooms = [];
    this.paths = [];
    this.grid = new Array(this.gridLength)
      .fill(TILE.WALKABLE)
      .map(() => new Array(this.gridWidth).fill(TILE.WALKABLE));
    this.roomIndexes = this.getRoomIndexes();
  }

  /**
   * Populates the grid with initial random noise while preserving border walls.
   */
  fillRandom() {
    const nextGrid = cloneGrid(this.grid);
    for (let row = 0; row < this.gridLength; row += 1) {
      for (let column = 0; column < this.gridWidth; column += 1) {
        if (
          column === 0 ||
          row === 0 ||
          column === this.gridWidth - 1 ||
          row === this.gridLength - 1 ||
          this.prng() <= this.percentWalls
        ) {
          nextGrid[row][column] = TILE.WALL;
        }
      }
    }
    this.grid = nextGrid;
  }

  /**
   * Applies the identified rooms back into the grid layout.
   */
  fillRooms() {
    const nextGrid = cloneGrid(this.grid);
    this.rooms.forEach((room) => {
      room.forEach((cell) => {
        nextGrid[cell.y][cell.x] = TILE.ROOM;
      });
    });
    this.grid = nextGrid;
    this.roomIndexes = this.getRoomIndexes();
  }

  /**
   * Maps every tile to the room it belongs to.
   * @returns {number[][]} Grid of indexes into this.rooms, or -1 outside rooms.
   */
  getRoomIndexes() {
    const roomIndexes = Array.from({ length: this.gridLength }, () =>
      new Array(this.gridWidth).fill(NO_ROOM),
    );
    this.rooms.forEach((room, index) => {
      room.forEach((cell) => {
        roomIndexes[cell.y][cell.x] = index;
      });
    });
    return roomIndexes;
  }

  /**
   * Creates hallways so every room becomes reachable from every other room.
   * @returns {void}
   */
  createHallways() {
    // Rooms are paired by the middle of their outline, which can lie in a cutout.
    const roomCenters = this.rooms.map((room) => this.getRoomCenter(room));
    this.roomCenters = this.getRoomCenters();

    if (roomCenters.length === 0) {
      this.connectedRooms = [];
      this.paths = [];
      return;
    }

    if (roomCenters.length === 1) {
      this.connectedRooms = [0];
      this.paths = [];
      return;
    }

    const startRoomIndex = this.getRandomIndex(roomCenters.length);
    const connectionPairs = this.getRoomConnectionPairs(
      startRoomIndex,
      roomCenters,
    );
    // Hallways are marked on nextGrid even where they cross a room, so later
    // hallways prefer to share them. Room tiles are restored afterwards.
    const nextGrid = cloneGrid(this.grid);
    const nextPaths = [];

    // The pathfinders are reused for every pair. Their per-cell costs are
    // computed once here and then patched around each carved hallway, which
    // gives the same costs as rebuilding them from nextGrid for every pair.
    const costs = this.getHallwayCosts(nextGrid);
    const clearance = this.getClearanceGrid(costs);
    const wideFinder = this.createHallwayPathfinder(clearance, costs);
    const narrowFinder = this.createHallwayPathfinder(nextGrid, costs);
    const tunnelFinder = this.createTunnelPathfinder(nextGrid, costs);

    for (let i = 0; i < connectionPairs.length; i += 1) {
      const pair = connectionPairs[i];
      const fromAnchor = this.getRandomRoomAnchor(this.rooms[pair.from]);
      const toAnchor = this.getRandomRoomAnchor(this.rooms[pair.to]);
      // Try an open route the whole hallway fits through first.
      let path = this.findPathBetweenPoints(wideFinder, fromAnchor, toAnchor);
      if (path.length === 0) {
        // The only open route has a spot one cell wide, which gets widened.
        path = this.findPathBetweenPoints(narrowFinder, fromAnchor, toAnchor);
      }
      if (path.length === 0) {
        // No open route exists between the two caves, so a tunnel is dug.
        path = this.findPathBetweenPoints(tunnelFinder, fromAnchor, toAnchor);
      }
      const widenedPath = this.carveWideHallway(nextGrid, path);
      if (widenedPath.length > 0) {
        nextPaths.push(widenedPath);
        this.updateHallwayCosts(nextGrid, costs, clearance, widenedPath);
      }
    }

    this.openCornerGaps(nextGrid);
    this.grid = nextGrid;
    this.fillRooms();
    this.paths = nextPaths;
    this.connectedRooms = this.getConnectedRoomIndexes();
  }

  /**
   * Opens every spot where two room or hallway tiles touch only at a corner, so
   * no diagonal step can squeeze between two walls. Edits the grid in place.
   * @param {number[][]} grid - Grid to edit.
   * @param {Uint8Array} [reserved] - 1 for every tile that has to stay closed.
   */
  openCornerGaps(grid, reserved = new Uint8Array(0)) {
    const isOpen = (tile) => tile >= TILE.ROOM;
    const isReserved = (x, y) => reserved[this.getCellIndex(x, y)] === 1;
    let changed = true;

    // Opening a gap can expose another one next to it, so repeat until stable.
    while (changed) {
      changed = false;
      for (let y = 0; y + 1 < this.gridLength; y += 1) {
        for (let x = 0; x + 1 < this.gridWidth; x += 1) {
          const topLeft = isOpen(grid[y][x]);
          const topRight = isOpen(grid[y][x + 1]);
          if (
            topLeft !== topRight &&
            topLeft === isOpen(grid[y + 1][x + 1]) &&
            topRight === isOpen(grid[y + 1][x])
          ) {
            // The closed pair shares its rows and columns with open tiles, which
            // are never on the border, so this cannot open a border wall.
            const closedTopX = topLeft ? x + 1 : x;
            const closedBottomX = topLeft ? x : x + 1;
            // At the corner of a pre-made room only one of the two can open. The
            // tile behind it opens too, so the hallway stays two tiles wide.
            if (isReserved(closedBottomX, y + 1)) {
              grid[y - 1][closedTopX] = TILE.HALLWAY;
            } else {
              grid[y + 1][closedBottomX] = TILE.HALLWAY;
            }
            if (isReserved(closedTopX, y)) {
              grid[y + 2][closedBottomX] = TILE.HALLWAY;
            } else {
              grid[y][closedTopX] = TILE.HALLWAY;
            }
            changed = true;
          }
        }
      }
    }
  }

  /**
   * Fills the cave with pre-made rooms and connects them with hallways. Creates
   * nothing when none of them fits.
   */
  createPremadeRooms() {
    const placedRooms = this.placePremadeRooms();
    if (placedRooms.length === 0) {
      return;
    }

    // Tiles of the rooms and their outer walls, which no hallway can use.
    const reserved = new Uint8Array(this.gridWidth * this.gridLength);
    const nextGrid = cloneGrid(this.grid);
    placedRooms.forEach(({ x, y, rows }) => {
      rows.forEach((row, offsetY) => {
        Array.from(row).forEach((symbol, offsetX) => {
          const isOuterWall =
            offsetY === 0 ||
            offsetX === 0 ||
            offsetY === rows.length - 1 ||
            offsetX === row.length - 1;
          // An entrance stays a wall until a hallway leads to it.
          nextGrid[y + offsetY][x + offsetX] = isOuterWall
            ? TILE.WALL
            : SYMBOL_TILES[symbol];
          reserved[this.getCellIndex(x + offsetX, y + offsetY)] = 1;
        });
      });
    });
    const entrances = placedRooms.flatMap((placedRoom, room) =>
      placedRoom.entrances.map((entrance) => ({ ...entrance, room })),
    );
    this.carvePremadeHallways(nextGrid, reserved, entrances);
    this.openCornerGaps(nextGrid, reserved);
    this.createEntranceDoors(nextGrid, entrances);

    this.rooms = placedRooms.map(({ x, y, rows }) =>
      getRoomGrid(x, y, rows[0].length, rows.length).filter((cell) =>
        [TILE.ROOM, TILE.DOOR].includes(nextGrid[cell.y][cell.x]),
      ),
    );
    this.roomNames = placedRooms.map(({ name }) => name);
    this.grid = nextGrid;
    this.roomIndexes = this.getRoomIndexes();
    this.roomCenters = this.getRoomCenters();
    this.connectedRooms = this.getConnectedRoomIndexes();
  }

  /**
   * Chooses pre-made rooms and random places for them in the open cave, from the
   * largest size to the smallest.
   * @returns {Array<{name: string, x: number, y: number, rows: string[], entrances: Array<Object>}>}
   *   The rooms from getPremadeRoom().
   */
  placePremadeRooms() {
    const placedRooms = [];
    const useCounts = new Map();
    // Tiles that are in a room or too close to one for another floor.
    const taken = new Uint8Array(this.gridWidth * this.gridLength);
    const isFree = ({ x, y, width, length }) => {
      for (let row = y; row < y + length; row += 1) {
        for (let column = x; column < x + width; column += 1) {
          if (taken[this.getCellIndex(column, row)] === 1) {
            return false;
          }
        }
      }
      return true;
    };

    PREMADE_ROOM_SIZES.forEach(({ short, long, limit }) => {
      const spots = this.getOpenSpots(short, long).concat(
        short === long ? [] : this.getOpenSpots(long, short),
      );
      let roomsLeft = Math.ceil(
        (limit * this.gridWidth * this.gridLength) / 10000,
      );
      while (roomsLeft > 0 && spots.length > 0) {
        const index = this.getRandomIndex(spots.length);
        const spot = spots[index];
        spots[index] = spots[spots.length - 1];
        spots.pop();
        if (isFree(spot)) {
          placedRooms.push(this.getPremadeRoom(spot, useCounts));
          roomsLeft -= 1;
          getRoomGrid(
            spot.x - PREMADE_ROOM_SPACING,
            spot.y - PREMADE_ROOM_SPACING,
            spot.width + 2 * PREMADE_ROOM_SPACING,
            spot.length + 2 * PREMADE_ROOM_SPACING,
          ).forEach(({ x, y }) => {
            if (!this.isOutOfBounds(x, y)) {
              taken[this.getCellIndex(x, y)] = 1;
            }
          });
        }
      }
    });
    return placedRooms;
  }

  /**
   * Finds every place in the open cave for a floor of one size.
   * @param {number} width - Width of the floor.
   * @param {number} length - Length of the floor.
   * @returns {Array<{x: number, y: number, width: number, length: number}>} The
   *   places. None when the size is smaller than the minimum room size.
   */
  getOpenSpots(width, length) {
    const spots = [];
    if (width < this.minRoomWidth || length < this.minRoomLength) {
      return spots;
    }
    // A hallway has to fit past the room, or it could cut the map in two.
    const hasWayAround = (start, size, gridSize) =>
      start >= PREMADE_ROOM_SPACING ||
      start + size <= gridSize - PREMADE_ROOM_SPACING;
    // openRows[x]: open tiles from the current row down in that column.
    const openRows = new Int32Array(this.gridWidth);

    for (let y = this.gridLength - 1; y >= 0; y -= 1) {
      let openColumns = 0;
      for (let right = 0; right < this.gridWidth; right += 1) {
        const isOpen = this.grid[y][right] !== TILE.WALL;
        openRows[right] = isOpen ? openRows[right] + 1 : 0;
        openColumns = openRows[right] >= length ? openColumns + 1 : 0;
        const x = right - width + 1;
        if (
          openColumns >= width &&
          hasWayAround(x, width, this.gridWidth) &&
          hasWayAround(y, length, this.gridLength)
        ) {
          spots.push({ x, y, width, length });
        }
      }
    }
    return spots;
  }

  /**
   * Chooses a pre-made room for a place, in a random direction. Rooms that were
   * used the least come first, so a name only repeats when all others of the
   * same size are on the map.
   * @param {{x: number, y: number, width: number, length: number}} spot - Place of the floor.
   * @param {Map<string, number>} useCounts - How often each room was used, by name.
   * @returns {{name: string, x: number, y: number, rows: string[], entrances: Array<Object>}}
   *   The room with the position of its outer wall and the entrances that a
   *   hallway can reach.
   */
  getPremadeRoom(spot, useCounts) {
    const candidates = getPremadeRooms(spot.width, spot.length)
      .map(({ name, layouts }) => ({
        name,
        layouts: layouts
          .map(({ rows, entrances }) => ({
            rows,
            entrances: this.getReachableEntrances(entrances, spot),
          }))
          .filter(({ entrances }) => entrances.length > 0),
      }))
      .filter(({ layouts }) => layouts.length > 0);

    const getUseCount = ({ name }) => useCounts.get(name) ?? 0;
    const leastUses = Math.min(...candidates.map(getUseCount));
    const leastUsed = candidates.filter(
      (candidate) => getUseCount(candidate) === leastUses,
    );
    const { name, layouts } = leastUsed[this.getRandomIndex(leastUsed.length)];
    useCounts.set(name, leastUses + 1);
    const { rows, entrances } = layouts[this.getRandomIndex(layouts.length)];
    return { name, x: spot.x - 1, y: spot.y - 1, rows, entrances };
  }

  /**
   * Moves the entrances of a room to its place on the map, and leaves out those
   * that are too close to the edge of the map for a hallway.
   * @param {Array<{cells: Array<{x: number, y: number}>, dx: number, dy: number, isDoor: boolean}>} entrances
   *   Entrances from getPremadeRooms().
   * @param {{x: number, y: number}} spot - Place of the floor.
   * @returns {Array<{cells: Array<{x: number, y: number}>, landing: Array<{x: number, y: number}>, blocks: number[], isDoor: boolean, isUsed: boolean}>}
   *   Each entrance with the hallway tiles in front of it, which are its landing,
   *   and the 2x2 blocks where a route can end. See RouteFinder for the blocks.
   */
  getReachableEntrances(entrances, spot) {
    return entrances
      .map(({ cells, dx, dy, isDoor }) => {
        const placedCells = cells.map(({ x, y }) => ({
          x: spot.x - 1 + x,
          y: spot.y - 1 + y,
        }));
        const landing = [1, 2].flatMap((distance) =>
          placedCells.map(({ x, y }) => ({
            x: x + distance * dx,
            y: y + distance * dy,
          })),
        );
        // A block next to the entrance, moved along the wall as far as it still
        // covers all of the entrance or lies fully in front of it.
        const { x, y } = placedCells[0];
        const first = {
          x: x + (dx < 0 ? -2 : dx),
          y: y + (dy < 0 ? -2 : dy),
        };
        const extraTiles = cells.length - 2;
        const blocks = [...new Set([0, extraTiles])].map((offset) =>
          this.getCellIndex(
            first.x + (dx === 0 ? offset : 0),
            first.y + (dy === 0 ? offset : 0),
          ),
        );
        return { cells: placedCells, landing, blocks, isDoor, isUsed: false };
      })
      .filter(({ landing }) =>
        landing.every(({ x, y }) => this.canCarveHallwayCell(x, y)),
      );
  }

  /**
   * Connects the entrances of pre-made rooms. Every hallway leads from the rooms
   * and hallways that are already connected to the closest room that is not.
   * Then some of the unused entrances get a hallway too, which adds loops.
   * @param {number[][]} nextGrid - Target grid being carved.
   * @param {Uint8Array} reserved - 1 for every tile that no hallway can use.
   * @param {Array<Object>} entrances - Entrances of all rooms. The ones that a
   *   hallway leads to are marked as used.
   */
  carvePremadeHallways(nextGrid, reserved, entrances) {
    const blockCosts = Uint8Array.from(reserved, (_, block) =>
      this.getBlockCost(block, nextGrid, reserved),
    );
    const entrancesByBlock = new Map();
    entrances.forEach((entrance) => {
      entrance.blocks.forEach((block) => {
        const others = entrancesByBlock.get(block) ?? [];
        entrancesByBlock.set(block, [...others, entrance]);
      });
    });
    const findEntrance = (block, isWanted) =>
      entrancesByBlock.get(block)?.find(isWanted);

    // Carves a route and opens the entrances at its ends.
    const addHallway = (route, usedEntrances) => {
      const cells = new Map();
      const addCell = (cell) => {
        cells.set(this.getCellIndex(cell.x, cell.y), cell);
      };
      usedEntrances.forEach((entrance) => {
        entrance.isUsed = true;
        [...entrance.cells, ...entrance.landing].forEach(addCell);
      });
      route.forEach((block) => this.getBlockCells(block).forEach(addCell));
      const path = [...cells.values()];
      path.forEach(({ x, y }) => {
        nextGrid[y][x] = TILE.HALLWAY;
      });
      path.forEach(({ x, y }) => {
        [
          this.getCellIndex(x, y),
          this.getCellIndex(x - 1, y),
          this.getCellIndex(x, y - 1),
          this.getCellIndex(x - 1, y - 1),
        ].forEach((block) => {
          blockCosts[block] = this.getBlockCost(block, nextGrid, reserved);
        });
      });
      this.paths.push(path);
    };

    const roomCount = new Set(entrances.map(({ room }) => room)).size;
    const connected = new Set();
    const finder = new RouteFinder(blockCosts, this.gridWidth);
    const connectRoom = (room) => {
      connected.add(room);
      entrances
        .filter((entrance) => entrance.room === room)
        .forEach(({ blocks }) => finder.addStarts(blocks));
    };
    const isConnected = ({ room }) => connected.has(room);
    const isNew = ({ room }) => !connected.has(room);

    this.paths = [];
    connectRoom(this.getRandomIndex(roomCount));
    while (connected.size < roomCount) {
      const route = finder.find((block) => findEntrance(block, isNew));
      const start = route[0];
      const end = findEntrance(route[route.length - 1], isNew);
      const startsAtHallway = blockCosts[start] === ROUTE_COST.HALLWAY;
      addHallway(
        route,
        startsAtHallway ? [end] : [findEntrance(start, isConnected), end],
      );
      finder.addStarts(route);
      connectRoom(end.room);
    }

    const loopFinder = new RouteFinder(blockCosts, this.gridWidth);
    entrances.forEach((entrance) => {
      if (entrance.isUsed || this.prng() >= LOOP_CHANCE) {
        return;
      }
      const isOther = ({ room, isUsed }) => room !== entrance.room && !isUsed;
      loopFinder.clear();
      loopFinder.addStarts(entrance.blocks);
      const route = loopFinder.find(
        (block) => findEntrance(block, isOther),
        MAX_LOOP_COST,
      );
      if (route !== null) {
        const end = findEntrance(route[route.length - 1], isOther);
        addHallway(route, [entrance, end]);
      }
    });
  }

  /**
   * Computes the cost for a route to use a 2x2 block of tiles.
   * @param {number} block - The block, see getBlockCells().
   * @param {number[][]} grid - Grid snapshot to use for the costs.
   * @param {Uint8Array} reserved - 1 for every tile that no hallway can use.
   * @returns {number} One of ROUTE_COST, or 0 when no hallway can go there.
   */
  getBlockCost(block, grid, reserved) {
    const cells = this.getBlockCells(block);
    if (
      cells.some(
        ({ x, y }) =>
          !this.canCarveHallwayCell(x, y) ||
          reserved[this.getCellIndex(x, y)] === 1,
      )
    ) {
      return 0;
    }
    const tiles = cells.map(({ x, y }) => grid[y][x]);
    if (tiles.includes(TILE.WALL)) {
      return ROUTE_COST.ROCK;
    }
    return tiles.every((tile) => tile === TILE.HALLWAY)
      ? ROUTE_COST.HALLWAY
      : ROUTE_COST.CAVE;
  }

  /**
   * Lists the tiles of a 2x2 block.
   * @param {number} block - Index of the top left tile, from getCellIndex().
   * @returns {Array<{x: number, y: number}>} The tiles. Some are outside the grid
   *   for a block at its edge.
   */
  getBlockCells(block) {
    const x = block % this.gridWidth;
    const y = (block - x) / this.gridWidth;
    return getRoomGrid(x, y, 2, 2);
  }

  /**
   * Adds the doors that rooms have at their entrances. A door that is close to
   * another one is left out, because a short hallway with a door at both ends
   * looks like an airlock.
   * @param {number[][]} nextGrid - Target grid being edited.
   * @param {Array<Object>} entrances - Entrances of all rooms.
   */
  createEntranceDoors(nextGrid, entrances) {
    const doors = [];
    entrances.forEach(({ cells, isDoor, isUsed }) => {
      const isFarFrom = (door) =>
        cells.every(
          ({ x, y }) =>
            Math.abs(door.x - x) + Math.abs(door.y - y) >= MIN_DOOR_DISTANCE,
        );
      if (isDoor && isUsed && doors.every(isFarFrom)) {
        doors.push(...cells);
        cells.forEach((cell) => {
          nextGrid[cell.y][cell.x] = TILE.DOOR;
        });
      }
    });
  }

  /**
   * Numbers the tiles of the grid row by row.
   * @param {number} x - The x coordinate.
   * @param {number} y - The y coordinate.
   * @returns {number} A number that is different for every tile.
   */
  getCellIndex(x, y) {
    return y * this.gridWidth + x;
  }

  /**
   * Converts any remaining walkable tiles into walls.
   */
  fillWalkable() {
    const nextGrid = cloneGrid(this.grid);
    for (let row = 0; row < this.gridLength; row += 1) {
      for (let column = 0; column < this.gridWidth; column += 1) {
        if (nextGrid[row][column] === TILE.WALKABLE) {
          nextGrid[row][column] = TILE.WALL;
        }
      }
    }
    this.grid = nextGrid;
  }

  /**
   * Scans the grid for valid rectangular room areas and stores them.
   */
  createRooms() {
    const width = this.gridWidth;
    const length = this.gridLength;
    const grid = this.grid;
    // Cutouts are written to a copy, because this.grid was already yielded.
    const nextGrid = cloneGrid(grid);

    // runRight[i] / runDown[i]: number of consecutive non-wall cells starting
    // at cell i and going right / down. These equal countRoomWidth(x, y, 1)
    // and countRoomLength(x, y, 1) for non-wall cells, without rescanning.
    const runRight = new Int32Array(width * length);
    const runDown = new Int32Array(width * length);
    for (let row = length - 1; row >= 0; row -= 1) {
      const gridRow = grid[row];
      for (let column = width - 1; column >= 0; column -= 1) {
        if (gridRow[column] !== TILE.WALL) {
          const index = row * width + column;
          runRight[index] = column + 1 < width ? runRight[index + 1] + 1 : 1;
          runDown[index] = row + 1 < length ? runDown[index + width] + 1 : 1;
        }
      }
    }

    let roomCandidates = [];
    for (let row = 0; row < length; row += 1) {
      for (let column = 0; column < width; column += 1) {
        if (grid[row][column] !== TILE.WALL) {
          const rowOffset = row * width + column;
          const roomWidth = runRight[rowOffset];
          if (roomWidth >= this.minRoomWidth) {
            let roomLength = length;
            for (let j = 0; j < roomWidth; j += 1) {
              const columnLength = runDown[rowOffset + j];
              if (columnLength < roomLength) {
                roomLength = columnLength;
              }
            }
            if (roomLength >= this.minRoomLength && roomLength !== length) {
              roomCandidates.push({
                x: column,
                y: row,
                width: roomWidth,
                length: roomLength,
                area: roomWidth * roomLength,
              });
            }
          }
        }
      }
    }

    if (roomCandidates.length === 0) {
      roomCandidates = this.getNarrowRoomCandidates(runRight, runDown);
    }

    roomCandidates.sort((a, b) => {
      if (a.area !== b.area) {
        return b.area - a.area;
      }
      if (a.y !== b.y) {
        return a.y - b.y;
      }
      return a.x - b.x;
    });

    // Occupied cells, indexed by y * width + x.
    const occupied = new Uint8Array(width * length);
    const nextRooms = [];

    roomCandidates.forEach((candidate) => {
      let intersects = false;

      for (
        let roomRow = candidate.y;
        roomRow < candidate.y + candidate.length;
        roomRow += 1
      ) {
        const rowStart = roomRow * width + candidate.x;
        for (let offset = 0; offset < candidate.width; offset += 1) {
          if (occupied[rowStart + offset] === 1) {
            intersects = true;
            break;
          }
        }

        if (intersects) {
          break;
        }
      }

      if (!intersects) {
        let room = getRoomGrid(
          candidate.x,
          candidate.y,
          candidate.width,
          candidate.length,
        );

        const maxOffsetX = candidate.width - this.minRoomWidth;
        const maxOffsetY = candidate.length - this.minRoomLength;

        const validOffsetsX = [];
        for (let x = 0; x <= maxOffsetX; x += 1) {
          if (x !== 1 && maxOffsetX - x !== 1) {
            validOffsetsX.push(x);
          }
        }

        const validOffsetsY = [];
        for (let y = 0; y <= maxOffsetY; y += 1) {
          if (y !== 1 && maxOffsetY - y !== 1) {
            validOffsetsY.push(y);
          }
        }

        const hasPlusTwoSpace = maxOffsetX >= 2 || maxOffsetY >= 2;

        // 50% chance to carve a negative space if there is enough room.
        // It enforces at least one +2 space on a side and never +1 space on any other side.
        if (
          hasPlusTwoSpace &&
          validOffsetsX.length > 0 &&
          validOffsetsY.length > 0 &&
          this.prng() > 0.5
        ) {
          const cutoutWidth = this.minRoomWidth;
          const cutoutLength = this.minRoomLength;

          // Randomly choose an offset, then move it if it would break the room
          const offsetX =
            validOffsetsX[Math.floor(this.prng() * validOffsetsX.length)];
          const offsetY =
            validOffsetsY[Math.floor(this.prng() * validOffsetsY.length)];
          const cutout = this.getClosestCutoutOffset(
            { x: offsetX, y: offsetY },
            validOffsetsX,
            validOffsetsY,
            maxOffsetX,
            maxOffsetY,
          );

          if (cutout !== null) {
            const cutoutStartX = candidate.x + cutout.x;
            const cutoutStartY = candidate.y + cutout.y;

            // Filter out the negative space cells and turn them into walls
            room = room.filter((cell) => {
              const inCutout =
                cell.x >= cutoutStartX &&
                cell.x < cutoutStartX + cutoutWidth &&
                cell.y >= cutoutStartY &&
                cell.y < cutoutStartY + cutoutLength;

              if (inCutout) {
                nextGrid[cell.y][cell.x] = TILE.WALL;
                // Keeps smaller rooms from being placed on the new walls.
                occupied[cell.y * width + cell.x] = 1;
              }
              return !inCutout;
            });
          }
        }

        room.forEach((cell) => {
          occupied[cell.y * width + cell.x] = 1;
        });
        nextRooms.push(room);
      }
    });

    this.grid = nextGrid;
    this.rooms = nextRooms;
    this.roomNames = nextRooms.map(() => null);
    this.roomCenters = [];
  }

  /**
   * Finds the largest room starting at each cell, trying every width. This is
   * for caves where no room fits at full width, so that a cave with space for a
   * room never becomes a solid wall.
   * @param {Int32Array} runRight - Open cells to the right, by y * gridWidth + x.
   * @param {Int32Array} runDown - Open cells downwards, by y * gridWidth + x.
   * @returns {Array<{x: number, y: number, width: number, length: number, area: number}>} Room candidates.
   */
  getNarrowRoomCandidates(runRight, runDown) {
    const candidates = [];
    for (let y = 0; y < this.gridLength; y += 1) {
      for (let x = 0; x < this.gridWidth; x += 1) {
        const index = y * this.gridWidth + x;
        let length = this.gridLength;
        let best = null;
        for (let width = 1; width <= runRight[index]; width += 1) {
          length = Math.min(length, runDown[index + width - 1]);
          if (length < this.minRoomLength) {
            break;
          }
          const area = width * length;
          if (
            width >= this.minRoomWidth &&
            (best === null || area > best.area)
          ) {
            best = { x, y, width, length, area };
          }
        }
        if (best !== null) {
          candidates.push(best);
        }
      }
    }
    return candidates;
  }

  /**
   * Finds the cutout offset closest to the desired one that keeps the room whole:
   * the remaining cells stay connected and still fit a minimum size room.
   * @param {{x: number, y: number}} desired - Offset to stay close to.
   * @param {number[]} offsetsX - Allowed x offsets.
   * @param {number[]} offsetsY - Allowed y offsets.
   * @param {number} maxOffsetX - Room width minus cutout width.
   * @param {number} maxOffsetY - Room length minus cutout length.
   * @returns {{x: number, y: number} | null} The offset, or null when none fits.
   */
  getClosestCutoutOffset(desired, offsetsX, offsetsY, maxOffsetX, maxOffsetY) {
    let closest = null;
    let closestDistance = Number.POSITIVE_INFINITY;

    offsetsY.forEach((y) => {
      offsetsX.forEach((x) => {
        // A cutout as wide or as long as the room must sit at one end of it.
        const splitsRoom =
          (maxOffsetX === 0 && y > 0 && y < maxOffsetY) ||
          (maxOffsetY === 0 && x > 0 && x < maxOffsetX);
        // The cutout has the minimum room size, so a minimum size room must fit
        // entirely on one side of it.
        const fitsMinimumRoom =
          Math.max(x, maxOffsetX - x) >= this.minRoomWidth ||
          Math.max(y, maxOffsetY - y) >= this.minRoomLength;
        if (splitsRoom || !fitsMinimumRoom) {
          return;
        }

        const dx = x - desired.x;
        const dy = y - desired.y;
        const distance = dx * dx + dy * dy;
        if (distance < closestDistance) {
          closestDistance = distance;
          closest = { x, y };
        }
      });
    });

    return closest;
  }

  /**
   * Returns all non-wall cells connected to the provided tile using 4-way flood fill.
   * @param {{x: number, y: number}} start - The coordinate to flood fill from.
   * @returns {Set<number>} Set of coordinate keys connected to the start tile.
   */
  getConnectedCellsFrom(start) {
    const coordKey = (x, y) => (x << 16) | (y & 0xffff);
    const mask = this.getConnectedMaskFrom(start);
    const connected = new Set();
    for (let y = 0; y < this.gridLength; y += 1) {
      for (let x = 0; x < this.gridWidth; x += 1) {
        if (mask[y * this.gridWidth + x] === 1) {
          connected.add(coordKey(x, y));
        }
      }
    }
    return connected;
  }

  /**
   * Flood fills (4-way) from a tile and marks every connected non-wall cell.
   * @param {{x: number, y: number}} start - The coordinate to flood fill from.
   * @returns {Uint8Array} Mask indexed by y * gridWidth + x; 1 when connected.
   */
  getConnectedMaskFrom(start) {
    const width = this.gridWidth;
    const length = this.gridLength;
    const grid = this.grid;
    const connected = new Uint8Array(width * length);

    if (this.isOutOfBounds(start.x, start.y)) {
      return connected;
    }

    // Cells are marked when pushed, so each cell enters the stack at most once.
    const visited = new Uint8Array(width * length);
    const stack = [start.y * width + start.x];
    visited[stack[0]] = 1;

    while (stack.length > 0) {
      const index = stack.pop();
      const x = index % width;
      const y = (index - x) / width;

      if (grid[y][x] === TILE.WALL) {
        continue;
      }
      connected[index] = 1;

      if (x + 1 < width && visited[index + 1] === 0) {
        visited[index + 1] = 1;
        stack.push(index + 1);
      }
      if (x > 0 && visited[index - 1] === 0) {
        visited[index - 1] = 1;
        stack.push(index - 1);
      }
      if (y + 1 < length && visited[index + width] === 0) {
        visited[index + width] = 1;
        stack.push(index + width);
      }
      if (y > 0 && visited[index - width] === 0) {
        visited[index - width] = 1;
        stack.push(index - width);
      }
    }

    return connected;
  }

  /**
   * Culls isolated caverns and rooms by keeping only tiles connected to a room anchor.
   * @returns {void}
   */
  removeRooms() {
    const anchor = this.getConnectivityAnchor();
    if (anchor === null) {
      this.rooms = [];
      this.roomNames = [];
      this.roomIndexes = this.getRoomIndexes();
      this.roomCenters = [];
      this.connectedRooms = [];
      this.paths = [];
      return;
    }

    const connectedCells = this.getConnectedMaskFrom(anchor);
    const width = this.gridWidth;

    const nextGrid = cloneGrid(this.grid);
    for (let y = 0; y < this.gridLength; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (
          this.grid[y][x] !== TILE.WALL &&
          connectedCells[y * width + x] === 0
        ) {
          nextGrid[y][x] = TILE.WALL;
        }
      }
    }
    this.grid = nextGrid;

    const validRooms = [];
    const validNames = [];
    this.rooms.forEach((room, index) => {
      if (room.length > 0) {
        const cell = room[0];
        if (connectedCells[cell.y * width + cell.x] === 1) {
          validRooms.push(room);
          validNames.push(this.roomNames[index]);
        }
      }
    });

    this.rooms = validRooms;
    this.roomNames = validNames;
    this.roomIndexes = this.getRoomIndexes();
    this.roomCenters = this.getRoomCenters();
    this.connectedRooms = this.getConnectedRoomIndexes();
    this.paths = [];
  }

  /**
   * Applies one step of cellular automata smoothing across the entire grid.
   * @returns {boolean} False when nothing changed, so more steps have no effect.
   */
  smoothStep() {
    return this.updateCaveTiles((x, y) => this.createWall(x, y));
  }

  /**
   * Applies one step of cellular automata smoothing specifically tailored for room boundaries.
   * @returns {boolean} False when nothing changed, so more steps have no effect.
   */
  smoothStepAroundRooms() {
    return this.updateCaveTiles((x, y) => this.createWallAroundRooms(x, y));
  }

  /**
   * Replaces every wall and walkable tile with a newly computed one.
   * @param {function(number, number): number} getTile - Returns the new tile at (x, y).
   * @returns {boolean} True when at least one tile changed.
   */
  updateCaveTiles(getTile) {
    const nextGrid = cloneGrid(this.grid);
    let changed = false;
    for (let row = 0; row < this.gridLength; row += 1) {
      for (let column = 0; column < this.gridWidth; column += 1) {
        const tile = this.grid[row][column];
        if (tile <= TILE.WALL) {
          const nextTile = getTile(column, row);
          nextGrid[row][column] = nextTile;
          changed = changed || nextTile !== tile;
        }
      }
    }
    this.grid = nextGrid;
    return changed;
  }

  /**
   * Determines the new state of a cell based on neighbor wall counts.
   * @param {number} x - The x coordinate.
   * @param {number} y - The y coordinate.
   * @returns {number} The new tile type.
   */
  createWall(x, y) {
    if (
      x === 0 ||
      y === 0 ||
      x === this.gridWidth - 1 ||
      y === this.gridLength - 1
    ) {
      return TILE.WALL;
    }
    let value = this.grid[y][x];
    const numWalls = this.countAdjacentWalls(x, y);
    if (numWalls > 4) {
      value = TILE.WALL;
    } else if (numWalls < 4) {
      value = TILE.WALKABLE;
    }
    return value;
  }

  /**
   * Determines the new state of a cell near rooms, prioritizing wall density.
   * @param {number} x - The x coordinate.
   * @param {number} y - The y coordinate.
   * @returns {number} The new tile type.
   */
  createWallAroundRooms(x, y) {
    if (
      x === 0 ||
      y === 0 ||
      x === this.gridWidth - 1 ||
      y === this.gridLength - 1
    ) {
      return TILE.WALL;
    }
    let value = this.grid[y][x];
    const numWalls = this.countAdjacentWalls(x, y);
    if (numWalls > 2) {
      value = TILE.WALL;
    }
    return value;
  }

  /**
   * Checks if a specific cell represents a wall or is out of grid bounds.
   * @param {number} x - The x coordinate.
   * @param {number} y - The y coordinate.
   * @returns {boolean} True if the cell is a wall or out of bounds.
   */
  isWall(x, y) {
    if (this.isOutOfBounds(x, y)) {
      return true;
    }
    if (this.grid[y][x] === TILE.WALL) {
      return true;
    }
    return false;
  }

  /**
   * Checks if a coordinate is strictly outside the array indices of the grid.
   * @param {number} x - The x coordinate.
   * @param {number} y - The y coordinate.
   * @returns {boolean} True if out of bounds.
   */
  isOutOfBounds(x, y) {
    if (x < 0 || y < 0) {
      return true;
    }
    if (x >= this.gridWidth || y >= this.gridLength) {
      return true;
    }
    return false;
  }

  /**
   * Counts the walls in the 3x3 block around a point, including the point itself.
   * @param {number} x - The x coordinate.
   * @param {number} y - The y coordinate.
   * @returns {number} The number of walls (0-9).
   */
  countAdjacentWalls(x, y) {
    if (x > 0 && y > 0 && x < this.gridWidth - 1 && y < this.gridLength - 1) {
      // Interior cell: all 9 cells are in bounds, so read rows directly.
      const above = this.grid[y - 1];
      const middle = this.grid[y];
      const below = this.grid[y + 1];
      return (
        (above[x - 1] === TILE.WALL) +
        (above[x] === TILE.WALL) +
        (above[x + 1] === TILE.WALL) +
        (middle[x - 1] === TILE.WALL) +
        (middle[x] === TILE.WALL) +
        (middle[x + 1] === TILE.WALL) +
        (below[x - 1] === TILE.WALL) +
        (below[x] === TILE.WALL) +
        (below[x + 1] === TILE.WALL)
      );
    }

    let wallCounter = 0;
    if (this.isWall(x - 1, y - 1)) {
      wallCounter += 1;
    }
    if (this.isWall(x - 1, y)) {
      wallCounter += 1;
    }
    if (this.isWall(x - 1, y + 1)) {
      wallCounter += 1;
    }
    if (this.isWall(x, y - 1)) {
      wallCounter += 1;
    }
    if (this.isWall(x, y)) {
      wallCounter += 1;
    }
    if (this.isWall(x, y + 1)) {
      wallCounter += 1;
    }
    if (this.isWall(x + 1, y - 1)) {
      wallCounter += 1;
    }
    if (this.isWall(x + 1, y)) {
      wallCounter += 1;
    }
    if (this.isWall(x + 1, y + 1)) {
      wallCounter += 1;
    }
    return wallCounter;
  }

  /**
   * Scans to the right to find the total un-interrupted width of a potential room.
   * @param {number} x - The starting x coordinate.
   * @param {number} y - The y coordinate.
   * @param {number} counter - The initial width counter.
   * @returns {number} The full width.
   */
  countRoomWidth(x, y, counter) {
    let currentX = x;
    let currentCounter = counter;
    while (!this.isWall(currentX + 1, y)) {
      currentX += 1;
      currentCounter += 1;
    }
    return currentCounter;
  }

  /**
   * Scans downwards to find the total un-interrupted length of a potential room.
   * @param {number} x - The x coordinate.
   * @param {number} y - The starting y coordinate.
   * @param {number} counter - The initial length counter.
   * @returns {number} The full length.
   */
  countRoomLength(x, y, counter) {
    let currentY = y;
    let currentCounter = counter;
    while (!this.isWall(x, currentY + 1)) {
      currentY += 1;
      currentCounter += 1;
    }
    return currentCounter;
  }

  /**
   * Computes room connections starting from a random room while preserving full reachability.
   * @param {number} startRoomIndex - The room index selected to seed the connection tree.
   * @param {Array<{x: number, y: number}>} roomCenters - Center points for each room.
   * @returns {Array<{from: number, to: number}>} Selected room-to-room connection pairs.
   */
  getRoomConnectionPairs(startRoomIndex, roomCenters) {
    const visited = new Array(this.rooms.length).fill(false);
    visited[startRoomIndex] = true;
    let visitedCount = 1;
    const pairs = [];

    while (visitedCount < this.rooms.length) {
      const nextFromIndex = this.getRandomVisitedRoomIndex(visited);
      const nextToIndex = this.getClosestUnvisitedRoomIndex(
        nextFromIndex,
        visited,
        roomCenters,
      );
      const bestPair =
        nextToIndex === -1
          ? null
          : {
              from: nextFromIndex,
              to: nextToIndex,
            };

      if (bestPair === null) {
        break;
      }

      visited[bestPair.to] = true;
      visitedCount += 1;
      pairs.push(bestPair);
    }

    return pairs;
  }

  /**
   * Returns a deterministic random index within the provided length.
   * @param {number} length - Upper bound for the index selection.
   * @returns {number} A random index between 0 and length - 1.
   */
  getRandomIndex(length) {
    return Math.floor(this.prng() * length);
  }

  /**
   * Returns a random cell within a room to be used as an anchor.
   * Prioritizes cells that do not touch any walls to ensure the 2x2 hallway
   * maker doesn't scrape walls or carve corners. Falls back to the safest
   * available middle cells for smaller rooms.
   * @param {Array<{x: number, y: number}>} room - Room cell list.
   * @returns {{x: number, y: number}} A valid coordinate inside the room.
   */
  getRandomRoomAnchor(room) {
    // Priority 1: Cells fully inside the room, not touching any walls.
    let validCells = room.filter(
      (cell) => this.countAdjacentWalls(cell.x, cell.y) === 0,
    );

    if (validCells.length > 0) {
      return validCells[this.getRandomIndex(validCells.length)];
    }

    // Priority 2: For smaller rooms, find cells where the 2x2 stamp
    // doesn't immediately carve a wall.
    validCells = room.filter((cell) => {
      const stampCells = this.getHallwayStampCells(cell);
      return stampCells.every(
        (stampCell) => this.isWall(stampCell.x, stampCell.y) === false,
      );
    });

    if (validCells.length > 0) {
      return this.getRoomMiddleAnchor(validCells);
    }

    // Ultimate fallback for extremely small or misshapen rooms.
    return this.getRoomMiddleAnchor(room);
  }

  /**
   * Returns the best middle anchor for a room, using a random tie-break when needed.
   * @param {Array<{x: number, y: number}>} room - Room cell list.
   * @returns {{x: number, y: number}} A coordinate near the room middle.
   */
  getRoomMiddleAnchor(room) {
    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;

    room.forEach((cell) => {
      if (cell.x < minX) {
        minX = cell.x;
      }
      if (cell.x > maxX) {
        maxX = cell.x;
      }
      if (cell.y < minY) {
        minY = cell.y;
      }
      if (cell.y > maxY) {
        maxY = cell.y;
      }
    });

    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    const middleCells = [];
    let bestDistance = Number.POSITIVE_INFINITY;

    room.forEach((cell) => {
      const dx = cell.x - centerX;
      const dy = cell.y - centerY;
      const distance = dx * dx + dy * dy;

      if (distance < bestDistance) {
        bestDistance = distance;
        middleCells.length = 0;
        middleCells.push(cell);
      } else if (distance === bestDistance) {
        middleCells.push(cell);
      }
    });

    return middleCells[this.getRandomIndex(middleCells.length)];
  }

  /**
   * Chooses a random already-visited room index from the connection tree.
   * @param {boolean[]} visited - Room visitation flags.
   * @returns {number} Random visited room index.
   */
  getRandomVisitedRoomIndex(visited) {
    const visitedIndexes = [];

    for (let index = 0; index < visited.length; index += 1) {
      if (visited[index]) {
        visitedIndexes.push(index);
      }
    }

    return visitedIndexes[this.getRandomIndex(visitedIndexes.length)];
  }

  /**
   * Finds the nearest unvisited room to the provided visited room index.
   * @param {number} fromIndex - Visited room index to connect from.
   * @param {boolean[]} visited - Room visitation flags.
   * @param {Array<{x: number, y: number}>} roomCenters - Center points for each room.
   * @returns {number} Closest unvisited room index, or -1 when none remain.
   */
  getClosestUnvisitedRoomIndex(fromIndex, visited, roomCenters) {
    const fromCenter = roomCenters[fromIndex];
    let nearestIndex = -1;
    let nearestDistance = Number.POSITIVE_INFINITY;

    for (let roomIndex = 0; roomIndex < roomCenters.length; roomIndex += 1) {
      if (visited[roomIndex]) {
        continue;
      }

      const roomCenter = roomCenters[roomIndex];
      const dx = roomCenter.x - fromCenter.x;
      const dy = roomCenter.y - fromCenter.y;
      const distance = dx * dx + dy * dy;

      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestIndex = roomIndex;
      }
    }

    return nearestIndex;
  }

  /**
   * Chooses a connectivity anchor from an existing room or open cell.
   * @returns {{x: number, y: number} | null} Coordinate to use for reachability checks.
   */
  getConnectivityAnchor() {
    if (this.rooms.length > 0) {
      const room = this.rooms[this.getRandomIndex(this.rooms.length)];
      return this.getRoomMiddleAnchor(room);
    }

    for (let y = 0; y < this.gridLength; y += 1) {
      for (let x = 0; x < this.gridWidth; x += 1) {
        if (this.grid[y][x] !== TILE.WALL) {
          return { x, y };
        }
      }
    }

    return null;
  }

  /**
   * Finds the tile of each room that is closest to the middle of the room.
   * @returns {Array<{x: number, y: number}>} Coordinates, always inside the room
   *   and never at a door.
   */
  getRoomCenters() {
    return this.rooms.map((room) => {
      const middle = this.getRoomCenter(room);
      let closest = null;
      let closestDistance = Number.POSITIVE_INFINITY;
      room.forEach((cell) => {
        const dx = cell.x - middle.x;
        const dy = cell.y - middle.y;
        const distance = dx * dx + dy * dy;
        if (
          distance < closestDistance &&
          this.grid[cell.y][cell.x] !== TILE.DOOR
        ) {
          closestDistance = distance;
          closest = cell;
        }
      });
      return { x: closest.x, y: closest.y };
    });
  }

  /**
   * Creates and configures a pathfinder for hallway carving. It never walks
   * through walls or cuts corners.
   * @param {number[][]} grid - Grid snapshot to use for traversal costs.
   * @param {Float64Array} [costs] - Precomputed costs from getHallwayCosts(grid).
   *   The pathfinder keeps a live reference, so later updates are seen.
   * @returns {Object} Configured pathfinder instance.
   */
  createHallwayPathfinder(grid, costs = this.getHallwayCosts(grid)) {
    const finder = new aStar.run();
    finder.enableSync();
    finder.enableDiagonals();
    finder.disableCornerCutting();
    finder.setGrid(grid);
    finder.setAcceptableTiles(this.getHallwayTraversalTiles());
    finder.setAdditionalPointCosts(costs);
    return finder;
  }

  /**
   * Creates a pathfinder that may also dig through walls. It is only for rooms
   * with no open route between them, and its cost keeps the digging short.
   * @param {number[][]} grid - Grid snapshot to use for traversal costs.
   * @param {Float64Array} [costs] - Precomputed costs from getHallwayCosts(grid).
   * @returns {Object} Configured pathfinder instance.
   */
  createTunnelPathfinder(grid, costs = this.getHallwayCosts(grid)) {
    const finder = this.createHallwayPathfinder(grid, costs);
    finder.setAcceptableTiles([...this.getHallwayTraversalTiles(), TILE.WALL]);
    return finder;
  }

  /**
   * Computes the traversal cost of every cell for hallway pathfinding. A cell's
   * cost is the sum of tile costs under its 2x2 hallway stamp (see
   * getHallwayStampCells): hallway 1, room 10, walkable 100, wall or out of
   * bounds 1000. Border cells cost Infinity because they cannot be carved.
   * @param {number[][]} grid - Grid snapshot to use for traversal costs.
   * @returns {Float64Array} Cost per cell, indexed by y * gridWidth + x.
   */
  getHallwayCosts(grid) {
    const costs = new Float64Array(this.gridWidth * this.gridLength);
    for (let y = 0; y < this.gridLength; y += 1) {
      for (let x = 0; x < this.gridWidth; x += 1) {
        costs[y * this.gridWidth + x] = this.getHallwayCost(grid, x, y);
      }
    }
    return costs;
  }

  /**
   * Marks where a two cell wide hallway fits without touching a wall.
   * @param {Float64Array} costs - Costs from getHallwayCosts().
   * @returns {number[][]} Grid with WALKABLE where a hallway fits, else WALL.
   */
  getClearanceGrid(costs) {
    return Array.from({ length: this.gridLength }, (_, y) =>
      Array.from({ length: this.gridWidth }, (__, x) =>
        this.getClearanceTile(costs[y * this.gridWidth + x]),
      ),
    );
  }

  /**
   * Converts a hallway cost to a clearance tile (see getClearanceGrid).
   * @param {number} cost - Cost from getHallwayCost().
   * @returns {number} WALKABLE when no cell under the stamp is a wall, else WALL.
   */
  getClearanceTile(cost) {
    // Four open cells cost at most 400, so any wall pushes the cost past this.
    return cost < HALLWAY_TILE_COST[TILE.WALL] ? TILE.WALKABLE : TILE.WALL;
  }

  /**
   * Recomputes hallway costs and clearance for every cell whose stamp overlaps a changed cell.
   * A stamp reaches at most one cell in each direction, so the 3x3 block around
   * each changed cell covers everything that can be affected.
   * @param {number[][]} grid - Grid snapshot after the change.
   * @param {Float64Array} costs - Costs to update in place.
   * @param {number[][]} clearance - Clearance grid to update in place.
   * @param {Array<{x: number, y: number}>} changedCells - Cells that changed.
   */
  updateHallwayCosts(grid, costs, clearance, changedCells) {
    for (let i = 0; i < changedCells.length; i += 1) {
      const cell = changedCells[i];
      const minY = Math.max(0, cell.y - 1);
      const maxY = Math.min(this.gridLength - 1, cell.y + 1);
      const minX = Math.max(0, cell.x - 1);
      const maxX = Math.min(this.gridWidth - 1, cell.x + 1);
      for (let y = minY; y <= maxY; y += 1) {
        for (let x = minX; x <= maxX; x += 1) {
          const cost = this.getHallwayCost(grid, x, y);
          costs[y * this.gridWidth + x] = cost;
          clearance[y][x] = this.getClearanceTile(cost);
        }
      }
    }
  }

  /**
   * Computes the hallway traversal cost for one cell (see getHallwayCosts).
   * @param {number[][]} grid - Grid snapshot to use for traversal costs.
   * @param {number} x - The x coordinate.
   * @param {number} y - The y coordinate.
   * @returns {number} Total cost of the cell's 2x2 hallway stamp.
   */
  getHallwayCost(grid, x, y) {
    if (!this.canCarveHallwayCell(x, y)) {
      return Number.POSITIVE_INFINITY;
    }

    // Same stamp shape as getHallwayStampCells, without allocating cells.
    const otherX = x + (x + 1 < this.gridWidth - 1 ? 1 : -1);
    const otherY = y + (y + 1 < this.gridLength - 1 ? 1 : -1);
    const xInBounds = x >= 0 && x < this.gridWidth;
    const otherXInBounds = otherX >= 0 && otherX < this.gridWidth;
    const row = y >= 0 && y < this.gridLength ? grid[y] : null;
    const otherRow =
      otherY >= 0 && otherY < this.gridLength ? grid[otherY] : null;

    const tileCost = (gridRow, column, columnInBounds) => {
      if (gridRow === null || !columnInBounds) {
        return OUT_OF_BOUNDS_HALLWAY_COST;
      }
      return HALLWAY_TILE_COST[gridRow[column]] ?? 0;
    };

    return (
      tileCost(row, x, xInBounds) +
      tileCost(row, otherX, otherXInBounds) +
      tileCost(otherRow, x, xInBounds) +
      tileCost(otherRow, otherX, otherXInBounds)
    );
  }

  /**
   * Calculates the middle of a room's outline, which can lie in its cutout.
   * @param {Array<{x: number, y: number}>} room - The room cell list.
   * @returns {{x: number, y: number}} The integer center coordinate.
   */
  getRoomCenter(room) {
    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;

    room.forEach((cell) => {
      if (cell.x < minX) {
        minX = cell.x;
      }
      if (cell.x > maxX) {
        maxX = cell.x;
      }
      if (cell.y < minY) {
        minY = cell.y;
      }
      if (cell.y > maxY) {
        maxY = cell.y;
      }
    });

    return {
      x: Math.floor((minX + maxX) / 2),
      y: Math.floor((minY + maxY) / 2),
    };
  }

  /**
   * Finds a path between two room anchors using A* pathfinding.
   * @param {{x: number, y: number}} start - Start coordinate.
   * @param {{x: number, y: number}} end - End coordinate.
   * @returns {Array<{x: number, y: number}>} A path from start to end, or an empty array.
   */
  findPathBetweenPoints(finder, start, end) {
    let foundPath = null;
    finder.findPath(start.x, start.y, end.x, end.y, (path) => {
      foundPath = path;
    });
    finder.calculate();

    if (foundPath === null) {
      return [];
    }
    return foundPath;
  }

  /**
   * Collects all tile values a hallway may walk on. Walls are never included.
   * @returns {number[]} Unique traversable tile values.
   */
  getHallwayTraversalTiles() {
    return [TILE.WALKABLE, TILE.ROOM, TILE.HALLWAY];
  }

  /**
   * Carves a path as a hallway that is at least two cells wide.
   * @param {number[][]} nextGrid - Target grid being carved.
   * @param {Array<{x: number, y: number}>} path - Path cells to widen and carve.
   * @returns {Array<{x: number, y: number}>} Unique hallway cells carved for this path.
   */
  carveWideHallway(nextGrid, path) {
    if (path.length === 0) {
      return [];
    }

    const carved = [];
    const carvedKeys = new Set();

    for (let i = 0; i < path.length; i += 1) {
      const point = path[i];
      const cellsToCarve = this.getHallwayStampCells(point);
      const previous = i > 0 ? path[i - 1] : point;

      if (previous.x !== point.x && previous.y !== point.y) {
        // Also stamp the upper corner of a diagonal step. That opens both cells
        // beside the step and keeps the hallway two cells wide through it.
        const upper = previous.y < point.y ? previous : point;
        const lower = upper === previous ? point : previous;
        cellsToCarve.push(
          ...this.getHallwayStampCells({ x: lower.x, y: upper.y }),
        );
      }

      cellsToCarve.forEach((cell) => {
        if (!this.canCarveHallwayCell(cell.x, cell.y)) {
          return;
        }

        nextGrid[cell.y][cell.x] = TILE.HALLWAY;
        const key = (cell.x << 16) | (cell.y & 0xffff);
        if (!carvedKeys.has(key)) {
          carvedKeys.add(key);
          carved.push({ x: cell.x, y: cell.y });
        }
      });
    }

    return carved;
  }

  /**
   * Computes the set of cells to stamp for a 2-wide hallway segment.
   * @param {{x: number, y: number}} point - Current path point.
   * @returns {Array<{x: number, y: number}>} Cells to carve for this segment.
   */
  getHallwayStampCells(point) {
    const cells = [];
    const offsetX = point.x + 1 < this.gridWidth - 1 ? 1 : -1;
    const offsetY = point.y + 1 < this.gridLength - 1 ? 1 : -1;

    cells.push({ x: point.x, y: point.y });
    cells.push({ x: point.x + offsetX, y: point.y });
    cells.push({ x: point.x, y: point.y + offsetY });
    cells.push({ x: point.x + offsetX, y: point.y + offsetY });

    return cells;
  }

  /**
   * Checks whether a hallway cell can be carved without breaking border walls.
   * @param {number} x - X coordinate to carve.
   * @param {number} y - Y coordinate to carve.
   * @returns {boolean} True when the hallway cell is carveable.
   */
  canCarveHallwayCell(x, y) {
    if (this.isOutOfBounds(x, y)) {
      return false;
    }
    if (
      x === 0 ||
      y === 0 ||
      x === this.gridWidth - 1 ||
      y === this.gridLength - 1
    ) {
      return false;
    }
    return true;
  }

  /**
   * Computes which room indexes are currently reachable from a room anchor.
   * @returns {number[]} Connected room indexes.
   */
  getConnectedRoomIndexes() {
    if (this.rooms.length === 0) {
      return [];
    }

    const connectedCells = this.getConnectedMaskFrom(
      this.getConnectivityAnchor(),
    );
    const width = this.gridWidth;
    const connectedRooms = [];

    this.rooms.forEach((room, index) => {
      let isConnected = false;
      for (let i = 0; i < room.length; i += 1) {
        const cell = room[i];
        if (connectedCells[cell.y * width + cell.x] === 1) {
          isConnected = true;
          break;
        }
      }

      if (isConnected) {
        connectedRooms.push(index);
      }
    });

    return connectedRooms;
  }
}

/**
 * Generates an array of point coordinates that construct a room's grid.
 * @param {number} x - The top-left x coordinate of the room.
 * @param {number} y - The top-left y coordinate of the room.
 * @param {number} width - The width of the room.
 * @param {number} length - The length of the room.
 * @returns {Array<{x: number, y: number}>} An array of coordinate objects.
 */
function getRoomGrid(x, y, width, length) {
  const roomGrid = [];
  for (let row = y; row < y + length; row += 1) {
    for (let column = x; column < x + width; column += 1) {
      roomGrid.push({
        x: column,
        y: row,
      });
    }
  }
  return roomGrid;
}

/**
 * Yields the dungeon after each generation step.
 * @param {Dungeon} dungeon - A new dungeon.
 * @yields {Dungeon} The current state of the dungeon.
 * @returns {Dungeon} The final state of the dungeon.
 */
function* runSteps(dungeon) {
  const passes = Math.floor(
    (Math.sqrt(dungeon.gridWidth) * Math.sqrt(dungeon.gridLength)) / 2,
  );
  dungeon.fillRandom();
  yield dungeon;
  // Once a smoothing step changes nothing, later ones cannot either. They are
  // still yielded, so the number of steps depends only on the grid size.
  let changed = true;
  for (let i = 0; i < passes; i += 1) {
    changed = changed && dungeon.smoothStep();
    yield dungeon;
  }
  if (dungeon.options.premadeRooms) {
    dungeon.createPremadeRooms();
  }
  if (dungeon.rooms.length === 0) {
    dungeon.createRooms();
    dungeon.fillRooms();
    dungeon.createHallways();
  }
  yield dungeon;
  changed = true;
  for (let i = 0; i < passes; i += 1) {
    changed = changed && dungeon.smoothStepAroundRooms();
    yield dungeon;
  }
  dungeon.fillWalkable();
  return dungeon;
}

/**
 * Creates a dungeon one step at a time. Every step yields the same Dungeon
 * object, and the finished dungeon is the generator's return value.
 * @param {number} gridWidth - The total width of the dungeon grid.
 * @param {number} gridLength - The total length of the dungeon grid.
 * @param {number} percentWalls - The probability (0.0 to 1.0) of a cell initially becoming a wall.
 * @param {number} minRoomWidth - The minimum required width for a valid room.
 * @param {number} minRoomLength - The minimum required length for a valid room.
 * @param {string} seed - The string seed for the random number generator.
 * @param {{premadeRooms?: boolean}} [options] - Optional features, all off by default.
 * @returns {Generator<Dungeon, Dungeon>} Generator that runs one step per next() call.
 * @throws {TypeError|RangeError} When a numeric argument is missing or out of
 *   range, or an option is invalid.
 */
export function createDungeonSteps(
  gridWidth,
  gridLength,
  percentWalls,
  minRoomWidth,
  minRoomLength,
  seed,
  options = {},
) {
  return runSteps(
    new Dungeon(
      gridWidth,
      gridLength,
      percentWalls,
      minRoomWidth,
      minRoomLength,
      seed,
      options,
    ),
  );
}

/**
 * Creates a dungeon synchronously.
 * @param {number} gridWidth - The total width of the dungeon grid.
 * @param {number} gridLength - The total length of the dungeon grid.
 * @param {number} percentWalls - The probability (0.0 to 1.0) of a cell initially becoming a wall.
 * @param {number} minRoomWidth - The minimum required width for a valid room.
 * @param {number} minRoomLength - The minimum required length for a valid room.
 * @param {string} seed - The string seed for the random number generator.
 * @param {{premadeRooms?: boolean}} [options] - Optional features, all off by default.
 * @returns {Dungeon} The final state of the dungeon.
 * @throws {TypeError|RangeError} When a numeric argument is missing or out of
 *   range, or an option is invalid.
 */
const createDungeon = (
  gridWidth,
  gridLength,
  percentWalls,
  minRoomWidth,
  minRoomLength,
  seed,
  options,
) => {
  const generator = createDungeonSteps(
    gridWidth,
    gridLength,
    percentWalls,
    minRoomWidth,
    minRoomLength,
    seed,
    options,
  );
  let result = generator.next();
  while (!result.done) {
    result = generator.next();
  }
  return result.value;
};

export default createDungeon;
