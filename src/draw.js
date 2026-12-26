/** @import { Dungeon, Point, Tile } from "../index.js" */
/** @import { Opening, Plan, PlannedHallway, PlannedRoom, Settings } from "./types.js" */
import { getBounds, getTiles } from "./rectangles.js";
import { TILES } from "./tiles.js";

// Doors of two rooms at the same hallway look like an airlock when they are closer than
// this.
const MIN_DOOR_DISTANCE = 10;

/** @type {Record<string, Tile>} */
const SYMBOL_TILES = {
  "#": TILES.WALL,
  ".": TILES.ROOM,
  "+": TILES.DOOR,
  o: TILES.COLUMN,
};

/**
 * Finds the tile of a room's drawing.
 * @param {PlannedRoom} room
 * @param {Point} point - A place on the map.
 * @returns {Tile}
 */
const getDrawnTile = ({ rows, floor }, { x, y }) =>
  SYMBOL_TILES[rows[y - floor.y + 1][x - floor.x + 1]];

/**
 * Chooses the doors at the ends of a hallway. A door is left out when another room has
 * one close by.
 * @param {PlannedHallway} hallway
 * @param {PlannedRoom[]} rooms
 * @returns {(Opening & {cells: Point[], hasDoor: boolean})[]}
 */
const getOpenings = ({ parts, openings }, rooms) => {
  if (parts.length === 0) {
    // The doorway is where the entrances of both rooms overlap.
    const [first, second] = openings;
    const cells = first.entrance.cells.filter((a) =>
      second.entrance.cells.some((b) => a.x === b.x && a.y === b.y),
    );
    const hasDoor = first.entrance.isDoor || second.entrance.isDoor;
    return [{ ...second, cells, hasDoor }];
  }

  // Doors that are drawn right behind an entrance look like a part of it.
  const doors = openings.flatMap(({ room, entrance: { cells, dx, dy } }) =>
    [1, 2]
      .flatMap((tiles) => cells.map(({ x, y }) => ({ x: x - tiles * dx, y: y - tiles * dy })))
      .filter((point) => getDrawnTile(rooms[room], point) === TILES.DOOR)
      .map((point) => ({ ...point, room })),
  );
  return openings.map((opening) => {
    const { room, entrance } = opening;
    const hasDoor =
      entrance.isDoor &&
      doors.every(
        (door) =>
          door.room === room ||
          entrance.cells.every(
            ({ x, y }) => Math.abs(door.x - x) + Math.abs(door.y - y) >= MIN_DOOR_DISTANCE,
          ),
      );
    if (hasDoor) {
      doors.push(...entrance.cells.map((point) => ({ ...point, room })));
    }
    return { ...opening, cells: entrance.cells, hasDoor };
  });
};

/**
 * Finds the tile that is closest to the middle of a room.
 * @param {Point[]} tiles - Tiles of the room.
 * @param {Point} middle
 * @returns {Point}
 */
const getClosest = (tiles, middle) => {
  const getDistance = (/** @type {Point} */ { x, y }) => Math.hypot(x - middle.x, y - middle.y);
  return tiles.reduce((best, tile) => (getDistance(tile) < getDistance(best) ? tile : best));
};

/**
 * Draws the first rooms of a plan and the hallways between them into a grid.
 * @param {Plan} plan
 * @param {Settings} settings
 * @param {number} [count] - Number of rooms.
 * @returns {Dungeon}
 */
const drawDungeon = (plan, settings, count = plan.rooms.length) => {
  // The grid always has the size of the finished map, with a wall around it.
  const bounds = getBounds([
    ...plan.rooms.map(({ floor }) => floor),
    ...plan.hallways.flatMap(({ parts }) => parts),
  ]);
  const width = bounds.width + 2;
  const height = bounds.height + 2;
  const toGrid = (/** @type {Point} */ { x, y }) => ({
    x: x - bounds.x + 1,
    y: y - bounds.y + 1,
  });
  /** @type {Tile[][]} */
  const grid = Array.from({ length: height }, () => Array(width).fill(TILES.WALL));
  /** @type {number[][]} */
  const roomIndexes = Array.from({ length: height }, () => Array(width).fill(-1));

  const rooms = plan.rooms.slice(0, count).map((room) => {
    const { name, theme, kind, floor } = room;
    const tiles = getTiles(floor).flatMap((point) => {
      const tile = getDrawnTile(room, point);
      const { x, y } = toGrid(point);
      grid[y][x] = tile;
      return tile === TILES.ROOM || tile === TILES.DOOR ? [{ x, y }] : [];
    });
    const { x, y } = toGrid(floor);
    const center = getClosest(
      tiles.filter((tile) => grid[tile.y][tile.x] === TILES.ROOM),
      { x: x + (floor.width - 1) / 2, y: y + (floor.height - 1) / 2 },
    );
    return { name, theme, kind, x, y, width: floor.width, height: floor.height, center, tiles };
  });

  const hallways = plan.hallways
    .map((hallway) => ({
      ...hallway,
      rooms: hallway.openings.map(({ room }) => room).filter((room) => room < count),
    }))
    // The first two rooms are the ones that it was made for.
    .filter(({ rooms: [a, b], openings }) => a === openings[0].room && b === openings[1].room)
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
              rooms[room].tiles.push(point);
            }
          });
        });
      return { rooms: hallway.rooms, tiles };
    });

  rooms.forEach(({ tiles }, index) => {
    tiles.forEach(({ x, y }) => {
      roomIndexes[y][x] = index;
    });
  });
  const mainPath = [...plan.rooms.keys()].slice(0, Math.min(count, plan.pathLength));
  return {
    options: settings,
    width,
    height,
    grid,
    roomIndexes,
    rooms,
    hallways,
    mainPath,
    start: 0,
    // Until the final room is there, this is the last room of the main path so far.
    end: Math.min(plan.end, count - 1),
  };
};

export default drawDungeon;
