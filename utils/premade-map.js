import { TILE, getGap, getRoomGrid } from "./tiles.js";
import openCornerGaps from "./corner-gaps.js";
import planMap from "./map-plan.js";
import pick from "./pick.js";
import getPremadeRooms from "./premade-rooms.js";
import { isPair, isSideRoom, rateRoom } from "./room-chooser.js";
import RouteFinder from "./route-finder.js";

// Sizes of the pre-made rooms without their outer walls. The sides are Fibonacci
// numbers, and the largest room is a golden rectangle. For every 10,000 tiles there are
// up to mainRooms rooms of a size that hallways lead to. When not all of them fit,
// smaller rooms take their place. Up to sideRooms rooms are attached to another room or
// to the side of a hallway.
const PREMADE_ROOM_SIZES = [
  { short: 13, long: 21, mainRooms: 1, sideRooms: 0 },
  { short: 13, long: 13, mainRooms: 3, sideRooms: 0 },
  { short: 8, long: 21, mainRooms: 2, sideRooms: 0 },
  { short: 5, long: 21, mainRooms: 2, sideRooms: 0 },
  { short: 8, long: 13, mainRooms: 5, sideRooms: 3 },
  { short: 5, long: 13, mainRooms: 3, sideRooms: 5 },
  { short: 8, long: 8, mainRooms: 5, sideRooms: 8 },
  { short: 5, long: 8, mainRooms: 3, sideRooms: 13 },
  { short: 5, long: 5, mainRooms: 1, sideRooms: 21 },
];

// Hallways along the main path are wider than others, where there is space.
const MAIN_HALLWAY_WIDTH = 3;
const HALLWAY_WIDTH = 2;

// Tiles between a floor and something else that leave space for a hallway: one for
// the outer wall, two for the hallway and one for the wall on its other side.
const HALLWAY_SPACING = 4;
// Tiles between the floors of two main rooms, so a wide hallway fits in between.
const MAIN_ROOM_SPACING = 5;

// Cost of a hallway for each block along its route.
const ROUTE_COST = { HALLWAY: 1, CAVE: 3, ROCK: 5 };

// How much more than the direct way a route can cost: while a better one can still be
// found, and before the hallway joins others instead.
const SHORT_DETOUR = 55;
const LONG_DETOUR = 144;

// Doors of two rooms that are closer than this would look like an airlock.
const MIN_DOOR_DISTANCE = 10;

// Values for the tiles of rooms, which no hallway can use.
const RESERVED = { FLOOR: 1, OUTER_WALL: 2 };

// Tiles for the symbols in the drawings.
const SYMBOL_TILES = {
  "#": TILE.WALL,
  ".": TILE.ROOM,
  "+": TILE.DOOR,
  o: TILE.COLUMN,
};

// Side rooms can be dug into the rock at the edge of the cave: the highest share of
// their floor that is rock.
const MAX_ROCK_SHARE = 0.38;

// An entrance for several hallways is as bad as one that is this much further away.
const SHARED_ENTRANCE_TILES = 8;

// Rooms with the same drawing have at least this many tiles between them. Only a main
// room can be closer, when there is no other drawing for it.
const MIN_COPY_DISTANCE = 34;

// How many of the most suitable drawings are tried in every direction for a place.
const MAX_DRAWINGS = 8;

/**
 * Counts the tiles between two floors in the direction where they are further
 * apart.
 * @param {{x: number, y: number, width: number, length: number}} a - A floor.
 * @param {{x: number, y: number, width: number, length: number}} b - Another floor.
 * @returns {number} The number of tiles. Negative when the floors overlap.
 */
const getSpacing = (a, b) =>
  Math.max(
    a.x - b.x - b.width,
    b.x - a.x - a.width,
    a.y - b.y - b.length,
    b.y - a.y - a.length,
  );

/**
 * Tells how far to go in one direction to get from a tile to a floor.
 * @param {number} from - Coordinate of the tile.
 * @param {number} start - First coordinate of the floor.
 * @param {number} size - Size of the floor.
 * @returns {number} Tiles to go, negative for the other direction.
 */
const getWay = (from, start, size) =>
  Math.max(0, start - from) + Math.min(0, start + size - 1 - from);

/**
 * Fills a cave with pre-made rooms that lead from a first room to a final one.
 *
 * Main rooms get a place first. Then a plan tells how they are joined, and each one
 * gets a drawing that suits its place in the plan. Side rooms are attached to them,
 * hallways follow the plan, and more side rooms are attached to the hallways.
 */
