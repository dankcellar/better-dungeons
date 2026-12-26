/** @import { DungeonOptions } from "../index.js" */
/** @import { Settings } from "./types.js" */
import { SIDES, getSizes } from "./sizes.js";
import { THEMES } from "./themes.js";

/** The ways that a dungeon can lead. */
export const LAYOUTS = Object.freeze(/** @type {const} */ (["path", "loops", "ring"]));

// A ring or a loop needs a few rooms to lead around.
const MIN_ROOMS = { path: 1, loops: 4, ring: 3 };

/** @type {Omit<Settings, "seed">} */
const DEFAULTS = {
  rooms: 20,
  minRoomSize: 5,
  maxRoomSize: 21,
  theme: "mixed",
  layout: "path",
};

/**
 * Checks that an option is a whole number.
 * @param {string} name
 * @param {unknown} value
 * @param {number} min - The lowest number that is allowed.
 */
const checkNumber = (name, value, min) => {
  if (typeof value !== "number") {
    throw new TypeError(`${name} must be a number, got ${String(value)} (${typeof value})`);
  }
  if (!Number.isSafeInteger(value) || value < min) {
    throw new RangeError(`${name} must be a whole number, ${min} or more, got ${value}`);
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
  const names = [...Object.keys(DEFAULTS), "seed"];
  Object.keys(options).forEach((name) => checkName("The name of an option", name, names));
  const given = Object.entries(options).filter(([, value]) => value !== undefined);
  /** @type {Settings} */
  const settings = {
    ...DEFAULTS,
    seed: Math.random().toString(36).slice(2, 10),
    ...Object.fromEntries(given),
  };

  const { rooms, minRoomSize, maxRoomSize, theme, layout, seed } = settings;
  checkNumber("minRoomSize", minRoomSize, 5);
  checkNumber("maxRoomSize", maxRoomSize, minRoomSize);
  checkName("theme", theme, ["mixed", "plain", ...THEMES]);
  checkName("layout", layout, LAYOUTS);
  checkNumber(`With the layout ${layout}, rooms`, rooms, MIN_ROOMS[layout]);
  if (typeof seed !== "string" && typeof seed !== "number") {
    throw new TypeError(`seed must be a string or a number, got ${String(seed)} (${typeof seed})`);
  }
  if (getSizes(settings).length === 0) {
    throw new RangeError(
      `No pre-made room fits minRoomSize ${minRoomSize} and maxRoomSize ${maxRoomSize}, ` +
        `because their sides are ${SIDES.join(", ")} tiles long. ` +
        "Rooms of the theme plain can have any size.",
    );
  }
  return settings;
};

export default getSettings;
