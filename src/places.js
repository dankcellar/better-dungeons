/** @import { Rectangle, Point } from "../index.js" */
/** @import { Drawing, Entrance, Layout, Place } from "./types.js" */
import { getLayouts } from "./drawings.js";
import { getRoutesToNewRoom } from "./routes.js";

/**
 * Finds the entrances of a layout on the map.
 * @param {Layout} layout
 * @param {Rectangle} floor - The floor of the room.
 * @returns {Entrance[]}
 */
export const placeEntrances = ({ entrances }, floor) =>
  entrances.map((entrance) => ({
    ...entrance,
    cells: entrance.cells.map(({ x, y }) => ({ x: floor.x - 1 + x, y: floor.y - 1 + y })),
  }));

/**
 * Creates the floor of a layout.
 * @param {Layout} layout
 * @param {Point} origin - Where tile 0,0 of the layout is, a corner of the outer wall.
 * @returns {Rectangle}
 */
const getFloor = ({ width, height }, { x, y }) => ({ x: x + 1, y: y + 1, width, height });

/**
 * Lists the places for a new room at the end of a short hallway.
 * @param {Entrance} from - The entrance where the hallway starts.
 * @param {Drawing} drawing
 * @param {boolean} isMain - True for the main path.
 * @returns {Place[]}
 */
export const getPlacesNearby = (from, drawing, isMain) =>
  getLayouts(drawing).flatMap((layout) =>
    layout.entrances.flatMap((to, entrance) =>
      getRoutesToNewRoom(from, to, isMain).map(({ route, origin }) => ({
        drawing,
        layout,
        entrance,
        floor: getFloor(layout, origin),
        route,
      })),
    ),
  );

/**
 * Lists the places for a new room that shares a wall with another one. The doorway is in
 * the middle of both entrances.
 * @param {Entrance} from - The entrance of the other room.
 * @param {Drawing} drawing
 * @returns {Place[]}
 */
export const getPlacesNextDoor = ({ cells, dx, dy }, drawing) =>
  getLayouts(drawing).flatMap((layout) =>
    layout.entrances.flatMap((to, entrance) => {
      const extra = (cells.length - to.cells.length) / 2;
      if (to.dx !== -dx || to.dy !== -dy || !Number.isInteger(extra)) {
        return [];
      }
      const origin = {
        x: cells[0].x + (dx === 0 ? extra : 0) - to.cells[0].x,
        y: cells[0].y + (dy === 0 ? extra : 0) - to.cells[0].y,
      };
      const floor = getFloor(layout, origin);
      return [{ drawing, layout, entrance, floor, route: { parts: [], cost: 0 } }];
    }),
  );

/**
 * Lists the places for a new room that opens to the side of a hallway.
 * @param {Rectangle} part - A straight part of the hallway.
 * @param {Drawing} drawing
 * @returns {Place[]}
 */
export const getPlacesAtHallway = (part, drawing) =>
  getLayouts(drawing).flatMap((layout) =>
    layout.entrances.flatMap(({ cells, dx, dy }, entrance) => {
      const length = dx === 0 ? part.width : part.height;
      return Array.from({ length: Math.max(0, length - cells.length + 1) }, (_, i) => {
        const origin = {
          x: (dx === 0 ? part.x + i : part.x + (dx > 0 ? -1 : part.width)) - cells[0].x,
          y: (dy === 0 ? part.y + i : part.y + (dy > 0 ? -1 : part.height)) - cells[0].y,
        };
        const floor = getFloor(layout, origin);
        return { drawing, layout, entrance, floor, route: { parts: [], cost: 0 } };
      });
    }),
  );
