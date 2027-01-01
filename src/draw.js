/** @import { Dungeon, Point, Tile } from "../index.js" */
/** @import { Drawing, Plan, PlannedHallway, PlannedRoom } from "./types.js" */
import { DEEP_TILES, getFurniture } from "./furniture.js";
import { expand, getDistance, getFront, getTiles, isWithin } from "./rectangles.js";
import { TILES } from "./tiles.js";

// Doors of two rooms at the same hallway look like an airlock when they are closer than
// this.
const MIN_DOOR_DISTANCE = 10;

// What the symbols without a column or furniture stand for. Many tiles share these lists, so
// every tile of the grid gets a copy.
/** @type {Record<string, Tile[]>} */
const SYMBOL_TILES = {
  "#": [TILES.WALL],
  "+": [TILES.DOOR],
  ".": [TILES.ROOM],
};

/** @type {WeakMap<Drawing, Tile[][][]>} */
const knownTiles = new WeakMap();

/**
 * Lists what is on every tile of a room's floor, from the bottom to the top.
 * @param {Drawing} drawing
 * @returns {Tile[][][]} Read as `tiles[y][x]`, counted from the first tile of the floor.
 */
const getDrawnTiles = (drawing) => {
  const known = knownTiles.get(drawing);
  if (known) {
    return known;
  }
  const { rows, width, height } = drawing;
  const furniture = getFurniture(drawing);
  const tiles = Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (__, x) => {
      const symbol = rows[y + 1][x + 1];
      if (symbol in SYMBOL_TILES) {
        return SYMBOL_TILES[symbol];
      }
      const place = { x, y, width: 1, height: 1 };
      const types = furniture.filter((piece) => isWithin(place, piece)).map(({ type }) => type);
      // Two rails share the tile where they meet.
      const things = [...new Set(types)];
      if (symbol === "o") {
        things.push(TILES.COLUMN);
      }
      // A pool or a pit takes the place of the floor, and of a dais around it.
      const ground = things.findIndex((type) => DEEP_TILES.includes(type));
      return ground === -1 ? [TILES.ROOM, ...things] : things.slice(ground);
    }),
  );
  knownTiles.set(drawing, tiles);
  return tiles;
};

/**
 * Finds the openings at the ends of a hallway, and chooses which of them have a door. It
 * is left out when another door is close by.
 * @param {PlannedHallway} hallway
 * @param {PlannedRoom[]} rooms
 * @returns {{room: number, cells: Point[], hasDoor: boolean}[]}
 */
const getOpenings = ({ parts, openings }, rooms) => {
  // Doors that are drawn right behind an entrance look like a part of it.
  const doors = openings.flatMap(({ room, dx, dy, ...entrance }) =>
    getTiles(getFront({ ...entrance, dx: -dx, dy: -dy }, 2))
      .filter(({ x, y }) => {
        const { drawing, floor } = rooms[room];
        return getDrawnTiles(drawing)[y - floor.y][x - floor.x].includes(TILES.DOOR);
      })
      .map((point) => ({ ...point, room })),
  );
  if (parts.length === 0) {
    // The entrances have the same middle, so the doorway is as wide as the narrower one.
    const [cells] = openings.map(getTiles).sort((a, b) => a.length - b.length);
    const hasDoor = doors.length === 0 && openings.some(({ isDoor }) => isDoor);
    return [{ room: openings[1].room, cells, hasDoor }];
  }
  return openings.map((entrance) => {
    const { room, isDoor } = entrance;
    const cells = getTiles(entrance);
    const hasDoor =
      isDoor &&
      doors.every(
        (door) =>
          door.room === room ||
          cells.every(
            ({ x, y }) => Math.abs(door.x - x) + Math.abs(door.y - y) >= MIN_DOOR_DISTANCE,
          ),
      );
    if (hasDoor) {
      doors.push(...cells.map((point) => ({ ...point, room })));
    }
    return { room, cells, hasDoor };
  });
};

