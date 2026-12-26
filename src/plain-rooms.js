/** @import { Drawing, Size } from "./types.js" */
/** @import Random from "./random.js" */
import { createDrawing, transpose } from "./drawings.js";

// How many plain rooms there are to choose from for one place on the map.
const CHOICES = 3;

/**
 * Opens an entrance in the first row, in the middle of a part with floor behind it.
 * @param {string[]} rows
 * @param {Random} random
 * @returns {string[]}
 */
const addEntrance = ([wall, floor, ...rest], random) => {
  const { 0: part, index } = random.pick([...floor.slice(1, -1).matchAll(/\.+/g)]);
  const width = part.length % 2 === 0 ? 2 : 3;
  const start = index + 1 + (part.length - width) / 2;
  const opened = wall.slice(0, start) + ".".repeat(width) + wall.slice(start + width);
  return [opened, floor, ...rest];
};

/**
 * Draws a room without inner walls and doors, in the same way as the drawings in the
 * rooms folder. Half of the larger rooms have a block cut out at a corner or a side.
 * @param {Size} size
 * @param {number} minRoomSize - The room still has space for a floor of this size.
 * @param {Random} random
 * @returns {string[]} The rows of the drawing.
 */
const drawPlainRoom = ({ short, long }, minRoomSize, random) => {
  const hasCut = short >= minRoomSize + 2 && random.next() < 0.5;
  const cutWidth = hasCut ? random.integer(2, short - minRoomSize) : 0;
  const cutLength = hasCut ? random.integer(2, long - 4) : 0;
  const cutStart = random.pick([0, Math.floor((long - cutLength) / 2)]);

  const wall = "#".repeat(short + 2);
  let rows = [
    wall,
    ...Array.from({ length: long }, (_, i) => {
      const isCut = i >= cutStart && i < cutStart + cutLength;
      const solid = isCut ? cutWidth : 0;
      return `#${"#".repeat(solid)}${".".repeat(short - solid)}#`;
    }),
    wall,
  ];
  for (let side = 0; side < 4; side += 1) {
    // Turns the room, so every side is the first row once.
    rows = transpose(addEntrance(rows, random).reverse());
  }
  return rows;
};

/**
 * Draws a few plain rooms of one size.
 * @param {Size} size
 * @param {number} minRoomSize
 * @param {Random} random
 * @returns {Drawing[]}
 */
export const createPlainRooms = (size, minRoomSize, random) =>
  Array.from({ length: CHOICES }, () =>
    createDrawing(null, "plain", null, drawPlainRoom(size, minRoomSize, random)),
  );
