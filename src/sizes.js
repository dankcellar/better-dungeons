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
 * Lists the sizes that rooms can have. Pre-made rooms only have the exact sizes. The sides
 * of plain rooms are spread over everything from the shortest to the longest one.
 * @param {Settings} settings
 * @returns {SizeRange[]} From the largest to the smallest.
 */
export const getSizes = ({ theme, minRoomSize, maxRoomSize }) => {
  if (theme !== "plain") {
    return SIZES.filter(({ short, long }) => short >= minRoomSize && long <= maxRoomSize).map(
      ({ short, long, ...weights }) => ({ ...weights, min: { short, long }, max: { short, long } }),
    );
  }

  // All sides are stretched to go from minRoomSize to maxRoomSize. A plain room can have any
  // length from the next smaller side up to its own.
  const [shortest, longest] = [SIDES[0], SIDES[SIDES.length - 1]];
  const stretch = (/** @type {number} */ side) =>
    minRoomSize +
    Math.round(((side - shortest) / (longest - shortest)) * (maxRoomSize - minRoomSize));
  const getSmaller = (/** @type {number} */ side) => SIDES[Math.max(0, SIDES.indexOf(side) - 1)];
  return SIZES.map(({ short, long, ...weights }) => ({
    ...weights,
    min: { short: stretch(getSmaller(short)), long: stretch(getSmaller(long)) },
    max: { short: stretch(short), long: stretch(long) },
  }));
};

/**
 * Picks one exact size.
 * @param {SizeRange} range
 * @param {Random} random
 * @returns {Size}
 */
export const pickSize = ({ min, max }, random) => {
  const sides = [random.integer(min.short, max.short), random.integer(min.long, max.long)];
  return { short: Math.min(...sides), long: Math.max(...sides) };
};