/**
 * Finds the tile that is closest to the middle of a room.
 * @param {Point[]} tiles - Tiles of the room.
 * @param {Point} middle
 * @returns {Point}
 */
const getClosest = (tiles, middle) =>
  tiles.reduce((best, tile) =>
    getDistance(tile, middle) < getDistance(best, middle) ? tile : best,
  );

/**
 * Draws the first rooms of a plan and the hallways between them into a grid.
 * @param {Plan} plan
 * @param {number} [count] - Number of rooms.
 * @returns {Dungeon}
 */
const drawDungeon = (plan, count = plan.rooms.length) => {
  // The grid always has the size of the finished map, with a wall around it.
  const { width, height, ...corner } = expand(plan.bounds, 1);
  const toGrid = (/** @type {Point} */ { x, y }) => ({ x: x - corner.x, y: y - corner.y });
  /** @type {Tile[][][]} */
  const grid = Array.from({ length: height }, () => Array(width).fill(undefined));
  /** @type {number[][]} */
  const roomIndexes = Array.from({ length: height }, () => Array(width).fill(-1));

  const rooms = plan.rooms.slice(0, count).map((room) => {
    const { drawing, floor } = room;
    const { name, theme, kind } = drawing;
    const { x, y } = toGrid(floor);
    const drawn = getDrawnTiles(drawing);
    const tiles = getTiles({ ...floor, x, y }).filter((tile) => {
      const things = drawn[tile.y - y][tile.x - x];
      grid[tile.y][tile.x] = [...things];
      return !things.includes(TILES.WALL);
    });
    const furniture = getFurniture(drawing).map((piece) => ({
      ...piece,
      x: x + piece.x,
      y: y + piece.y,
    }));
    const isFree = (/** @type {Point} */ tile) => {
      const things = grid[tile.y][tile.x];
      return (
        things.includes(TILES.ROOM) &&
        !things.includes(TILES.COLUMN) &&
        !furniture.some(
          (piece) => !piece.isFlat && isWithin({ ...tile, width: 1, height: 1 }, piece),
        )
      );
    };
    const center = getClosest(tiles.filter(isFree), {
      x: x + (floor.width - 1) / 2,
      y: y + (floor.height - 1) / 2,
    });
    return { name, theme, kind, ...floor, x, y, center: { ...center }, tiles, furniture };
  });

  const hallways = plan.hallways
    // The first two openings are the ones that it was made for.
    .filter(({ openings }) => openings[1].room < count)
    .map((hallway) => {
      const tiles = hallway.parts
        .flatMap(getTiles)
        .map(toGrid)
        .filter(({ x, y }) => {
          // The parts overlap at the corners.
          const isNew = !grid[y][x];
          grid[y][x] = [TILES.HALLWAY];
          return isNew;
        });
      getOpenings(hallway, plan.rooms)
        .filter(({ room }) => room < count)
        .forEach(({ room, cells, hasDoor }) => {
          cells.map(toGrid).forEach((point) => {
            grid[point.y][point.x] = [hasDoor ? TILES.DOOR : TILES.HALLWAY];
            tiles.push(point);
            if (hasDoor) {
              rooms[room].tiles.push({ ...point });
            }
          });
        });
      return {
        rooms: hallway.openings.map(({ room }) => room).filter((room) => room < count),
        tiles,
      };
    });

  // Everything else is wall.
  grid.forEach((row) => {
    for (let x = 0; x < width; x += 1) {
      row[x] ??= [TILES.WALL];
    }
  });
  rooms.forEach(({ tiles }, index) => {
    tiles.forEach(({ x, y }) => {
      roomIndexes[y][x] = index;
    });
  });
  return {
    options: { ...plan.settings },
    width,
    height,
    grid,
    roomIndexes,
    rooms,
    hallways,
    mainPath: [...rooms.keys()].slice(0, plan.pathLength),
    start: 0,
    // Until the final room is there, this is the last room of the main path so far.
    end: Math.min(plan.end, count - 1),
  };
};

export default drawDungeon;
