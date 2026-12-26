/** @import { Theme } from "../index.js" */

// Themes that go well next to each other, so a map changes step by step, for example
// from a cave to a crypt to a temple.
/** @type {[Theme, Theme][]} */
const THEME_PAIRS = [
  ["castle", "garrison"],
  ["castle", "temple"],
  ["castle", "arcane"],
  ["garrison", "rogues"],
  ["garrison", "depths"],
  ["crypt", "temple"],
  ["crypt", "arcane"],
  ["crypt", "depths"],
  ["crypt", "wilds"],
  ["temple", "arcane"],
  ["depths", "rogues"],
  ["depths", "wilds"],
  ["wilds", "rogues"],
];

/** All themes. */
export const THEMES = Object.freeze([...new Set(THEME_PAIRS.flat())]);

/**
 * Tells if two themes go well next to each other.
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
export const isMatchingTheme = (a, b) =>
  THEME_PAIRS.some(
    ([first, second]) => (first === a && second === b) || (first === b && second === a),
  );
