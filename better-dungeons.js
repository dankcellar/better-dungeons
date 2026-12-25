import mulberry from "./utils/mulberry.js";
import hashString from "./utils/hash.js";
import aStar from "./utils/astar.js";
import getInteriors from "./utils/interiors.js";

const TILE = {
  WALKABLE: 0,
  WALL: 1,
  ROOM: 2,
  HALLWAY: 3,
};

// Per-tile cost used when a hallway stamp covers that tile (see
// createHallwayPathfinder). Indexed by tile value; any other value costs 0.
const HALLWAY_TILE_COST = [100, 1000, 10, 1];
const OUT_OF_BOUNDS_HALLWAY_COST = 1000;

// Value in dungeon.roomIndexes for tiles that belong to no room.
const NO_ROOM = -1;

// Chance for a room to stay as it is when the interiors option is on.
const PLAIN_ROOM_CHANCE = 0.1;

/**
 * Copies a grid row by row so each generation step gets its own snapshot.
 * @param {number[][]} grid - Grid to copy.
 * @returns {number[][]} A new grid with copied rows.
 */
const cloneGrid = (grid) => grid.map((row) => row.slice());

/**
 * Lists the four tiles next to a tile.
 * @param {{x: number, y: number}} cell - The tile.
 * @returns {Array<{x: number, y: number}>} Its neighbors, without diagonals.
 */
const getNeighbors = ({ x, y }) => [
  { x: x + 1, y },
  { x: x - 1, y },
  { x, y: y + 1 },
  { x, y: y - 1 },
];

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
 * @param {{doors?: boolean, interiors?: boolean}} options - Value passed by the caller.
 * @returns {{doors: boolean, interiors: boolean}} Every option with its value.
 */
