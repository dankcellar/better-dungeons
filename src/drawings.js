/** @import { Room, Theme } from "../index.js" */
/** @import { Drawing, Entrance, Layout, Settings, Size } from "./types.js" */
import castle from "./rooms/castle.js";
import garrison from "./rooms/garrison.js";
import crypt from "./rooms/crypt.js";
import temple from "./rooms/temple.js";
import arcane from "./rooms/arcane.js";
import depths from "./rooms/depths.js";
import wilds from "./rooms/wilds.js";
import rogues from "./rooms/rogues.js";
import ROOM_KINDS from "./room-kinds.js";
import { THEMES } from "./themes.js";

/** @type {Record<Theme, Record<string, string>>} */
const DRAWINGS = { castle, garrison, crypt, temple, arcane, depths, wilds, rogues };

/**
 * Turns rows into columns, or columns into rows.
 * @param {string[]} lines - Rows or columns of a drawing.
 * @returns {string[]} The lines in the other direction.
 */
export const transpose = (lines) =>
  Array.from(lines[0], (_, i) => lines.map((line) => line[i]).join(""));

/**
 * Turns and mirrors a drawing.
 * @param {string[]} rows - Rows of a drawing.
 * @returns {string[][]} The drawing in every direction that looks different.
 */
const getDirections = (rows) => {
  /** @param {string[]} lines */
  const mirror = (lines) => lines.slice().reverse();
  const directions = [rows, transpose(rows)]
    .flatMap((lines) => [lines, mirror(lines)])
    .flatMap((lines) => [lines, transpose(mirror(transpose(lines)))]);
  return [...new Map(directions.map((lines) => [lines.join(), lines])).values()];
};

/**
 * Finds the openings in the outer wall of a drawing.
 * @param {string[]} rows - Rows of a drawing.
 * @returns {Entrance[]}
 */
const getEntrances = (rows) =>
  [
    { dx: 0, dy: -1 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
    { dx: 1, dy: 0 },
  ].flatMap(({ dx, dy }) => {
    const lines = dx === 0 ? rows : transpose(rows);
    const edge = dx + dy < 0 ? 0 : lines.length - 1;
    return [...lines[edge].matchAll(/[^#]+/g)].map(({ 0: opening, index }) => ({
      cells: Array.from(opening, (_, i) =>
        dx === 0 ? { x: index + i, y: edge } : { x: edge, y: index + i },
      ),
      dx,
      dy,
      isDoor: opening[0] === "+",
    }));
  });

/**
 * @param {string | null} name
 * @param {Room["theme"]} theme
 * @param {string | null} kind
 * @param {string[]} rows
 * @returns {Drawing}
 */
export const createDrawing = (name, theme, kind, rows) => ({
  name,
  theme,
  kind,
  rows,
  sideCount: new Set(getEntrances(rows).map(({ dx, dy }) => `${dx},${dy}`)).size,
});

/**
 * @param {Size} size
 * @returns {string}
 */
const getKey = ({ short, long }) => `${short}x${long}`;

/** @type {Map<string, Drawing[]>} */
const drawingsBySize = new Map();

const kindsByName = new Map(
  Object.entries(ROOM_KINDS).flatMap(([kind, names]) =>
    names.map((name) => /** @type {const} */ ([name, kind])),
  ),
);

THEMES.forEach((theme) => {
  Object.entries(DRAWINGS[theme]).forEach(([name, text]) => {
    const rows = text.trim().split(/\s+/);
    // The floor is what lies inside the outer wall.
    const [short, long] = [rows.length - 2, rows[0].length - 2].sort((a, b) => a - b);
    const key = getKey({ short, long });
    const drawing = createDrawing(name, theme, kindsByName.get(name) ?? null, rows);
    drawingsBySize.set(key, [...(drawingsBySize.get(key) ?? []), drawing]);
  });
});

/**
 * Lists the pre-made rooms of one size.
 * @param {Size} size
 * @param {Settings["theme"]} theme - The theme of the rooms, or "mixed" for all of them.
 * @returns {Drawing[]}
 */
export const getDrawings = (size, theme) =>
  (drawingsBySize.get(getKey(size)) ?? []).filter(
    (drawing) => theme === "mixed" || drawing.theme === theme,
  );

/** @type {WeakMap<Drawing, Layout[]>} */
const layouts = new WeakMap();

/**
 * Lists every way to turn and mirror a drawing. They are only worked out for the
 * drawings that are used, which keeps loading the package fast.
 * @param {Drawing} drawing
 * @returns {Layout[]}
 */
export const getLayouts = (drawing) => {
  if (!layouts.has(drawing)) {
    layouts.set(
      drawing,
      getDirections(drawing.rows).map((rows) => ({
        width: rows[0].length - 2,
        height: rows.length - 2,
        rows,
        entrances: getEntrances(rows),
      })),
    );
  }
  return layouts.get(drawing) ?? [];
};