class PremadeMap {
  /**
   * @param {number[][]} cave - Grid of walkable and wall tiles.
   * @param {number} minRoomWidth - The minimum width of a room.
   * @param {number} minRoomLength - The minimum length of a room.
   * @param {string | null} theme - The theme of all rooms, or null to mix the themes.
   * @param {function(): number} random - Returns a number from 0 to 1, without 1.
   */
  constructor(cave, minRoomWidth, minRoomLength, theme, random) {
    this.cave = cave;
    this.minRoomWidth = minRoomWidth;
    this.minRoomLength = minRoomLength;
    this.theme = theme;
    this.random = random;
    this.length = cave.length;
    this.width = cave[0]?.length ?? 0;

    this.grid = cave.map((row) => row.slice());
    // One of RESERVED for every tile of a room, or 0.
    this.reserved = new Uint8Array(this.width * this.length);
    // The hallways of the plan.
    this.hallways = [];
    // Index in this.hallways plus 1 for every tile of these hallways, or 0.
    this.hallwayAt = new Int32Array(this.width * this.length);
    // Tiles of every hallway and of the entrance of every side room.
    this.paths = [];
    this.finder = new RouteFinder(this.width, this.length);
    this.rooms = [];
    // The rooms on the map by their name.
    this.copies = new Map();
    this.sideRoomsLeft = new Map(
      PREMADE_ROOM_SIZES.map((size) => [size, this.getLimit(size.sideRooms)]),
    );
    // The rooms of every size that can be side rooms.
    this.sideDrawings = new Map(
      PREMADE_ROOM_SIZES.map((size) => [size, this.getSideDrawings(size)]),
    );
  }

  /**
   * Creates all rooms and hallways.
   * @returns {boolean} False when no pre-made room fits into the cave.
   */
  create() {
    const floors = this.placeMainFloors();
    if (floors.length === 0) {
      return false;
    }
    this.plan = planMap(
      floors,
      { width: this.width, length: this.length },
      this.theme,
      (theme, kind, { width, length }) =>
        getPremadeRooms(width, length, theme).some((room) => room.kind === kind),
      this.random,
    );
    this.plan.order.forEach((index) => {
      this.rooms[index] = this.createMainRoom(index, floors);
      this.drawRoom(this.rooms[index]);
    });
    this.addSideRoomsToRooms();
    this.carveHallways();
    openCornerGaps(this.grid, (x, y) => this.reserved[this.getIndex(x, y)] > 0);
    this.addSideRoomsToHallways();
    this.createDoors();
    return true;
  }

  /**
   * Numbers the tiles of the grid row by row.
   * @param {number} x - The x coordinate.
   * @param {number} y - The y coordinate.
   * @returns {number} A number that is different for every tile.
   */
  getIndex(x, y) {
    return y * this.width + x;
  }

  /**
   * Scales a number of rooms to the size of the map.
   * @param {number} count - Number of rooms for every 10,000 tiles.
   * @returns {number} Number of rooms for the map.
   */
  getLimit(count) {
    return Math.ceil((count * this.width * this.length) / 10000);
  }

  /**
   * Chooses random places for the main rooms in the open cave, from the largest size
   * to the smallest.
   * @returns {Array<{x: number, y: number, width: number, length: number}>} Floors.
   */
  placeMainFloors() {
    const floors = [];
    // Tiles that are in a room or too close to one for another floor.
    const taken = new Uint8Array(this.width * this.length);
    const isFree = ({ x, y, width, length }) =>
      getRoomGrid(x, y, width, length).every(
        (cell) => taken[this.getIndex(cell.x, cell.y)] === 0,
      );
    const take = ({ x, y, width, length }) => {
      const right = Math.min(this.width, x + width + MAIN_ROOM_SPACING);
      const bottom = Math.min(this.length, y + length + MAIN_ROOM_SPACING);
      const left = Math.max(0, x - MAIN_ROOM_SPACING);
      for (let row = Math.max(0, y - MAIN_ROOM_SPACING); row < bottom; row += 1) {
        taken.fill(1, this.getIndex(left, row), this.getIndex(right - 1, row) + 1);
      }
    };

    // Smaller rooms take the place of larger ones that do not fit.
    let roomsLeft = 0;
    PREMADE_ROOM_SIZES.forEach((size) => {
      const spots = this.getFloorSizes(size).flatMap((floor) =>
        this.getOpenSpots(floor),
      );
      roomsLeft += this.getLimit(size.mainRooms);
      while (roomsLeft > 0 && spots.length > 0) {
        const index = Math.floor(this.random() * spots.length);
        const spot = spots[index];
        spots[index] = spots[spots.length - 1];
        spots.pop();
        if (isFree(spot)) {
          floors.push(spot);
          take(spot);
          roomsLeft -= 1;
        }
      }
    });
    return floors;
  }

  /**
   * Lists the floors that a room of one size can have: upright and on its side.
   * @param {{short: number, long: number}} size - One of PREMADE_ROOM_SIZES.
   * @returns {Array<{width: number, length: number}>} The floors that are not smaller
   *   than the minimum room size and that have a drawing.
   */
  getFloorSizes({ short, long }) {
    const sizes = [{ width: short, length: long }];
    if (short !== long) {
      sizes.push({ width: long, length: short });
    }
    return sizes.filter(
      ({ width, length }) =>
        width >= this.minRoomWidth &&
        length >= this.minRoomLength &&
        getPremadeRooms(width, length, this.theme).length > 0,
    );
  }

  /**
   * Finds every place in the open cave for a floor of one size.
   * @param {{width: number, length: number}} floor - A floor from getFloorSizes().
   * @returns {Array<{x: number, y: number, width: number, length: number}>} The
   *   places.
   */
  getOpenSpots({ width, length }) {
    const spots = [];
    // A hallway has to fit past the room, or it could cut the map in two.
    const hasWayAround = (start, size, gridSize) =>
      start >= HALLWAY_SPACING || start + size <= gridSize - HALLWAY_SPACING;
    // openRows[x]: open tiles from the current row down in that column.
    const openRows = new Int32Array(this.width);

    for (let y = this.length - 1; y >= 0; y -= 1) {
      let openColumns = 0;
      for (let right = 0; right < this.width; right += 1) {
        const isOpen = this.cave[y][right] !== TILE.WALL;
        openRows[right] = isOpen ? openRows[right] + 1 : 0;
        openColumns = openRows[right] >= length ? openColumns + 1 : 0;
        const x = right - width + 1;
        if (
          openColumns >= width &&
          hasWayAround(x, width, this.width) &&
          hasWayAround(y, length, this.length)
        ) {
          spots.push({ x, y, width, length });
        }
      }
    }
    return spots;
  }

