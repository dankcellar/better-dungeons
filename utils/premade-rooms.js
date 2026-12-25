import castle from "../rooms/castle.js";
import garrison from "../rooms/garrison.js";
import crypt from "../rooms/crypt.js";
import temple from "../rooms/temple.js";
import arcane from "../rooms/arcane.js";
import depths from "../rooms/depths.js";
import wilds from "../rooms/wilds.js";
import rogues from "../rooms/rogues.js";
import ROOM_KINDS from "./room-kinds.js";

const THEMES = {
  castle,
  garrison,
  crypt,
  temple,
  arcane,
  depths,
  wilds,
  rogues,
};

const kindsByName = new Map(
  Object.entries(ROOM_KINDS).flatMap(([kind, names]) =>
    names.map((name) => [name, kind]),
  ),
);

/**
 * Splits a drawing into its rows.
 * @param {string} drawing - A drawing from the rooms folder.
 * @returns {string[]} Rows of the drawing.
 */
const parseDrawing = (drawing) => drawing.trim().split(/\s+/);

/**
 * Turns rows into columns, or columns into rows.
 * @param {string[]} lines - Rows or columns of a drawing.
 * @returns {string[]} The lines in the other direction.
 */
const transpose = (lines) =>
  Array.from(lines[0], (_, i) => lines.map((line) => line[i]).join(""));

/**
 * Turns and mirrors a drawing.
 * @param {string[]} rows - Rows of a drawing.
 * @returns {string[][]} The drawing in every direction that looks different.
 */
const getDirections = (rows) => {
  const mirror = (lines) => lines.slice().reverse();
  const directions = [rows, transpose(rows)]
    .flatMap((lines) => [lines, mirror(lines)])
    .flatMap((lines) => [lines, transpose(mirror(transpose(lines)))]);
  return [...new Map(directions.map((lines) => [lines.join(), lines])).values()];
};

/**
 * Finds the openings in the outer wall of a drawing.
 * @param {string[]} rows - Rows of a drawing.
 * @returns {Array<{cells: Array<{x: number, y: number}>, dx: number, dy: number, isDoor: boolean}>}
 *   The tiles of every entrance, the direction out of the room, and if it has a door.
 */
const getEntrances = (rows) => {
  const right = rows[0].length - 1;
  const bottom = rows.length - 1;
  const sides = [
    { dx: 0, dy: -1, last: right, getCell: (i) => ({ x: i, y: 0 }) },
    { dx: 0, dy: 1, last: right, getCell: (i) => ({ x: i, y: bottom }) },
    { dx: -1, dy: 0, last: bottom, getCell: (i) => ({ x: 0, y: i }) },
    { dx: 1, dy: 0, last: bottom, getCell: (i) => ({ x: right, y: i }) },
  ];
  return sides.flatMap(({ dx, dy, last, getCell }) => {
    const entrances = [];
    let cells = [];
    // Corners are always solid, so every entrance ends before the last tile.
    for (let i = 0; i <= last; i += 1) {
      const cell = getCell(i);
      if (rows[cell.y][cell.x] !== "#") {
        cells.push(cell);
      } else if (cells.length > 0) {
        const isDoor = rows[cells[0].y][cells[0].x] === "+";
        entrances.push({ cells, dx, dy, isDoor });
        cells = [];
      }
    }
    return entrances;
  });
};

// The rooms of every size, by the width and length of their floor. A room has a
// layout for each direction that its drawing can have in this size.
const roomsBySize = new Map();

Object.entries(THEMES).forEach(([theme, drawings]) => {
  Object.entries(drawings).forEach(([name, drawing]) => {
    const kind = kindsByName.get(name) ?? null;
    getDirections(parseDrawing(drawing)).forEach((rows) => {
      // The floor is what lies inside the outer wall.
      const size = { width: rows[0].length - 2, length: rows.length - 2 };
      const key = `${size.width}x${size.length}`;
      const rooms = roomsBySize.get(key) ?? new Map();
      const room = rooms.get(name) ?? { name, theme, kind, layouts: [] };
      room.layouts.push({ size, rows, entrances: getEntrances(rows) });
      rooms.set(name, room);
      roomsBySize.set(key, rooms);
    });
  });
});

/**
 * Lists the pre-made rooms that have one size.
 * @param {number} width - Width of the floor.
 * @param {number} length - Length of the floor.
 * @param {string | null} theme - The theme of the rooms, or null for all themes.
 * @returns {Array<{name: string, theme: string, kind: string | null, layouts: Array<{size: {width: number, length: number}, rows: string[], entrances: Array<Object>}>}>}
 *   The rooms with a layout for each of their directions.
 */
const getPremadeRooms = (width, length, theme) =>
  [...(roomsBySize.get(`${width}x${length}`)?.values() ?? [])].filter(
    (room) => theme === null || room.theme === theme,
  );

export default getPremadeRooms;
