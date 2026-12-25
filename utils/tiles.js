export const TILE = {
  WALKABLE: 0,
  WALL: 1,
  ROOM: 2,
  HALLWAY: 3,
  DOOR: 4,
  COLUMN: 5,
};

/**
 * Lists the tiles of a rectangle.
 * @param {number} x - The top-left x coordinate.
 * @param {number} y - The top-left y coordinate.
 * @param {number} width - The width of the rectangle.
 * @param {number} length - The length of the rectangle.
 * @returns {Array<{x: number, y: number}>} The coordinates of all tiles.
 */
export const getRoomGrid = (x, y, width, length) => {
  const roomGrid = [];
  for (let row = y; row < y + length; row += 1) {
    for (let column = x; column < x + width; column += 1) {
      roomGrid.push({ x: column, y: row });
    }
  }
  return roomGrid;
};

/**
 * Counts the tiles that a hallway between two rectangles has to cross at least.
 * @param {{x: number, y: number, width: number, length: number}} a - A rectangle.
 * @param {{x: number, y: number, width: number, length: number}} b - Another one.
 * @returns {number} The number of tiles, sideways and downwards together.
 */
export const getGap = (a, b) =>
  Math.max(0, a.x - b.x - b.width, b.x - a.x - a.width) +
  Math.max(0, a.y - b.y - b.length, b.y - a.y - a.length);