  /**
   * Chooses the drawing for a main room, and the direction where its entrances are
   * closest to the rooms it is joined with.
   * @param {number} index - Index of the room.
   * @param {Array<Object>} floors - Floors of all main rooms.
   * @returns {Object} The room, see createRoom().
   */
  createMainRoom(index, floors) {
    const { mainPath, joined, areas, themes } = this.plan;
    const floor = floors[index];
    const step = mainPath.indexOf(index);
    let role = step === -1 ? null : "way";
    if (step === mainPath.length - 1) {
      role = "final";
    } else if (step === 0) {
      role = "gate";
    }
    const place = {
      theme: themes[index],
      role,
      wayCount: joined[index].length,
      neighbors: joined[index].flatMap((other) => this.rooms[other] ?? []),
      areaRooms: this.rooms.filter((room) => room?.area === areas[index]),
    };
    // The entrances where the hallways should end, or the floors of rooms that have
    // no drawing yet.
    const targets = joined[index].map((other) => {
      const entrance = this.rooms[other]?.ways.get(index);
      return entrance === undefined
        ? floors[other]
        : { ...entrance.landing[entrance.landing.length - 1], width: 1, length: 1 };
    });
    const options = this.rateDrawings(floor, place).flatMap(({ drawing, points }) =>
      drawing.layouts.map((layout) => {
        const entrances = this.placeEntrances(layout, floor);
        const { tiles, matches } = this.matchEntrances(entrances, targets, floor);
        const total = points - tiles + this.random();
        return { drawing, layout, entrances, matches, points: total };
      }),
    );
    const { drawing, layout, entrances, matches } = options.reduce((a, b) =>
      b.points > a.points ? b : a,
    );
    const room = this.createRoom(drawing, layout, entrances, floor, areas[index]);
    joined[index].forEach((other, i) => {
      matches[i].isPlanned = true;
      room.ways.set(other, matches[i]);
    });
    return room;
  }

  /**
   * Finds the pre-made rooms that suit a place best.
   * @param {{x: number, y: number, width: number, length: number}} floor - The floor.
   * @param {Object} place - The place, see rateRoom().
   * @returns {Array<{drawing: Object, points: number}>} A few rooms from
   *   getPremadeRooms() with their points, best first.
   */
  rateDrawings(floor, place) {
    return getPremadeRooms(floor.width, floor.length, this.theme)
      .map((drawing) => ({
        drawing,
        points: rateRoom(
          drawing,
          place,
          this.getUseCount(drawing),
          this.random,
          this.isNearCopy(drawing, floor),
        ),
      }))
      .sort((a, b) => b.points - a.points)
      .slice(0, MAX_DRAWINGS);
  }

  /**
   * Tells how often a pre-made room is on the map.
   * @param {{name: string}} drawing - A room from getPremadeRooms().
   * @returns {number} The number of times.
   */
  getUseCount({ name }) {
    return this.copies.get(name)?.length ?? 0;
  }

  /**
   * Tells if a pre-made room is already on the map close to a floor.
   * @param {{name: string}} drawing - A room from getPremadeRooms().
   * @param {{x: number, y: number, width: number, length: number}} floor - The floor.
   * @returns {boolean} True if it is.
   */
  isNearCopy({ name }, floor) {
    const copies = this.copies.get(name) ?? [];
    return copies.some((copy) => getGap(copy.floor, floor) < MIN_COPY_DISTANCE);
  }

  /**
   * Creates a room that is on the map, and remembers it as a copy of its drawing.
   * @param {{name: string, kind: string | null, theme: string}} drawing - A room from
   *   getPremadeRooms().
   * @param {{rows: string[]}} layout - One of its layouts.
   * @param {Array<Object>} entrances - Entrances from placeEntrances().
   * @param {{x: number, y: number, width: number, length: number}} floor - Its floor.
   * @param {number} area - Index of its area.
   * @returns {Object} The room.
   */
  createRoom(drawing, { rows }, entrances, floor, area) {
    const { name, kind, theme } = drawing;
    const room = {
      name,
      kind,
      theme,
      area,
      floor,
      rows,
      entrances,
      doors: [],
      // The entrance for the hallway to each other room, by the index of the room.
      ways: new Map(),
    };
    this.copies.set(name, [...(this.copies.get(name) ?? []), room]);
    return room;
  }

