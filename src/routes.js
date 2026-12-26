/** @import { Point, Rectangle } from "../index.js" */
/** @import { Entrance, Route } from "./types.js" */
import { getBounds } from "./rectangles.js";

// A route is a list of points: where the hallway starts, its corners, and where it ends.
// A point is the top left tile of a square block that is as wide as the hallway.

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
 * @param {{dx: number, dy: number}} direction
 * @param {number} tiles
 * @returns {Point}
 */
const move = ({ x, y }, { dx, dy }, tiles) => ({ x: x + dx * tiles, y: y + dy * tiles });

/**
 * Chooses the width of a hallway, so it lies in the middle of its entrances if possible.
 * @param {Entrance} a - One of the entrances.
 * @param {Entrance} b - The other one.
 * @param {boolean} isMain - True for the main path, which has wide hallways.
 * @returns {number} 2 or 3 tiles.
 */
export const getHallwayWidth = (a, b, isMain) => {
  const [narrow, wide] = [a.cells.length, b.cells.length].sort((x, y) => x - y);
  if (wide === 2 && (narrow === 2 || !isMain)) {
    return 2;
  }
  return 3;
};

/**
 * Finds the blocks right in front of an entrance. There are two when the hallway cannot
 * lie exactly in the middle of the entrance.
 * @param {Entrance} entrance
 * @param {number} width - Width of the hallway.
 * @returns {Point[]}
 */
export const getBlocks = ({ cells, dx, dy }, width) => {
  const [{ x, y }] = cells;
  const extra = (width - cells.length) / 2;
  return [...new Set([Math.floor(extra), Math.ceil(extra)])].map((offset) => ({
    x: dx === 0 ? x - offset : x + (dx > 0 ? 1 : -width),
    y: dy === 0 ? y - offset : y + (dy > 0 ? 1 : -width),
  }));
};

/**
 * Creates a route along some points.
 * @param {Point[]} points
 * @param {number} width - Width of the hallway.
 * @param {Entrance[]} entrances - The entrances at both ends.
 * @returns {Route}
 */
const createRoute = (points, width, entrances) => {
  const blocks = points.map(({ x, y }) => ({ x, y, width, height: width }));
  const parts = blocks.slice(1).map((block, i) => getBounds([blocks[i], block]));
  const tiles = parts.reduce((sum, part) => sum + part.width + part.height - 2 * width, width);
  const offCenter = entrances.filter(({ cells }) => (width - cells.length) % 2 !== 0);
  return {
    parts,
    cost: tiles + CORNER_COST * (points.length - 2) + OFF_CENTER_COST * offCenter.length,
  };
};

/**
 * Lists the ways to get from one block to another one with up to two corners.
 * @param {Point} start
 * @param {Entrance} from - The entrance at the start.
 * @param {Point} end
 * @param {Entrance} to - The entrance at the end.
 * @param {number} width - Width of the hallway.
 * @returns {Point[][]} The corners of every way.
 */
const getCorners = (start, from, end, to, width) => {
  // How far the end is ahead of the start, and the start ahead of the end.
  const ahead = (end.x - start.x) * from.dx + (end.y - start.y) * from.dy;
  const aheadOfEnd = (start.x - end.x) * to.dx + (start.y - end.y) * to.dy;
  if (from.dx * to.dx + from.dy * to.dy === 0) {
    return ahead > 0 && aheadOfEnd > 0 ? [[move(start, from, ahead)]] : [];
  }

  const aside = move(end, from, -ahead);
  const distanceAside = Math.abs(aside.x - start.x) + Math.abs(aside.y - start.y);
  const isFacing = from.dx === -to.dx && from.dy === -to.dy;
  if (isFacing && distanceAside === 0) {
    return ahead >= 0 ? [[]] : [];
  }
  // The two parts beside each other need a wall in between.
  if (distanceAside <= width) {
    return [];
  }
  const first = isFacing ? 1 : Math.max(0, ahead) + 1;
  const count = isFacing ? ahead - 1 : MAX_BEFORE_CORNER;
  return Array.from({ length: Math.max(0, count) }, (_, i) => [
    move(start, from, first + i),
    move(aside, from, first + i),
  ]);
};

/** @type {WeakMap<Entrance, Map<string, {route: Route, end: Point}[]>>} */
const shortRoutes = new WeakMap();

/**
 * Lists the short routes from an entrance that end in front of an entrance of a new room.
 * They are straight or have one corner. They are remembered, because they are the same for
 * every room with such an entrance.
 * @param {Entrance} from - An entrance on the map.
 * @param {Entrance} to - An entrance of the new room.
 * @param {number} width - Width of the hallway.
 * @returns {{route: Route, end: Point}[]} Every route with its last block.
 */
const getShortRoutes = (from, to, width) => {
  const known = shortRoutes.get(from) ?? new Map();
  shortRoutes.set(from, known);
  const key = [to.dx, to.dy, to.cells.length, width].join();
  if (known.has(key)) {
    return known.get(key);
  }
  const back = { dx: -to.dx, dy: -to.dy };
  const isStraight = from.dx === back.dx && from.dy === back.dy;
  const isOpposite = from.dx === to.dx && from.dy === to.dy;
  const routes = getBlocks(from, width).flatMap((start) => {
    /** @type {Point[][]} */
    const ways = [];
    for (let tiles = 0; isStraight && tiles <= MAX_STRAIGHT; tiles += 1) {
      ways.push([start, move(start, from, tiles)]);
    }
    for (let before = 1; !isStraight && !isOpposite && before <= MAX_BEFORE_CORNER; before += 1) {
      const corner = move(start, from, before);
      for (let after = width; after <= MAX_AFTER_CORNER; after += 1) {
        ways.push([start, corner, move(corner, back, after)]);
      }
    }
    return ways.map((points) => ({
      route: createRoute(points, width, [from, to]),
      end: points[points.length - 1],
    }));
  });
  known.set(key, routes);
  return routes;
};

/**
 * Lists the short routes from an entrance to a room that has no place yet.
 * @param {Entrance} from - An entrance on the map.
 * @param {Entrance} to - An entrance of the new room, from its layout.
 * @param {boolean} isMain - True for the main path.
 * @returns {{route: Route, origin: Point}[]} Every route with the place where it puts
 *   tile 0,0 of the layout.
 */
export const getRoutesToNewRoom = (from, to, isMain) => {
  const width = getHallwayWidth(from, to, isMain);
  const routes = getShortRoutes(from, to, width);
  return getBlocks(to, width).flatMap((block) =>
    routes.map(({ route, end }) => ({
      route,
      origin: { x: end.x - block.x, y: end.y - block.y },
    })),
  );
};

/**
 * Lists the routes between two entrances on the map. They have up to two corners.
 * @param {Entrance} from
 * @param {Entrance} to
 * @param {boolean} isMain - True for the main path.
 * @returns {Route[]}
 */
export const getRoutes = (from, to, isMain) => {
  const width = getHallwayWidth(from, to, isMain);
  return getBlocks(from, width).flatMap((start) =>
    getBlocks(to, width).flatMap((end) =>
      getCorners(start, from, end, to, width).map((corners) =>
        createRoute([start, ...corners, end], width, [from, to]),
      ),
    ),
  );
};
