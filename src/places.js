/** @import { Point, Rectangle } from "../index.js" */
/** @import { Drawing, Entrance, Place, Route } from "./types.js" */
import { getTurned } from "./drawings.js";
import { getFront, getTiles } from "./rectangles.js";
import { getRoutesToNewRoom, isFacing } from "./routes.js";

/**
 * Lists the places for a new room, turned in every direction and with each of its entrances.
 * @param {Drawing} drawing
 * @param {(to: Entrance) => (Point & Partial<Route>)[]} getWays - Lists the ways to an
 *   entrance: where they put the first tile of the floor, and the hallway if there is one.
 * @returns {Place[]}
 */
const listPlaces = (drawing, getWays) =>
  getTurned(drawing).flatMap((turned) =>
    turned.entrances.flatMap((to, entrance) =>
      getWays(to).map(({ x, y, parts = [], cost = 0 }) => ({
        drawing: turned,
        floor: { x, y, width: turned.width, height: turned.height },
        entrance,
        parts,
        cost,
      })),
    ),
  );

/**
 * Lists the places for a new room at the end of a short hallway.
 * @param {Entrance} from - The entrance where the hallway starts.
 * @param {Drawing} drawing
 * @param {boolean} isMain - True for the main path.
 * @returns {Place[]}
 */
export const getPlacesNearby = (from, drawing, isMain) =>
  listPlaces(drawing, (to) => getRoutesToNewRoom(from, to, isMain));

/**
 * Lists the places for a new room that shares a wall with another one. The doorway is in
 * the middle of both entrances.
 * @param {Entrance} from - The entrance of the other room.
 * @param {Drawing} drawing
 * @returns {Place[]}
 */
export const getPlacesNextDoor = (from, drawing) =>
  listPlaces(drawing, (to) => {
    const x = from.x + (from.width - to.width) / 2 - to.x;
    const y = from.y + (from.height - to.height) / 2 - to.y;
    const isExact = Number.isInteger(x) && Number.isInteger(y);
    return isFacing(from, to) && isExact ? [{ x, y }] : [];
  });

/**
 * Lists the places for a new room that opens to the side of a hallway.
 * @param {Rectangle} part - A straight part of the hallway.
 * @param {Drawing} drawing
 * @returns {Place[]}
 */
export const getPlacesAtHallway = (part, drawing) =>
  listPlaces(drawing, (to) => {
    // The entrance can be anywhere in the wall along this side of the hallway.
    const wall = getFront({ ...part, dx: -to.dx, dy: -to.dy }, 1);
    return getTiles({
      x: wall.x - to.x,
      y: wall.y - to.y,
      width: wall.width - to.width + 1,
      height: wall.height - to.height + 1,
    });
  });
