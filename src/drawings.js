/** @import { Room, Theme } from "../index.js" */
/** @import { Drawing, Entrance, Settings, Size } from "./types.js" */
import castle from "./rooms/castle.js";
import garrison from "./rooms/garrison.js";
import crypt from "./rooms/crypt.js";
import temple from "./rooms/temple.js";
import arcane from "./rooms/arcane.js";
import depths from "./rooms/depths.js";
import wilds from "./rooms/wilds.js";
import rogues from "./rooms/rogues.js";
import { DIRECTIONS } from "./rectangles.js";

// The rooms of every theme: kind, name and drawing.
/** @type {Record<Theme, Record<string, Record<string, string>>>} */
const ROOMS = { castle, garrison, crypt, temple, arcane, depths, wilds, rogues };

/** All themes. */
export const THEMES = Object.freeze(/** @type {Theme[]} */ (Object.keys(ROOMS)));

/**
 * Turns rows into columns, or columns into rows.
 * @param {string[]} lines - Rows or columns of a drawing.
 * @returns {string[]} The lines in the other direction.
 */
export const transpose = (lines) =>
  Array.from(lines[0], (_, i) => lines.map((line) => line[i]).join(""));

/**
 * Turns and mirrors the rows of a drawing.
 * @param {string[]} rows
 * @returns {string[][]} The rows in every direction that looks different.
 */
const getDirections = (rows) => {
  const directions = [rows, transpose(rows)]
    .flatMap((lines) => [lines, [...lines].reverse()])
    .flatMap((lines) => [lines, lines.map((line) => [...line].reverse().join(""))]);
  return [...new Map(directions.map((lines) => [lines.join(), lines])).values()];
};

/**
 * Finds the openings in the outer wall of a drawing.
 * @param {string[]} rows
 * @returns {Entrance[]}
 */
const getEntrances = (rows) =>
  DIRECTIONS.flatMap(({ dx, dy }) => {
    const lines = dx === 0 ? rows : transpose(rows);
    const edge = dx + dy < 0 ? 0 : lines.length - 1;
    return [...lines[edge].matchAll(/[^#]+/g)].map(({ 0: opening, index }) => ({
      ...(dx === 0
        ? { x: index - 1, y: edge - 1, width: opening.length, height: 1 }
        : { x: edge - 1, y: index - 1, width: 1, height: opening.length }),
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
export const createDrawing = (name, theme, kind, rows) => {
  const entrances = getEntrances(rows);
  return {
    name,
    theme,
    kind,
    rows,
    // The floor is what lies inside the outer wall.
    width: rows[0].length - 2,
    height: rows.length - 2,
    entrances,
    sideCount: new Set(entrances.map(({ dx, dy }) => `${dx},${dy}`)).size,
  };
};

const DRAWINGS = THEMES.flatMap((theme) =>
  Object.entries(ROOMS[theme]).flatMap(([kind, rooms]) =>
    Object.entries(rooms).map(([name, text]) =>
      createDrawing(name, theme, kind, text.trim().split(/\s+/)),
    ),
  ),
);

/**
 * Lists the pre-made rooms of one size.
 * @param {Size} size
 * @param {Settings["theme"]} theme - The theme of the rooms, or "mixed" for all of them.
 * @returns {Drawing[]}
 */
export const getDrawings = ({ short, long }, theme) =>
  DRAWINGS.filter(
    (drawing) =>
      Math.min(drawing.width, drawing.height) === short &&
      Math.max(drawing.width, drawing.height) === long &&
      (theme === "mixed" || drawing.theme === theme),
  );

/** @type {WeakMap<Drawing, Drawing[]>} */
const turnedDrawings = new WeakMap();

/**
 * Turns and mirrors a drawing. This is only done for the drawings that are used, which
 * keeps loading the package fast.
 * @param {Drawing} drawing
 * @returns {Drawing[]} The drawing in every direction that looks different.
 */
export const getTurned = (drawing) => {
  const { name, theme, kind, rows } = drawing;
  const turned =
    turnedDrawings.get(drawing) ??
    getDirections(rows).map((other) => createDrawing(name, theme, kind, other));
  turnedDrawings.set(drawing, turned);
  return turned;
};