  /**
   * Finds the entrances of a layout on the map.
   * @param {{entrances: Array<{cells: Array<{x: number, y: number}>, dx: number, dy: number, isDoor: boolean}>}} layout
   *   A layout from getPremadeRooms().
   * @param {{x: number, y: number}} floor - Place of the floor.
   * @returns {Array<{cells: Array<{x: number, y: number}>, dx: number, dy: number, landing: Array<{x: number, y: number}>, isDoor: boolean, isReachable: boolean, isPlanned: boolean, isUsed: boolean}>}
   *   Each entrance with the hallway tiles in front of it, which are its landing. It
   *   is reachable when the landing is not too close to the edge of the map, planned
   *   when a hallway should lead to it, and used when something leads to it.
   */
  placeEntrances({ entrances }, floor) {
    return entrances.map(({ cells, dx, dy, isDoor }) => {
      const placedCells = cells.map(({ x, y }) => ({
        x: floor.x - 1 + x,
        y: floor.y - 1 + y,
      }));
      const landing = [1, 2].flatMap((distance) =>
        placedCells.map(({ x, y }) => ({
          x: x + distance * dx,
          y: y + distance * dy,
        })),
      );
      return {
        cells: placedCells,
        dx,
        dy,
        landing,
        isDoor,
        isReachable: landing.every(({ x, y }) => this.isInside(x, y)),
        isPlanned: false,
        isUsed: false,
      };
    });
  }

  /**
   * Tells if a tile can be opened, which the border of the map cannot.
   * @param {number} x - The x coordinate.
   * @param {number} y - The y coordinate.
   * @returns {boolean} True if the tile is not on the border and not outside.
   */
  isInside(x, y) {
    return x > 0 && y > 0 && x < this.width - 1 && y < this.length - 1;
  }

  /**
   * Chooses the entrance for the way to each of the joined rooms.
   * @param {Array<Object>} entrances - Entrances from placeEntrances().
   * @param {Array<Object>} targets - Floors of the joined rooms.
   * @param {{width: number, length: number}} floor - Floor of the room.
   * @returns {{tiles: number, matches: Array<Object>}} About how many tiles the
   *   hallways cross, with extra ones for detours and shared entrances, and the
   *   entrances. Infinity when no entrance can be used.
   */
  matchEntrances(entrances, targets, { width, length }) {
    const reachable = entrances.filter(({ isReachable }) => isReachable);
    if (reachable.length === 0) {
      return { tiles: Infinity, matches: [] };
    }
    const getTiles = ({ landing, dx, dy }, target) => {
      const { x, y } = landing[landing.length - 1];
      const wayX = getWay(x, target.x, target.width);
      const wayY = getWay(y, target.y, target.length);
      // A hallway that starts in the wrong direction has to go around the room.
      const isBehind = wayX * dx + wayY * dy < 0;
      const detour = (dx === 0 ? width : length) + HALLWAY_SPACING;
      return Math.abs(wayX) + Math.abs(wayY) + (isBehind ? detour : 0);
    };
    let tiles = 0;
    const matches = [];
    targets.forEach((target) => {
      const unused = reachable.filter((entrance) => !matches.includes(entrance));
      // Several hallways share an entrance when there are not enough of them.
      const options = unused.length > 0 ? unused : reachable;
      const ways = options.map((entrance) => getTiles(entrance, target));
      const shortest = Math.min(...ways);
      tiles += shortest + (unused.length > 0 ? 0 : SHARED_ENTRANCE_TILES);
      matches.push(options[ways.indexOf(shortest)]);
    });
    return { tiles, matches };
  }

  /**
   * Draws a room into the grid. Its entrances stay closed until something leads to
   * them.
   * @param {{floor: {x: number, y: number}, rows: string[]}} room - The room.
   */
  drawRoom({ floor, rows }) {
    rows.forEach((row, offsetY) => {
      Array.from(row).forEach((symbol, offsetX) => {
        const x = floor.x - 1 + offsetX;
        const y = floor.y - 1 + offsetY;
        const isOuterWall =
          offsetY === 0 ||
          offsetX === 0 ||
          offsetY === rows.length - 1 ||
          offsetX === row.length - 1;
        this.grid[y][x] = isOuterWall ? TILE.WALL : SYMBOL_TILES[symbol];
        this.reserved[this.getIndex(x, y)] = isOuterWall
          ? RESERVED.OUTER_WALL
          : RESERVED.FLOOR;
      });
    });
  }

  /**
   * Attaches side rooms to the entrances that no hallway needs. The two rooms share
   * a wall with a doorway in it, and they belong together, such as a guard post and
   * a prison.
   */
  addSideRoomsToRooms() {
    const queue = this.plan.order.map((index) => this.rooms[index]);
    // The list grows while it is read, because a side room can have one as well.
    for (let i = 0; i < queue.length; i += 1) {
      const room = queue[i];
      this.getFreeEntrances(room)
        .filter(({ isPlanned }) => !isPlanned)
        .forEach((entrance) => {
          const isAttached = this.addSideRoom(
            [room],
            ({ kind }) => isPair(kind, room.kind),
            (other, size) => this.getFloorsAtEntrance(entrance, other, size, room),
            entrance,
          );
          if (isAttached) {
            queue.push(this.rooms[this.rooms.length - 1]);
          }
        });
    }
  }

