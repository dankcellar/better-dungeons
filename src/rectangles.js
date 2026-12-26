/** @import { Point, Rectangle } from "../index.js" */
/** @import { Direction } from "./types.js" */

/** @type {Direction[]} */
export const DIRECTIONS = [
  { dx: 0, dy: -1 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
  { dx: 1, dy: 0 },
];

// Size of the squares that a Space sorts its rectangles into.
const SQUARE_SIZE = 24;

/**
 * Counts the tiles between two rectangles in the direction where they are further apart.
 * @param {Rectangle} a
 * @param {Rectangle} b
 * @returns {number} The number of tiles. Negative when the rectangles overlap.
 */
export const getSpacing = (a, b) =>
  Math.max(a.x - b.x - b.width, b.x - a.x - a.width, a.y - b.y - b.height, b.y - a.y - a.height);

/**
 * Lists the tiles of a rectangle row by row.
 * @param {Rectangle} rectangle
 * @returns {Point[]}
 */
export const getTiles = ({ x, y, width, height }) => {
  const tiles = [];
  for (let row = y; row < y + height; row += 1) {
    for (let column = x; column < x + width; column += 1) {
      tiles.push({ x: column, y: row });
    }
  }
  return tiles;
};

/**
 * @param {Rectangle} rectangle
 * @returns {Point}
 */
export const getMiddle = ({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 });

/**
 * Measures the distance between two points. Math.hypot() is not used, because its last
 * digits differ between browsers.
 * @param {Point} a
 * @param {Point} b
 * @returns {number}
 */
export const getDistance = (a, b) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);

/**
 * Finds the smallest rectangle around others.
 * @param {Rectangle[]} rectangles - A list that is not empty.
 * @returns {Rectangle}
 */
export const getBounds = (rectangles) =>
  rectangles.reduce((a, b) => {
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    return {
      x,
      y,
      width: Math.max(a.x + a.width, b.x + b.width) - x,
      height: Math.max(a.y + a.height, b.y + b.height) - y,
    };
  });

/**
 * Makes a rectangle larger on every side.
 * @param {Rectangle} rectangle
 * @param {number} tiles
 * @returns {Rectangle}
 */
export const expand = ({ x, y, width, height }, tiles) => ({
  x: x - tiles,
  y: y - tiles,
  width: width + 2 * tiles,
  height: height + 2 * tiles,
});

/**
 * Finds the tiles in front of an entrance, or in front of one side of another rectangle.
 * @param {Rectangle & Direction} entrance
 * @param {number} length - How far they go.
 * @returns {Rectangle}
 */
export const getFront = ({ x, y, width, height, dx, dy }, length) =>
  dx === 0
    ? { x, y: dy > 0 ? y + height : y - length, width, height: length }
    : { x: dx > 0 ? x + width : x - length, y, width: length, height };

/**
 * Tells if a rectangle lies completely within another one.
 * @param {Rectangle} inner
 * @param {Rectangle} outer
 * @returns {boolean}
 */
export const isWithin = (inner, outer) =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.width <= outer.x + outer.width &&
  inner.y + inner.height <= outer.y + outer.height;

/** Remembers which parts of an endless map are open, so nothing else is put there. */
export class Space {
  constructor() {
    /** @type {Map<string, Rectangle[]>} */
    this.squares = new Map();
  }

  /**
   * Lists the squares that a rectangle or its outer wall lies in.
   * @param {Rectangle} rectangle
   * @returns {string[]}
   */
  getKeys({ x, y, width, height }) {
    const getSquare = (/** @type {number} */ tile) => Math.floor(tile / SQUARE_SIZE);
    const keys = [];
    for (let row = getSquare(y - 1); row <= getSquare(y + height); row += 1) {
      for (let column = getSquare(x - 1); column <= getSquare(x + width); column += 1) {
        keys.push(`${column},${row}`);
      }
    }
    return keys;
  }

  /** @param {Rectangle} rectangle - The floor of a room or a part of a hallway. */
  add(rectangle) {
    this.getKeys(rectangle).forEach((key) => {
      this.squares.set(key, [...(this.squares.get(key) ?? []), rectangle]);
    });
  }

  /**
   * Tells if there is a wall between a rectangle and everything that was added.
   * @param {Rectangle} rectangle
   * @returns {boolean}
   */
  isFree(rectangle) {
    return this.getKeys(rectangle).every((key) =>
      (this.squares.get(key) ?? []).every((other) => getSpacing(rectangle, other) >= 1),
    );
  }
}
