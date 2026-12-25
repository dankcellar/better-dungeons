import { TILE } from "./tiles.js";

const isOpen = (tile) => tile >= TILE.ROOM && tile !== TILE.COLUMN;

/**
 * Opens every spot where two room or hallway tiles touch only at a corner, so no
 * diagonal step can squeeze between two walls. Edits the grid in place.
 * @param {number[][]} grid - Grid to edit.
 * @param {function(number, number): boolean} [isReserved] - Tells if the tile at x
 *   and y has to stay closed.
 */
const openCornerGaps = (grid, isReserved = () => false) => {
  const width = grid[0]?.length ?? 0;
  let changed = true;

  // Opening a gap can expose another one next to it, so repeat until stable.
  while (changed) {
    changed = false;
    for (let y = 0; y + 1 < grid.length; y += 1) {
      for (let x = 0; x + 1 < width; x += 1) {
        const topLeft = isOpen(grid[y][x]);
        const topRight = isOpen(grid[y][x + 1]);
        if (
          topLeft !== topRight &&
          topLeft === isOpen(grid[y + 1][x + 1]) &&
          topRight === isOpen(grid[y + 1][x])
        ) {
          // The closed pair shares its rows and columns with open tiles, which
          // are never on the border, so this cannot open a border wall.
          const closedTopX = topLeft ? x + 1 : x;
          const closedBottomX = topLeft ? x : x + 1;
          // At the corner of a pre-made room only one of the two can open. The
          // tile behind it opens too, so the hallway stays two tiles wide.
          if (isReserved(closedBottomX, y + 1)) {
            grid[y - 1][closedTopX] = TILE.HALLWAY;
          } else {
            grid[y + 1][closedBottomX] = TILE.HALLWAY;
          }
          if (isReserved(closedTopX, y)) {
            grid[y + 2][closedBottomX] = TILE.HALLWAY;
          } else {
            grid[y][closedTopX] = TILE.HALLWAY;
          }
          changed = true;
        }
      }
    }
  }
};

export default openCornerGaps;