  /**
   * Finds the places where a side room shares a wall and a doorway with a room. There
   * is always space for a hallway around the two rooms.
   * @param {Object} entrance - Entrance of the room.
   * @param {Object} other - Entrance of the side room, from its layout.
   * @param {{width: number, length: number}} size - Size of the side room.
   * @param {Object} room - The room.
   * @returns {Array<Object>} Floors for the side room.
   */
  getFloorsAtEntrance(entrance, other, size, room) {
    if (other.dx !== -entrance.dx || other.dy !== -entrance.dy) {
      return [];
    }
    // The smaller entrance has to lie within the larger one.
    const extra = entrance.cells.length - other.cells.length;
    const isRoomAway = (floor) =>
      this.rooms.every((next) => {
        const spacing = getSpacing(floor, next.floor);
        return next === room ? spacing > 0 : spacing >= HALLWAY_SPACING;
      });
    const isClear = ({ x, y, width, length }) =>
      room.entrances.every(
        ({ isPlanned, landing }) =>
          !isPlanned ||
          landing.every(
            (cell) =>
              cell.x < x - 1 ||
              cell.y < y - 1 ||
              cell.x > x + width ||
              cell.y > y + length,
          ),
      );
    return Array.from({ length: Math.abs(extra) + 1 }, (_, offset) => {
      const cell = entrance.cells[extra > 0 ? offset : 0];
      const otherCell = other.cells[extra > 0 ? 0 : offset];
      return {
        x: cell.x - otherCell.x + 1,
        y: cell.y - otherCell.y + 1,
        ...size,
      };
    }).filter(
      (floor) =>
        floor.x >= HALLWAY_SPACING &&
        floor.y >= HALLWAY_SPACING &&
        floor.x + floor.width <= this.width - HALLWAY_SPACING &&
        floor.y + floor.length <= this.length - HALLWAY_SPACING &&
        this.isFreeFloor(floor) &&
        isRoomAway(floor) &&
        isClear(floor),
    );
  }

  /**
   * Tells if a side room can have a floor. Most of the floor has to lie in the open
   * cave, and neither the floor nor its outer wall can be in the way of something
   * else. Two rooms can share an outer wall.
   * @param {{x: number, y: number, width: number, length: number}} floor - A floor.
   * @returns {boolean} True if it can.
   */
  isFreeFloor({ x, y, width, length }) {
    if (
      x < 1 ||
      y < 1 ||
      x + width > this.width - 1 ||
      y + length > this.length - 1
    ) {
      return false;
    }
    let rock = 0;
    for (let row = y - 1; row <= y + length; row += 1) {
      for (let column = x - 1; column <= x + width; column += 1) {
        const isOuterWall =
          row < y || column < x || row === y + length || column === x + width;
        const reserved = this.reserved[this.getIndex(column, row)];
        if (
          this.grid[row][column] === TILE.HALLWAY ||
          reserved === RESERVED.FLOOR ||
          (reserved === RESERVED.OUTER_WALL && !isOuterWall)
        ) {
          return false;
        }
        if (!isOuterWall && this.cave[row][column] === TILE.WALL) {
          rock += 1;
        }
      }
    }
    return rock <= MAX_ROCK_SHARE * width * length;
  }

  /**
   * Attaches the side room that suits a place best, if one fits.
   * @param {Array<Object>} neighbors - The rooms next to it. The first one tells its
   *   area.
   * @param {function(Object): boolean} isSuitable - Tells if a room from
   *   getPremadeRooms() can be used.
   * @param {function(Object, Object): Array<Object>} getFloors - Lists the floors
   *   where an entrance of a layout leads to the right place.
   * @param {Object} [sharedEntrance] - Entrance of the first room that becomes the
   *   doorway. Without one, the side room is at a hallway.
   * @returns {boolean} True if a side room was added.
   */
  addSideRoom(neighbors, isSuitable, getFloors, sharedEntrance = null) {
    const { theme, area } = neighbors[0];
    const place = {
      theme,
      role: null,
      wayCount: 1,
      neighbors,
      areaRooms: this.rooms.filter((room) => room.area === area),
    };
    const options = PREMADE_ROOM_SIZES.filter(
      (size) => this.sideRoomsLeft.get(size) > 0,
    ).flatMap((size) =>
      this.getLeastUsed(this.sideDrawings.get(size))
        .filter((drawing) => drawing.theme === theme && isSuitable(drawing))
        .map((drawing) => ({
          size,
          drawing,
          // Large rooms come first, because small ones fit in more places.
          points:
            rateRoom(drawing, place, this.getUseCount(drawing), this.random) +
            size.short,
        })),
    );
    options.sort((a, b) => b.points - a.points);

    // Many drawings have an entrance in the same place, so each result is kept.
    const knownFloors = new Map();
    const findFloors = (entrance, { width, length }) => {
      const [{ x, y }] = entrance.cells;
      const key = `${width},${length},${x},${y},${entrance.cells.length}`;
      if (!knownFloors.has(key)) {
        knownFloors.set(key, getFloors(entrance, { width, length }));
      }
      return knownFloors.get(key);
    };
    return options.some(({ size, drawing }) => {
      const places = drawing.layouts.flatMap((layout) =>
        layout.entrances.flatMap((entrance, index) =>
          findFloors(entrance, layout.size)
            .filter((floor) => !this.isNearCopy(drawing, floor))
            .map((floor) => ({ layout, index, floor })),
        ),
      );
      if (places.length === 0) {
        return false;
      }
      const { layout, index, floor } = pick(places, this.random);
      const entrances = this.placeEntrances(layout, floor);
      const entrance = entrances[index];
      this.rooms.push(this.createRoom(drawing, layout, entrances, floor, area));
      this.drawRoom(this.rooms[this.rooms.length - 1]);
      this.sideRoomsLeft.set(size, this.sideRoomsLeft.get(size) - 1);
      this.openSideRoom(entrance, sharedEntrance);
      return true;
    });
  }