const toOptions = (options) => {
  if (typeof options !== "object" || options === null) {
    throw new TypeError(`options must be an object, got ${String(options)}`);
  }
  // Side rooms are entered through a door, so interiors turn doors on.
  const { interiors = false, doors = interiors } = options;
  Object.entries({ interiors, doors }).forEach(([name, value]) => {
    if (typeof value !== "boolean") {
      throw new TypeError(`options.${name} must be true or false, got ${String(value)}`);
    }
  });
  if (interiors && !doors) {
    throw new TypeError("options.doors must not be false when options.interiors is true");
  }
  return { doors, interiors };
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
   * @param {{doors?: boolean, interiors?: boolean}} options - Optional features, all off by default.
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
    this.roomCenters = [];
    this.connectedRooms = [];
    this.paths = [];
    this.doors = [];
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
    this.doors = [];

    if (roomCenters.length === 0) {
      this.connectedRooms = [];
      this.paths = [];
      return;
    }

    if (roomCenters.length === 1) {
      this.paths = [];
      this.finishRooms([]);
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
    const routes = [];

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
        routes.push(path);
        this.updateHallwayCosts(nextGrid, costs, clearance, widenedPath);
      }
    }

    this.openCornerGaps(nextGrid);
    this.grid = nextGrid;
    this.fillRooms();
    this.paths = nextPaths;
    this.finishRooms(routes);
  }

  /**
   * Adds doors and interiors if those options are on, then checks which rooms
   * are connected.
   * @param {Array<Array<{x: number, y: number}>>} routes - Path of each hallway
   *   before it was widened, from room to room.
   */
  finishRooms(routes) {
    if (this.options.doors) {
      this.createDoors(routes);
      this.closeUnusedHallways();
    }
    if (this.options.interiors) {
      this.createInteriors();
    }
    this.connectedRooms = this.getConnectedRoomIndexes();
  }

  /**
   * Gives most rooms a pre-made interior with side rooms or solid tiles. A room
   * keeps its index, and its side rooms are added to the end of this.rooms. The
   * hallway tiles and the places of their doors stay the same, and every side
   * room gets one inner door.
   */
  createInteriors() {
    // A separate generator, so interiors take no random numbers from this.prng.
    const prng = mulberry(hashString(String(this.seed), 1));
    const nextGrid = cloneGrid(this.grid);
    const nextRooms = this.rooms.slice();
    const innerEdges = [];

    // The tiles of each room that are at a door, one list per door.
    const doorTiles = this.rooms.map(() => []);
    this.doors.forEach((door) => {
      doorTiles[door.room].push(door.inside);
      if (door.otherRoom !== NO_ROOM) {
        doorTiles[door.otherRoom].push(door.outside);
      }
    });

    this.rooms.forEach((room, index) => {
      const interior =
        prng() < PLAIN_ROOM_CHANCE
          ? null
          : this.getInterior(room, doorTiles[index], prng);
      if (interior === null) {
        return;
      }
      nextRooms[index] = interior.mainRoom;
      nextRooms.push(...interior.sideRooms);
      innerEdges.push(...interior.edges);
      interior.solidCells.forEach((cell) => {
        nextGrid[cell.y][cell.x] = TILE.WALL;
      });
    });

    this.grid = nextGrid;
    this.rooms = nextRooms;
    this.roomIndexes = this.getRoomIndexes();
    this.roomCenters = this.getRoomCenters();
    this.trimPaths();

    // A door can now be at a side room, so look up its rooms again.
    const hallwayDoors = this.doors.map(({ inside, outside }) =>
      this.getDoor({
        edges: inside.map((from, i) => ({ from, to: outside[i] })),
        index: 0,
      }),
    );
    const innerDoors = innerEdges.map(({ from, to }) => {
      const { edges } = this.getRoomBorder(from, to);
      return this.getDoor({ edges, index: Math.floor((edges.length - 1) / 2) });
    });
    this.doors = [...hallwayDoors, ...innerDoors];
  }

  /**
   * Finds a random interior that fits a room.
   * @param {Array<{x: number, y: number}>} room - Room cell list.
   * @param {Array<Array<{x: number, y: number}>>} doorTiles - Tiles of the room
   *   at each of its doors.
   * @param {function(): number} prng - Random number generator.
   * @returns {Object | null} The interior from fitInterior(), or null.
   */
  getInterior(room, doorTiles, prng) {
    const { minX, maxX, minY, maxY } = this.getRoomBounds(room);
    for (const layout of getInteriors(maxX - minX + 1, maxY - minY + 1, prng)) {
      const symbols = new Map(
        room.map((cell) => [
          this.getCellKey(cell),
          layout[cell.y - minY][cell.x - minX],
        ]),
      );
      const interior = this.fitInterior(room, symbols, doorTiles, prng);
      if (interior !== null) {
        return interior;
      }
    }
    return null;
  }

  /**
   * Divides a room into the spaces of an interior.
   * @param {Array<{x: number, y: number}>} room - Room cell list.
   * @param {Map<number, string>} symbols - Symbol of every cell of the room, by
   *   cell key. See utils/interiors.js for their meaning.
   * @param {Array<Array<{x: number, y: number}>>} doorTiles - Tiles of the room
   *   at each of its doors.
   * @param {function(): number} prng - Random number generator.
   * @returns {{mainRoom: Array<{x: number, y: number}>, sideRooms: Array<Array<{x: number, y: number}>>, solidCells: Array<{x: number, y: number}>, edges: Array<{from: {x: number, y: number}, to: {x: number, y: number}}>} | null}
   *   The parts of the room and an edge for the door of each side room, or null
   *   when the interior does not fit.
   */
  fitInterior(room, symbols, doorTiles, prng) {
    const spaces = new Map([[".", []]]);
    const solidCells = [];
    room.forEach((cell) => {
      const symbol = symbols.get(this.getCellKey(cell));
      if (symbol === "#") {
        solidCells.push(cell);
      } else if (spaces.has(symbol)) {
        spaces.get(symbol).push(cell);
      } else {
        spaces.set(symbol, [cell]);
      }
    });

    // A cutout of the room can remove everything that an interior adds.
    const isPlain = spaces.size === 1 && solidCells.length === 0;
    // A door that is two tiles wide has to lead into a single space.
    const splitsDoor = doorTiles.some((tiles) =>
      tiles.some(
        (tile) =>
          symbols.get(this.getCellKey(tile)) !==
          symbols.get(this.getCellKey(tiles[0])),
      ),
    );
    if (
      isPlain ||
      splitsDoor ||
      !solidCells.every((cell) => this.canBeSolid(cell, symbols)) ||
      ![...spaces.values()].every((cells) => this.isWideArea(cells))
    ) {
      return null;
    }
    const edges = this.getInnerEdges(spaces, symbols, prng);
    if (edges === null) {
      return null;
    }
    const [mainRoom, ...sideRooms] = spaces.values();
    return { mainRoom, sideRooms, solidCells, edges };
  }

  /**
   * Finds a place for the door of every side room. Side rooms that do not touch
   * the main room are entered through another side room.
   * @param {Map<string, Array<{x: number, y: number}>>} spaces - Cells of each
   *   space by symbol, with the main room first.
   * @param {Map<number, string>} symbols - Symbol of every cell, by cell key.
   * @param {function(): number} prng - Random number generator.
   * @returns {Array<{from: {x: number, y: number}, to: {x: number, y: number}}> | null}
   *   An edge into each side room, or null when one cannot be reached.
   */
  getInnerEdges(spaces, symbols, prng) {
    const innerEdges = [];
    const reached = new Set(["."]);
    // The loop also visits the spaces that are added while it runs.
    for (const symbol of reached) {
      const borders = new Map();
      spaces.get(symbol).forEach((from) => {
        getNeighbors(from).forEach((to) => {
          const other = symbols.get(this.getCellKey(to));
          if (spaces.has(other) && !reached.has(other)) {
            if (!borders.has(other)) {
              borders.set(other, []);
            }
            borders.get(other).push({ from, to });
          }
        });
      });
      borders.forEach((edges, other) => {
        reached.add(other);
        innerEdges.push(edges[Math.floor(prng() * edges.length)]);
      });
    }
    return reached.size === spaces.size ? innerEdges : null;
  }

  /**
   * Checks if a room tile can become solid. It must not be next to a hallway or
   * another room, or leave two room tiles that touch only at a corner.
   * @param {{x: number, y: number}} cell - A tile of the room.
   * @param {Map<number, string>} symbols - Symbol of every cell, by cell key.
   * @returns {boolean} True when the tile can become solid.
   */
  canBeSolid(cell, symbols) {
    const isSolid = (x, y) =>
      (symbols.get(this.getCellKey({ x, y })) ?? "#") === "#";
    const leavesCornerGap = [-1, 1].some((dx) =>
      [-1, 1].some(
        (dy) =>
          isSolid(cell.x + dx, cell.y + dy) &&
          !isSolid(cell.x + dx, cell.y) &&
          !isSolid(cell.x, cell.y + dy),
      ),
    );
    return !leavesCornerGap && !this.isAtOpening(cell);
  }

  /**
   * Checks if a room tile is right next to a hallway or another room.
   * @param {{x: number, y: number}} cell - A tile of a room.
   * @returns {boolean} True when a neighbor is open but not in the same room.
   */
  isAtOpening(cell) {
    return getNeighbors(cell).some(
      ({ x, y }) =>
        this.grid[y][x] > TILE.WALL &&
        this.roomIndexes[y][x] !== this.roomIndexes[cell.y][cell.x],
    );
  }

  /**
   * Checks if a block of two by two cells can move over a whole area without
   * leaving it. Such an area is connected and at least two cells wide everywhere.
   * @param {Array<{x: number, y: number}>} cells - The cells.
   * @returns {boolean} False also when there are no cells.
   */
  isWideArea(cells) {
    const keys = new Set(cells.map((cell) => this.getCellKey(cell)));
    // A block is named after its top left cell.
    const getBlockKeys = ({ x, y }) =>
      [
        { x, y },
        { x: x + 1, y },
        { x, y: y + 1 },
        { x: x + 1, y: y + 1 },
      ].map((cell) => this.getCellKey(cell));
    const isBlock = (cell) => getBlockKeys(cell).every((key) => keys.has(key));

    const start = cells.find((cell) => isBlock(cell));
    if (start === undefined) {
      return false;
    }
    const covered = new Set();
    const visited = new Set([this.getCellKey(start)]);
    const stack = [start];
    while (stack.length > 0) {
      const cell = stack.pop();
      getBlockKeys(cell).forEach((key) => covered.add(key));
      getNeighbors(cell).forEach((neighbor) => {
        const key = this.getCellKey(neighbor);
        if (!visited.has(key) && isBlock(neighbor)) {
          visited.add(key);
          stack.push(neighbor);
        }
      });
    }
    return covered.size === keys.size;
  }

  /**
   * Identifies a tile of the grid.
   * @param {{x: number, y: number}} cell - The tile.
   * @returns {number} A number that is different for every tile.
   */
  getCellKey({ x, y }) {
    return y * this.gridWidth + x;
  }

  /**
   * Places a door wherever a hallway route enters or leaves a room. With doors,
   * the rest of every room border counts as a wall. A border gets one door at
   * most, which keeps every route whole because both sides of a border can be
   * walked along its full length.
   * @param {Array<Array<{x: number, y: number}>>} routes - Path of each hallway
   *   before it was widened, from room to room.
   */
  createDoors(routes) {
    const doors = [];
    // Edges of every border that already has a door.
    const finishedEdges = new Set();
    const needsDoor = (from, to) =>
      this.roomIndexes[from.y][from.x] !== this.roomIndexes[to.y][to.x] &&
      !finishedEdges.has(this.getEdgeKey(from, to));
    const addDoor = (from, to) => {
      if (needsDoor(from, to)) {
        const border = this.getRoomBorder(from, to);
        border.edges.forEach((edge) => {
          finishedEdges.add(this.getEdgeKey(edge.from, edge.to));
        });
        doors.push(this.getDoor(border));
      }
    };

    routes.forEach((route) => {
      for (let i = 1; i < route.length; i += 1) {
        const from = route[i - 1];
        const to = route[i];
        // A diagonal step goes around one of its two corners, which are both
        // open. Take the one that needs fewer new doors. For a straight step
        // the corners are the two tiles of the step itself.
        const corners = [
          { x: to.x, y: from.y },
          { x: from.x, y: to.y },
        ];
        const [first, second] = corners.map(
          (corner) => needsDoor(from, corner) + needsDoor(corner, to),
        );
        const corner = second < first ? corners[1] : corners[0];
        addDoor(from, corner);
        addDoor(corner, to);
      }
    });

    this.doors = doors;
  }

  /**
   * Identifies the edge between two tiles that are next to each other.
   * @param {{x: number, y: number}} a - A tile.
   * @param {{x: number, y: number}} b - The tile on the other side of the edge.
   * @returns {number} The same key for both orders of the tiles.
   */
  getEdgeKey(a, b) {
    const x = Math.max(a.x, b.x);
    const y = Math.max(a.y, b.y);
    return (y * this.gridWidth + x) * 2 + (a.x === b.x ? 0 : 1);
  }

  /**
   * Finds the straight border between a room and what lies next to it.
   * @param {{x: number, y: number}} from - Open tile on one side of the border.
   * @param {{x: number, y: number}} to - Open tile on the other side.
   * @returns {{edges: Array<{from: {x: number, y: number}, to: {x: number, y: number}}>, index: number}}
   *   Every edge of the border in order, and the index of the given edge.
   */
  getRoomBorder(from, to) {
    const isHorizontal = from.x === to.x;
    const move = (tile, offset) =>
      isHorizontal
        ? { x: tile.x + offset, y: tile.y }
        : { x: tile.x, y: tile.y + offset };
    const isSameArea = (tile, other) =>
      this.grid[tile.y][tile.x] === this.grid[other.y][other.x] &&
      this.roomIndexes[tile.y][tile.x] === this.roomIndexes[other.y][other.x];
    const getEdge = (offset) => ({
      from: move(from, offset),
      to: move(to, offset),
    });
    const isOnBorder = (edge) =>
      isSameArea(edge.from, from) && isSameArea(edge.to, to);

    // The outermost tiles of the grid are walls, so both loops stop inside it.
    const edges = [getEdge(0)];
    for (let i = 1; isOnBorder(getEdge(i)); i += 1) {
      edges.push(getEdge(i));
    }
    let index = 0;
    for (let i = -1; isOnBorder(getEdge(i)); i -= 1) {
      edges.unshift(getEdge(i));
      index += 1;
    }
    return { edges, index };
  }

  /**
   * Creates the door for a border. It is two tiles wide like the hallways, or
   * one when the border is only one tile long.
   * @param {{edges: Array<{from: {x: number, y: number}, to: {x: number, y: number}}>, index: number}} border
   *   Border from getRoomBorder(), with the index of the edge to place the door at.
   * @returns {{room: number, otherRoom: number, inside: Array<{x: number, y: number}>, outside: Array<{x: number, y: number}>}}
   *   The rooms on both sides and their tiles at the door.
   */
  getDoor({ edges, index }) {
    // A hallway covers its route and the next tile, so the door does as well.
    const start = Math.max(0, Math.min(index, edges.length - 2));
    const doorEdges = edges.slice(start, start + 2);
    const { from, to } = doorEdges[0];
    const fromRoom = this.roomIndexes[from.y][from.x];
    const toRoom = this.roomIndexes[to.y][to.x];
    const fromTiles = doorEdges.map((edge) => edge.from);
    const toTiles = doorEdges.map((edge) => edge.to);
    const opensIntoTo =
      fromRoom === NO_ROOM || (toRoom !== NO_ROOM && toRoom < fromRoom);

    return opensIntoTo
      ? {
          room: toRoom,
          otherRoom: fromRoom,
          inside: toTiles,
          outside: fromTiles,
        }
      : {
          room: fromRoom,
          otherRoom: toRoom,
          inside: fromTiles,
          outside: toTiles,
        };
  }

  /**
   * Turns hallway tiles that no door leads to into walls. They are left where a
   * hallway was widened along the outside of a room it runs through.
   */
  closeUnusedHallways() {
    const used = new Set();
    const stack = this.doors
      .filter((door) => door.otherRoom === NO_ROOM)
      .map((door) => door.outside[0]);

    while (stack.length > 0) {
      const cell = stack.pop();
      const key = this.getCellKey(cell);
      if (this.grid[cell.y][cell.x] === TILE.HALLWAY && !used.has(key)) {
        used.add(key);
        stack.push(...getNeighbors(cell));
      }
    }

    const nextGrid = cloneGrid(this.grid);
    for (let y = 0; y < this.gridLength; y += 1) {
      for (let x = 0; x < this.gridWidth; x += 1) {
        if (
          nextGrid[y][x] === TILE.HALLWAY &&
          !used.has(this.getCellKey({ x, y }))
        ) {
          nextGrid[y][x] = TILE.WALL;
        }
      }
    }
    this.grid = nextGrid;
    this.trimPaths();
  }

  /**
   * Removes tiles from this.paths that have become walls.
   */
  trimPaths() {
    this.paths = this.paths.map((path) =>
      path.filter((cell) => this.grid[cell.y][cell.x] !== TILE.WALL),
    );
  }

  /**
   * Opens every spot where two room or hallway tiles touch only at a corner, so
   * no diagonal step can squeeze between two walls. Edits the grid in place.
   * @param {number[][]} grid - Grid to edit.
   */
  openCornerGaps(grid) {
    const isOpen = (tile) => tile === TILE.ROOM || tile === TILE.HALLWAY;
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
            grid[y][closedTopX] = TILE.HALLWAY;
            grid[y + 1][closedBottomX] = TILE.HALLWAY;
            changed = true;
          }
        }
      }
    }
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
      this.roomIndexes = this.getRoomIndexes();
      this.roomCenters = [];
      this.connectedRooms = [];
      this.paths = [];
      this.doors = [];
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
    this.rooms.forEach((room) => {
      if (room.length > 0) {
        const cell = room[0];
        if (connectedCells[cell.y * width + cell.x] === 1) {
          validRooms.push(room);
        }
      }
    });

    this.rooms = validRooms;
    this.roomIndexes = this.getRoomIndexes();
    this.roomCenters = this.getRoomCenters();
    this.connectedRooms = this.getConnectedRoomIndexes();
    this.paths = [];
    this.doors = [];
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
    const { minX, maxX, minY, maxY } = this.getRoomBounds(room);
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
   * @returns {Array<{x: number, y: number}>} Coordinates, always inside the room.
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
        if (distance < closestDistance) {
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
   * Finds the outermost columns and rows of a room.
   * @param {Array<{x: number, y: number}>} room - The room cell list.
   * @returns {{minX: number, maxX: number, minY: number, maxY: number}} The outline.
   */
  getRoomBounds(room) {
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

    return { minX, maxX, minY, maxY };
  }

  /**
   * Calculates the middle of a room's outline, which can lie in its cutout.
   * @param {Array<{x: number, y: number}>} room - The room cell list.
   * @returns {{x: number, y: number}} The integer center coordinate.
   */
  getRoomCenter(room) {
    const { minX, maxX, minY, maxY } = this.getRoomBounds(room);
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
  dungeon.createRooms();
  dungeon.fillRooms();
  dungeon.createHallways();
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
 * @param {{doors?: boolean, interiors?: boolean}} [options] - Optional features, all off by default.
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
 * @param {{doors?: boolean, interiors?: boolean}} [options] - Optional features, all off by default.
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
