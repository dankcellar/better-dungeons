/** @import { Point } from "../index.js" */
/** @import { Block, Direction, Entrance, Route } from "./types.js" */
import { getBounds, getFront } from "./rectangles.js";

// How far a hallway goes to a new room: straight, before a corner and after it.
const MAX_STRAIGHT = 6;
const MAX_BEFORE_CORNER = 4;
const MAX_AFTER_CORNER = 5;

// How much worse a route gets with every corner, and with every end that is not in the
// middle of its entrance.
const CORNER_COST = 4;
const OFF_CENTER_COST = 3;

/**
 * Moves a point.
 * @param {Point} point
 * @param {Direction} direction
 * @param {number} tiles
 * @returns {Point}
 */
const move = ({ x, y }, { dx, dy }, tiles) => ({ x: x + dx * tiles, y: y + dy * tiles });

/**
 * Tells if two directions lead towards each other.
 * @param {Direction} a
 * @param {Direction} b
 * @returns {boolean}
 */
export const isFacing = (a, b) => a.dx === -b.dx && a.dy === -b.dy;

/**
 * @param {number} min
 * @param {number} max
 * @returns {number[]} The whole numbers from min to max.
 */
const getNumbers = (min, max) =>
  Array.from({ length: Math.max(0, max - min + 1) }, (_, i) => min + i);

/**
 * Chooses the width of a hallway, so it lies in the middle of its entrances if possible.
 * @param {Entrance} a - One of the entrances.
 * @param {Entrance} b - The other one.
 * @param {boolean} isMain - True for the main path, which has wide hallways.
 * @returns {number} 2 or 3 tiles.
 */
const getHallwayWidth = (a, b, isMain) => {
  const [narrow, wide] = [a, b]
    .map(({ width, height }) => Math.max(width, height))
    .sort((x, y) => x - y);
  return wide === 2 && (narrow === 2 || !isMain) ? 2 : 3;
};

/**
 * Finds the blocks right in front of an entrance. There are two when the hallway cannot
 * lie exactly in the middle of the entrance.
 * @param {Entrance} entrance
 * @param {number} width - Width of the hallway.
 * @returns {Block[]}
 */
const getBlocks = (entrance, width) => {
  const { dx, dy } = entrance;
  const front = getFront(entrance, width);
  const x = front.x + (front.width - width) / 2;
  const y = front.y + (front.height - width) / 2;
  const isCentered = Number.isInteger(x) && Number.isInteger(y);
  const cost = isCentered ? 0 : OFF_CENTER_COST;
  const roundings = isCentered ? [Math.round] : [Math.ceil, Math.floor];
  return roundings.map((round) => ({ x: round(x), y: round(y), width, dx, dy, cost }));
};

/**
 * Lists the ways to get from one block to another one with up to two corners.
 * @param {Block} start
 * @param {Block} end
 * @returns {Point[][]} The corners of every way.
 */
const getCorners = (start, end) => {
  // How far the end is ahead of the start, and the start ahead of the end.
  const ahead = (end.x - start.x) * start.dx + (end.y - start.y) * start.dy;
  const aheadOfEnd = (start.x - end.x) * end.dx + (start.y - end.y) * end.dy;
  if (start.dx * end.dx + start.dy * end.dy === 0) {
    return ahead > 0 && aheadOfEnd > 0 ? [[move(start, start, ahead)]] : [];
  }

  const aside = move(end, start, -ahead);
  const distanceAside = Math.abs(aside.x - start.x) + Math.abs(aside.y - start.y);
  if (isFacing(start, end) && distanceAside === 0 && ahead >= 0) {
    return [[]];
  }
  // The two parts beside each other need a wall in between.
  if (distanceAside <= start.width) {
    return [];
  }
  // The hallway turns between two ends that face each other, or else in front of both.
  const furthest = Math.max(0, ahead);
  const turns = isFacing(start, end)
    ? getNumbers(1, ahead - 1)
    : getNumbers(furthest + 1, furthest + MAX_BEFORE_CORNER);
  return turns.map((tiles) => [move(start, start, tiles), move(aside, start, tiles)]);
};

/**
 * Lists the routes from one block to another one.
 * @param {Block} start
 * @param {Block} end
 * @returns {Route[]}
 */
const connect = (start, end) =>
  getCorners(start, end).map((corners) => {
    const { width } = start;
    const squares = [start, ...corners, end].map(({ x, y }) => ({ x, y, width, height: width }));
    const parts = squares.slice(1).map((square, i) => getBounds([squares[i], square]));
    const tiles = parts.reduce((sum, part) => sum + part.width + part.height - 2 * width, width);
    return { parts, cost: tiles + CORNER_COST * corners.length + start.cost + end.cost };
  });

/**
 * Lists the routes between two entrances on the map.
 * @param {Entrance} from
 * @param {Entrance} to
 * @param {boolean} isMain - True for the main path.
 * @returns {Route[]}
 */
export const getRoutes = (from, to, isMain) => {
  const width = getHallwayWidth(from, to, isMain);
  return getBlocks(from, width).flatMap((start) =>
    getBlocks(to, width).flatMap((end) => connect(start, end)),
  );
};

/**
 * Lists where a short hallway to a new room can end: straight ahead when its entrance
 * faces the start, or else behind a corner. When both lead in the same direction, no
 * route goes there, because it would need a second corner.
 * @param {Block} start
 * @param {Direction} to - Direction out of the new room.
 * @returns {Point[]}
 */
const getEnds = (start, to) =>
  isFacing(start, to)
    ? getNumbers(0, MAX_STRAIGHT).map((tiles) => move(start, start, tiles))
    : getNumbers(1, MAX_BEFORE_CORNER).flatMap((before) =>
        getNumbers(start.width, MAX_AFTER_CORNER).map((after) =>
          move(move(start, start, before), to, -after),
        ),
      );

/** @type {WeakMap<Entrance, Map<string, (Route & {end: Point})[]>>} */
const shortRoutes = new WeakMap();

/**
 * Lists the short routes from an entrance on the map to a new room. They are remembered,
 * because they are the same for every room with such an entrance.
 * @param {Entrance} from
 * @param {Block} block - The block in front of the entrance of the new room. Its place on
 *   the map is not known yet.
 * @returns {(Route & {end: Point})[]} Every route with the place of the block.
 */
const getShortRoutes = (from, block) => {
  const known = shortRoutes.get(from) ?? new Map();
  shortRoutes.set(from, known);
  const { width, dx, dy, cost } = block;
  const key = `${width},${dx},${dy},${cost}`;
  if (!known.has(key)) {
    const routes = getBlocks(from, width).flatMap((start) =>
      getEnds(start, block).flatMap((end) =>
        connect(start, { ...block, ...end }).map((route) => ({ ...route, end })),
      ),
    );
    known.set(key, routes);
  }
  return known.get(key);
};

/**
 * Lists the short routes from an entrance to a room that has no place yet.
 * @param {Entrance} from - An entrance on the map.
 * @param {Entrance} to - An entrance of the drawing of the new room.
 * @param {boolean} isMain - True for the main path.
 * @returns {(Point & Route)[]} Every route with the place where it puts the first tile of
 *   the floor.
 */
export const getRoutesToNewRoom = (from, to, isMain) =>
  getBlocks(to, getHallwayWidth(from, to, isMain)).flatMap((block) =>
    getShortRoutes(from, block).map(({ parts, cost, end }) => ({
      x: end.x - block.x,
      y: end.y - block.y,
      parts,
      cost,
    })),
  );