  /**
   * Lists the rooms of a size that can be side rooms.
   * @param {{short: number, long: number}} size - One of PREMADE_ROOM_SIZES.
   * @returns {Array<Object>} Rooms like the ones from getPremadeRooms(), with the
   *   layouts for a floor that is upright or on its side.
   */
  getSideDrawings(size) {
    const drawings = new Map();
    this.getFloorSizes(size)
      .flatMap(({ width, length }) => getPremadeRooms(width, length, this.theme))
      .filter(isSideRoom)
      .forEach((drawing) => {
        const layouts = drawings.get(drawing.name)?.layouts ?? [];
        drawings.set(drawing.name, {
          ...drawing,
          layouts: [...layouts, ...drawing.layouts],
        });
      });
    return [...drawings.values()];
  }

  /**
   * Finds the rooms that are on the map the least.
   * @param {Array<Object>} drawings - Rooms from getSideDrawings().
   * @returns {Array<Object>} Some of these rooms.
   */
  getLeastUsed(drawings) {
    const uses = drawings.map((drawing) => this.getUseCount(drawing));
    const leastUses = Math.min(...uses);
    return drawings.filter((_, index) => uses[index] === leastUses);
  }

  /**
   * Opens the entrance of the side room that was added last.
   * @param {Object} entrance - Its entrance.
   * @param {Object | null} sharedEntrance - The entrance of the room next to it, or
   *   null when the side room is at a hallway.
   */
  openSideRoom(entrance, sharedEntrance) {
    entrance.isUsed = true;
    if (sharedEntrance !== null) {
      sharedEntrance.isUsed = true;
      // The doorway is where the two entrances overlap, and there is only one door.
      entrance.isShared = true;
      entrance.isDoor = entrance.isDoor || sharedEntrance.isDoor;
      sharedEntrance.isDoor = false;
      entrance.cells = entrance.cells.filter(({ x, y }) =>
        sharedEntrance.cells.some((cell) => cell.x === x && cell.y === y),
      );
    }
    entrance.cells.forEach(({ x, y }) => {
      this.grid[y][x] = TILE.HALLWAY;
    });
    this.paths.push(
      sharedEntrance === null
        ? [...entrance.cells, ...entrance.landing]
        : entrance.cells,
    );
  }

  /**
   * Carves the hallways of the plan. A hallway along the main path keeps away from
   * other hallways, so it leads from room to room. It only joins them when a room has
   * no free entrance or when there is no other short route.
   */
  carveHallways() {
    const { mainPath, order, parents, loops, progress } = this.plan;
    const final = mainPath[mainPath.length - 1];
    const isAtRoom = (hallway, room) => hallway.rooms.includes(room);
    // Carves the first hallway of a list that has a route.
    const addFirst = (from, to, choices) =>
      choices.some((options) => this.addHallway(from, to, options));
    const joinOthers = { maxDetour: Infinity, canTouch: () => true };

    mainPath.slice(1).forEach((to, step) => {
      const from = mainPath[step];
      const hasFreeEntrance = this.getFreeEntrances(this.rooms[from]).length > 0;
      const canStartAt = (hallway) => !hasFreeEntrance && isAtRoom(hallway, from);
      const planned = { canStartAt, isPlanned: true, maxDetour: SHORT_DETOUR };
      addFirst(from, to, [
        { ...planned, size: MAIN_HALLWAY_WIDTH },
        planned,
        { canStartAt, size: MAIN_HALLWAY_WIDTH },
        { canStartAt },
        { canStartAt, ...joinOthers },
      ]);
    });
    order.slice(mainPath.length).forEach((to) => {
      const from = parents[to];
      const canStartAt = (hallway) => isAtRoom(hallway, from);
      const isBeforeFinal = (hallway) =>
        canStartAt(hallway) && !isAtRoom(hallway, final);
      addFirst(from, to, [
        // The way to the final room should not lead to other rooms as well.
        { canStartAt: isBeforeFinal },
        { canStartAt },
        { canStartAt, ...joinOthers },
      ]);
    });
    loops.forEach(({ from, to }) => {
      // It can start at a hallway, but not at one that would skip more of the main path
      // than the two rooms do.
      const steps = [progress[from], progress[to]].sort((a, b) => a - b);
      const isBetween = (room) =>
        progress[room] >= steps[0] && progress[room] <= steps[1];
      const addLoop = (start, end) =>
        this.addHallway(start, end, {
          canStartAt: (hallway) =>
            isAtRoom(hallway, start) &&
            !isAtRoom(hallway, end) &&
            hallway.rooms.every(isBetween),
          maxDetour: SHORT_DETOUR,
        });
      if (!addLoop(from, to)) {
        addLoop(to, from);
      }
    });
  }

  /**
   * Lists the entrances of a room that a hallway or a side room can still use.
   * @param {Object} room - The room.
   * @returns {Array<Object>} Entrances from placeEntrances().
   */
  getFreeEntrances(room) {
    return room.entrances.filter(
      ({ isReachable, isUsed }) => isReachable && !isUsed,
    );
  }

