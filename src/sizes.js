/** @import { Settings, Size, SizeRange } from "./types.js" */
/** @import Random from "./random.js" */

/** How long a side of a pre-made room can be: Fibonacci numbers. */
export const SIDES = [5, 8, 13, 21];

// The largest room is a golden rectangle. Most rooms of the main path are larger than
// the ones beside it.
const SIZES = [
  { short: 13, long: 21, pathWeight: 2, sideWeight: 0.3 },
  { short: 13, long: 13, pathWeight: 6, sideWeight: 1.5 },
  { short: 8, long: 21, pathWeight: 4, sideWeight: 1 },
  { short: 5, long: 21, pathWeight: 4, sideWeight: 1.5 },
  { short: 8, long: 13, pathWeight: 7, sideWeight: 5 },
  { short: 5, long: 13, pathWeight: 5, sideWeight: 5 },
  { short: 8, long: 8, pathWeight: 5, sideWeight: 8 },
  { short: 5, long: 8, pathWeight: 5, sideWeight: 13 },
  { short: 5, long: 5, pathWeight: 1, sideWeight: 13 },
];

/**
 * Tells how long a side can be. Pre-made rooms only have the exact sizes. The sides of
 * plain rooms are spread over everything from the shortest to the longest one.
 * @param {number} side - A side from SIZES.
 * @param {Settings} settings
 * @returns {{min: number, max: number}} The minimum is higher when no length fits.
 */
const getRange = (side, { theme, minRoomSize, maxRoomSize }) => {
  if (theme !== "plain") {
    return { min: Math.max(minRoomSize, side), max: Math.min(maxRoomSize, side) };
  }
  const [shortest, longest] = [SIDES[0], SIDES[SIDES.length - 1]];
  const [min, max] = [SIDES[Math.max(0, SIDES.indexOf(side) - 1)], side].map(
    (length) =>
      minRoomSize +
      Math.round(((length - shortest) / (longest - shortest)) * (maxRoomSize - minRoomSize)),
  );
  return { min, max };
};

/**
 * Lists the sizes that rooms can have.
 * @param {Settings} settings
 * @returns {SizeRange[]} From the largest to the smallest.
 */
export const getSizes = (settings) =>
  SIZES.map(({ short, long, ...weights }) => ({
    ...weights,
    short: getRange(short, settings),
    long: getRange(long, settings),
  })).filter(({ short, long }) => short.min <= short.max && long.min <= long.max);

/**
 * Picks one exact size.
 * @param {SizeRange} range
 * @param {Random} random
 * @returns {Size}
 */
export const pickSize = ({ short, long }, random) => {
  const sides = [random.integer(short.min, short.max), random.integer(long.min, long.max)];
  return { short: Math.min(...sides), long: Math.max(...sides) };
};
