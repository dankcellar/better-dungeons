/** @import { Point, Rectangle } from "../index.js" */

// Size of the squares that a Space sorts its rectangles into.
const CELL_SIZE = 24;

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
export const getTiles = ({ x, y, width, height }) =>
  Array.from({ length: width * height }, (_, i) => ({
    x: x + (i % width),
    y: y + Math.floor(i / width),
  }));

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
    this.cells = new Map();
  }

  /**
   * Lists the squares that a rectangle or its outer wall lies in.
   * @param {Rectangle} rectangle
   * @returns {string[]}
   */
  getKeys({ x, y, width, height }) {
    const keys = [];
    for (let row = Math.floor((y - 1) / CELL_SIZE); row * CELL_SIZE <= y + height; row += 1) {
      for (
        let column = Math.floor((x - 1) / CELL_SIZE);
        column * CELL_SIZE <= x + width;
        column += 1
      ) {
        keys.push(`${column},${row}`);
      }
    }
    return keys;
  }

  /** @param {Rectangle} rectangle - The floor of a room or a part of a hallway. */
  add(rectangle) {
    this.getKeys(rectangle).forEach((key) => {
      this.cells.set(key, [...(this.cells.get(key) ?? []), rectangle]);
    });
  }

  /**
   * Tells if there is a wall between a rectangle and everything that was added.
   * @param {Rectangle} rectangle
   * @returns {boolean}
   */
  isFree(rectangle) {
    return this.getKeys(rectangle).every((key) =>
      (this.cells.get(key) ?? []).every((other) => getSpacing(rectangle, other) >= 1),
    );
  }
}