  /**
   * Carves the cheapest hallway from one room to a free entrance of another one.
   * @param {number} from - Index of the room where it starts, at a free entrance or at
   *   a hallway.
   * @param {number} to - Index of the room where it ends.
   * @param {Object} options - The options.
   * @param {number} [options.size] - Width of the hallway.
   * @param {boolean} [options.isPlanned] - True to only use the two entrances that
   *   were chosen for this hallway.
   * @param {function(Object): boolean} options.canStartAt - Tells if it can start at a
   *   hallway.
   * @param {function(Object): boolean} [options.canTouch] - Tells if it can touch a
   *   hallway and share its tiles. By default these are the ones where it can start.
   * @param {number} [options.maxDetour] - How much more than the direct way it can cost.
   * @returns {boolean} False when there is no such route.
   */
  addHallway(
    from,
    to,
    {
      size = HALLWAY_WIDTH,
      isPlanned = false,
      canStartAt,
      canTouch = canStartAt,
      maxDetour = LONG_DETOUR,
    },
  ) {
    const getEnds = (room, other) =>
      new Map(
        this.getFreeEntrances(room)
          .filter((entrance) => !isPlanned || entrance === room.ways.get(other))
          .flatMap((entrance) =>
            this.getEndBlocks(entrance, size).map((block) => [block, entrance]),
          ),
      );
    const [first, last] = [this.rooms[from], this.rooms[to]];
    const starts = getEnds(first, to);
    const ends = getEnds(last, from);
    const usable = this.hallways.map(canTouch);
    const blocks = this.hallways
      .filter(canStartAt)
      .flatMap((hallway) => hallway.blocks);
    const route = this.finder.find(
      [...starts.keys(), ...blocks],
      (block) => ends.has(block),
      (block) => this.getBlockCost(block, size, usable),
      getGap(first.floor, last.floor) * ROUTE_COST.ROCK + maxDetour,
    );
    if (route === null) {
      return false;
    }

    const cells = new Map();
    const addCell = (cell) => cells.set(this.getIndex(cell.x, cell.y), cell);
    [starts.get(route[0]), ends.get(route[route.length - 1])].forEach((entrance) => {
      if (entrance !== undefined) {
        entrance.isUsed = true;
        [...entrance.cells, ...entrance.landing].forEach(addCell);
      }
    });
    // Other hallways can start at any block of the usual width.
    const steps = getRoomGrid(0, 0, size - 1, size - 1);
    const hallwayBlocks = new Set();
    route.forEach((block) => {
      const x = block % this.width;
      const y = (block - x) / this.width;
      getRoomGrid(x, y, size, size).forEach(addCell);
      steps.forEach((step) => {
        hallwayBlocks.add(this.getIndex(x + step.x, y + step.y));
      });
    });
    const tiles = [...cells.values()];
    this.hallways.push({ rooms: [to, from], cells: tiles, blocks: [...hallwayBlocks] });
    this.paths.push(tiles);
    cells.forEach(({ x, y }, index) => {
      this.grid[y][x] = TILE.HALLWAY;
      this.hallwayAt[index] = this.hallwayAt[index] || this.hallways.length;
    });
    return true;
  }

  /**
   * Lists the blocks where a route can start or end at an entrance. They lie right in
   * front of its middle.
   * @param {{landing: Array<{x: number, y: number}>, cells: Array<{x: number, y: number}>, dx: number, dy: number}} entrance
   *   The entrance.
   * @param {number} size - Width of the hallway.
   * @returns {number[]} The blocks, see RouteFinder.
   */
  getEndBlocks({ landing, cells, dx, dy }, size) {
    const left = Math.min(...landing.map(({ x }) => x));
    const top = Math.min(...landing.map(({ y }) => y));
    // The landing is two tiles deep. A wider block goes further away from the room.
    const x = dx < 0 ? left + 2 - size : left;
    const y = dy < 0 ? top + 2 - size : top;
    const middle = (cells.length - size) / 2;
    return [...new Set([Math.floor(middle), Math.ceil(middle)])]
      .map((offset) => ({
        x: x + (dx === 0 ? offset : 0),
        y: y + (dy === 0 ? offset : 0),
      }))
      .filter((block) => this.isInside(block.x, block.y))
      .map((block) => this.getIndex(block.x, block.y));
  }

  /**
   * Computes the cost for a route to use a block of tiles.
   * @param {number} block - The block, see RouteFinder.
   * @param {number} size - Width and length of the block.
   * @param {boolean[]} usable - Tells for each hallway if the route can touch it.
   * @returns {number} One of ROUTE_COST, or 0 when no hallway can go there.
   */
  getBlockCost(block, size, usable) {
    const x = block % this.width;
    const y = (block - x) / this.width;
    if (!this.isInside(x, y) || !this.isInside(x + size - 1, y + size - 1)) {
      return 0;
    }
    let cost = ROUTE_COST.HALLWAY;
    // The tiles around the block count as well, because they would touch it.
    for (let row = y - 1; row <= y + size; row += 1) {
      for (let column = x - 1; column <= x + size; column += 1) {
        const index = this.getIndex(column, row);
        const hallway = this.hallwayAt[index];
        if (hallway > 0 && !usable[hallway - 1]) {
          return 0;
        }
        if (row >= y && row < y + size && column >= x && column < x + size) {
          if (this.reserved[index] > 0) {
            return 0;
          }
          if (hallway === 0) {
            cost = Math.max(
              cost,
              this.grid[row][column] === TILE.WALL
                ? ROUTE_COST.ROCK
                : ROUTE_COST.CAVE,
            );
          }
        }
      }
    }
    return cost;
  }

