/** @import { DungeonOptions } from "../index.js" */
/** @import { Settings } from "./types.js" */
import { THEMES } from "./drawings.js";
import { SIDES, getSizes } from "./sizes.js";

// The layouts, and how many rooms they need. A ring or a loop needs a few to lead around.
const MIN_ROOMS = { path: 1, loops: 4, ring: 3 };

/** The ways that a dungeon can lead. */
export const LAYOUTS = Object.freeze(Object.keys(MIN_ROOMS));

// A dungeon with more takes too long.
const MAX_ROOMS = 1000;
const MAX_ROOM_SIZE = 100;

/**
 * Checks that an option is a whole number.
 * @param {string} name
 * @param {unknown} value
 * @param {number} min - The lowest number that is allowed.
 * @param {number} max - The highest one.
 */
const checkNumber = (name, value, min, max) => {
  if (typeof value !== "number") {
    throw new TypeError(`${name} must be a number, got ${String(value)} (${typeof value})`);
  }
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(`${name} must be a whole number from ${min} to ${max}, got ${value}`);
  }
};

/**
 * Checks that an option is one of a few names.
 * @param {string} name
 * @param {unknown} value
 * @param {readonly string[]} names
 */
const checkName = (name, value, names) => {
  if (!names.some((other) => other === value)) {
    throw new RangeError(`${name} must be one of ${names.join(", ")}, got ${String(value)}`);
  }
};

/**
 * Checks the options and fills in the ones that are missing.
 * @param {DungeonOptions} options
 * @returns {Settings}
 */
const getSettings = (options) => {
  if (typeof options !== "object" || options === null) {
    throw new TypeError(
      `The options must be an object such as { rooms: 20 }, got ${String(options)}`,
    );
  }
  const {
    rooms = 20,
    minRoomSize = 5,
    // Without a maximum, a high minimum raises it.
    maxRoomSize = minRoomSize > 21 ? minRoomSize : 21,
    theme = "mixed",
    layout = "path",
    seed = Math.random().toString(36).slice(2, 10),
  } = options;
  const settings = { rooms, minRoomSize, maxRoomSize, theme, layout, seed };

  const names = Object.keys(settings);
  Object.keys(options).forEach((name) => checkName("The name of an option", name, names));
  checkNumber("minRoomSize", minRoomSize, 5, MAX_ROOM_SIZE);
  checkNumber("maxRoomSize", maxRoomSize, minRoomSize, MAX_ROOM_SIZE);
  checkName("theme", theme, ["mixed", "plain", ...THEMES]);
  checkName("layout", layout, LAYOUTS);
  checkNumber(`With the layout ${layout}, rooms`, rooms, MIN_ROOMS[layout], MAX_ROOMS);
  if (typeof seed !== "string" && !Number.isFinite(seed)) {
    throw new TypeError(
      `seed must be a string or a finite number, got ${String(seed)} (${typeof seed})`,
    );
  }
  if (getSizes(settings).length === 0) {
    throw new RangeError(
      `No pre-made room fits minRoomSize ${minRoomSize} and maxRoomSize ${maxRoomSize}. ` +
        `Their sides are ${SIDES.join(", ")} tiles long, and the largest room is 13 by 21. ` +
        `Rooms of the theme plain can have any sides from 5 to ${MAX_ROOM_SIZE}.`,
    );
  }
  return settings;
};

export default getSettings;
