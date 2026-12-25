// Themes that go well next to each other, so a map changes step by step, for example
// from a cave to a crypt to a temple.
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

export const THEMES = [...new Set(THEME_PAIRS.flat())];

/**
 * Lists the themes that go well next to another one.
 * @param {string} theme - A theme.
 * @returns {string[]} The other themes.
 */
export const getMatchingThemes = (theme) =>
  THEMES.filter((other) =>
    THEME_PAIRS.some(
      (pair) => other !== theme && pair.includes(theme) && pair.includes(other),
    ),
  );
