/** @import { Dungeon, Point, Tile } from "../index.js" */
/** @import { Plan, PlannedHallway, PlannedRoom } from "./types.js" */
import { getFurniture } from "./furniture.js";
import { expand, getDistance, getFront, getTiles, isWithin } from "./rectangles.js";
import { TILES } from "./tiles.js";

// Doors of two rooms at the same hallway look like an airlock when they are closer than
// this.
const MIN_DOOR_DISTANCE = 10;

// All other symbols are floor, with or without furniture on it.
/** @type {Record<string, Tile>} */
const SYMBOL_TILES = {
  "#": TILES.WALL,
  "+": TILES.DOOR,
  o: TILES.COLUMN,
};

/**
 * Finds the tile of a room's drawing.
 * @param {PlannedRoom} room
 * @param {Point} point - A place on the map.
 * @returns {Tile}
 */
const getDrawnTile = ({ drawing, floor }, { x, y }) =>
  SYMBOL_TILES[drawing.rows[y - floor.y + 1][x - floor.x + 1]] ?? TILES.ROOM;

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
      .filter((point) => getDrawnTile(rooms[room], point) === TILES.DOOR)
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
  /** @type {Tile[][]} */
  const grid = Array.from({ length: height }, () => Array(width).fill(TILES.WALL));
  /** @type {number[][]} */
  const roomIndexes = Array.from({ length: height }, () => Array(width).fill(-1));

  const rooms = plan.rooms.slice(0, count).map((room) => {
    const { drawing, floor } = room;
    const { name, theme, kind } = drawing;
    const tiles = getTiles(floor).flatMap((point) => {
      const tile = getDrawnTile(room, point);
      const { x, y } = toGrid(point);
      grid[y][x] = tile;
      return tile === TILES.ROOM || tile === TILES.DOOR ? [{ x, y }] : [];
    });
    const { x, y } = toGrid(floor);
    const furniture = getFurniture(drawing).map((piece) => ({
      ...piece,
      x: x + piece.x,
      y: y + piece.y,
    }));
    const isFree = (/** @type {Point} */ tile) =>
      grid[tile.y][tile.x] === TILES.ROOM &&
      !furniture.some(
        (piece) => piece.isSolid && isWithin({ ...tile, width: 1, height: 1 }, piece),
      );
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
          const isNew = grid[y][x] !== TILES.HALLWAY;
          grid[y][x] = TILES.HALLWAY;
          return isNew;
        });
      getOpenings(hallway, plan.rooms)
        .filter(({ room }) => room < count)
        .forEach(({ room, cells, hasDoor }) => {
          cells.map(toGrid).forEach((point) => {
            grid[point.y][point.x] = hasDoor ? TILES.DOOR : TILES.HALLWAY;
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