  /**
   * Attaches side rooms to the sides of the hallways, one at a time for each hallway
   * until no more fit. They belong to the rooms at the ends of the hallway.
   */
  addSideRoomsToHallways() {
    let hallways = this.hallways;
    while (hallways.length > 0) {
      hallways = hallways.filter((hallway) =>
        this.addSideRoom(
          hallway.rooms.map((room) => this.rooms[room]),
          () => true,
          (entrance, size) => this.getFloorsAtHallway(hallway, entrance, size),
        ),
      );
    }
  }

  /**
   * Finds the places where an entrance of a side room opens to a hallway.
   * @param {{cells: Array<{x: number, y: number}>}} hallway - The hallway.
   * @param {Object} entrance - Entrance of the side room, from its layout.
   * @param {{width: number, length: number}} size - Size of the side room.
   * @returns {Array<Object>} Floors for the side room.
   */
  getFloorsAtHallway(hallway, { cells, dx, dy }, size) {
    const [first] = cells;
    const isHallway = (x, y) => this.grid[y]?.[x] === TILE.HALLWAY;
    const isOutsideRooms = (x, y) => this.reserved[this.getIndex(x, y)] === 0;
    return hallway.cells
      .map(({ x, y }) => ({
        x: x - dx - first.x + 1,
        y: y - dy - first.y + 1,
        ...size,
      }))
      .filter(
        (floor) =>
          cells.every((cell) => {
            const x = floor.x - 1 + cell.x;
            const y = floor.y - 1 + cell.y;
            return (
              isOutsideRooms(x, y) &&
              isHallway(x + dx, y + dy) &&
              isHallway(x + 2 * dx, y + 2 * dy)
            );
          }) && this.isFreeFloor(floor),
      );
  }

  /**
   * Adds the doors that rooms have at their entrances. A door to a hallway is left out
   * when a door of another room is close, because a short hallway with a door at both
   * ends looks like an airlock.
   */
  createDoors() {
    const used = this.rooms.flatMap((room) =>
      room.entrances
        .filter(({ isUsed }) => isUsed)
        .map((entrance) => ({ room, entrance })),
    );
    // Doors that are drawn right behind an entrance look like a part of it.
    const doors = used.flatMap(({ room, entrance: { cells, dx, dy } }) =>
      [1, 2].flatMap((distance) =>
        cells
          .map(({ x, y }) => ({ x: x - distance * dx, y: y - distance * dy, room }))
          .filter(({ x, y }) => this.grid[y][x] === TILE.DOOR),
      ),
    );
    const isFar = ({ room, entrance: { cells } }) =>
      cells.every(({ x, y }) =>
        doors.every(
          (door) =>
            door.room === room ||
            Math.abs(door.x - x) + Math.abs(door.y - y) >= MIN_DOOR_DISTANCE,
        ),
      );

    used.forEach((place) => {
      const { cells, isDoor, isShared } = place.entrance;
      if (!isDoor || (!isShared && !isFar(place))) {
        return;
      }
      place.room.doors.push(...cells);
      cells.forEach(({ x, y }) => {
        this.grid[y][x] = TILE.DOOR;
        // No hallway leads to a doorway between two rooms.
        if (!isShared) {
          doors.push({ x, y, room: place.room });
        }
      });
    });
  }

  /**
   * Lists the tiles of a room that you can walk on, with its doors.
   * @param {Object} room - The room.
   * @returns {Array<{x: number, y: number}>} The tiles.
   */
  getTiles({ floor, doors }) {
    return getRoomGrid(floor.x, floor.y, floor.width, floor.length)
      .filter(({ x, y }) => [TILE.ROOM, TILE.DOOR].includes(this.grid[y][x]))
      .concat(doors);
  }
}

/**
 * Fills a cave with pre-made rooms.
 * @param {number[][]} cave - Grid of walkable and wall tiles.
 * @param {number} minRoomWidth - The minimum width of a room.
 * @param {number} minRoomLength - The minimum length of a room.
 * @param {string | null} theme - The theme of all rooms, or null to mix the themes.
 * @param {function(): number} random - Returns a number from 0 to 1, without 1.
 * @returns {{grid: number[][], rooms: Array<Array<{x: number, y: number}>>, roomNames: string[], roomThemes: string[], paths: Array<Array<{x: number, y: number}>>, mainPath: number[]} | null}
 *   The parts of the finished dungeon, or null when no pre-made room fits.
 */
const createPremadeMap = (cave, minRoomWidth, minRoomLength, theme, random) => {
  const map = new PremadeMap(cave, minRoomWidth, minRoomLength, theme, random);
  if (!map.create()) {
    return null;
  }
  return {
    grid: map.grid,
    rooms: map.rooms.map((room) => map.getTiles(room)),
    roomNames: map.rooms.map(({ name }) => name),
    roomThemes: map.rooms.map(({ theme }) => theme),
    paths: map.paths,
    mainPath: map.plan.mainPath,
  };
};

export default createPremadeMap;
