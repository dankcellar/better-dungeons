import { TILE } from "./tiles.js";

/**
 * Walks from one tile to every room and hallway tile that can be reached.
 * @param {number[][]} grid - Grid to walk on.
 * @param {{x: number, y: number}} start - The first tile.
 * @returns {Array<{x: number, y: number, previous: Object | null}>} The tiles from the
 *   closest to the farthest, each with the one before it.
 */
const walk = (grid, start) => {
  const visited = grid.map((row) => new Uint8Array(row.length));
  const tiles = [{ x: start.x, y: start.y, previous: null }];
  visited[start.y][start.x] = 1;
  // The list grows while it is read.
  for (let i = 0; i < tiles.length; i += 1) {
    const { x, y } = tiles[i];
    [
      { x: x + 1, y },
      { x, y: y + 1 },
      { x: x - 1, y },
      { x, y: y - 1 },
    ].forEach((next) => {
      const tile = grid[next.y]?.[next.x];
      const isOpen = tile === TILE.ROOM || tile === TILE.HALLWAY;
      if (isOpen && visited[next.y][next.x] === 0) {
        visited[next.y][next.x] = 1;
        tiles.push({ ...next, previous: tiles[i] });
      }
    });
  }
  return tiles;
};

/**
 * Finds the way between two rooms that are far away from each other. The larger one
 * of them is the last room.
 * @param {number[][]} grid - Grid with rooms and hallways, without doors.
 * @param {Array<Array<{x: number, y: number}>>} rooms - Tiles of every room.
 * @param {Array<{x: number, y: number}>} roomCenters - A tile of every room.
 * @param {number[][]} roomIndexes - Index of the room on every tile, or -1.
 * @returns {number[]} Indexes of the rooms on the way, from the first to the last.
 */
const findMainPath = (grid, rooms, roomCenters, roomIndexes) => {
  if (rooms.length < 2) {
    return [...rooms.keys()];
  }
  const isCenter = ({ x, y }) => {
    const center = roomCenters[roomIndexes[y][x]];
    return center !== undefined && center.x === x && center.y === y;
  };
  // The farthest room from any other one is at or near one end of the longest way.
  const end = walk(grid, roomCenters[0]).filter(isCenter).pop();
  const path = [];
  let tile = walk(grid, end).filter(isCenter).pop();
  while (tile !== null) {
    const room = roomIndexes[tile.y][tile.x];
    if (path.includes(room)) {
      // Leaves out the detour when the way comes back to a room.
      path.length = path.indexOf(room) + 1;
    } else if (room >= 0) {
      path.push(room);
    }
    tile = tile.previous;
  }
  const isLargerFirst = rooms[path[0]].length > rooms[path[path.length - 1]].length;
  return isLargerFirst ? path.reverse() : path;
};

export default findMainPath;
