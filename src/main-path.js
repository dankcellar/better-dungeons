/** @import { Point, Room } from "../index.js" */
/** @import { Direction, Settings, SizeRange, Step } from "./types.js" */
/** @import Random from "./random.js" */
import { THEMES, getDrawings } from "./drawings.js";
import { DIRECTIONS, getDistance } from "./rectangles.js";
import { isPair } from "./room-rating.js";
import { pickSize } from "./sizes.js";

// About how many tiles a hallway of the main path adds between two rooms.
const HALLWAY_TILES = 5;

// About how many rooms of the main path share a theme.
const ROOMS_PER_THEME = 4;

// The main path has a wave for this many rooms side by side on the map, but at most the
// second number of waves. A path with hundreds of rooms would often run into a dead end.
const ROOMS_PER_WAVE = 1.8;
const MAX_WAVES = 7;

// How many rooms the main path has for every room that would lie side by side along its
// curve.
const PATH_DENSITY = 0.85;

// The main path has at most this share of all rooms, but always at least the second number
// times the rooms side by side on the map. So nearly all rooms of a tiny map lie on it.
const MAX_PATH_SHARE = 0.6;
const MIN_PATH_LENGTH = 1.5;

// The final room has one of this many sizes, the largest that suit it.
const FINAL_SIZES = 3;

// Number of points that a curve is measured with.
const CURVE_POINTS = 400;

// Browsers can compute the last digits of a sine differently, so they never matter.
const ROUNDING = 1e-6;

/**
 * @param {number} value
 * @returns {number} The value without its last digits.
 */
const round = (value) => Math.round(value / ROUNDING) * ROUNDING;

/**
 * Picks the shape of the main path: waves from one side of the map to the other, or a
 * ring.
 * @param {boolean} isRing
 * @param {number} maxWaves
 * @param {Random} random
 * @returns {Point[]} Points on the curve for a map that is 1 wide.
 */
const createCurve = (isRing, maxWaves, random) => {
  const waves = random.integer(Math.max(1, maxWaves - 1), maxWaves);
  const height = (random.next() < 0.5 ? -1 : 1) * (0.3 + 0.15 * random.next());
  return Array.from({ length: CURVE_POINTS + 1 }, (_, i) => {
    const t = i / CURVE_POINTS;
    return isRing
      ? { x: (1 - Math.cos(2 * Math.PI * t)) / 2, y: height * Math.sin(2 * Math.PI * t) }
      : { x: t, y: height * Math.sin(waves * Math.PI * t) };
  });
};

/**
 * Measures the way along a curve.
 * @param {Point[]} points
 * @returns {number[]} The distance from the first point to every point.
 */
const getDistances = (points) => {
  let distance = 0;
  return points.map((point, i) => {
    distance += getDistance(point, points[Math.max(0, i - 1)]);
    return distance;
  });
};

/**
 * Chooses themes for the main path that go well next to each other.
 * @param {Settings["theme"]} theme - The theme of the whole map, or "mixed".
 * @param {number} count - Number of themes.
 * @param {Random} random
 * @returns {Room["theme"][]}
 */
const chooseThemes = (theme, count, random) => {
  if (theme !== "mixed") {
    return [theme];
  }
  let last = random.pick(THEMES);
  const themes = [last];
  while (themes.length < count) {
    const matching = THEMES.filter((next) => isPair(last, next));
    const unused = matching.filter((next) => !themes.includes(next));
    last = random.pick(unused.length > 0 ? unused : matching);
    themes.push(last);
  }
  return themes;
};

/**
 * Plans the main path: how many rooms it has, how large they are and where they should
 * be, so that the finished map is about as wide as it is high.
 * @param {Settings} settings
 * @param {SizeRange[]} sizes - Sizes from getSizes().
 * @param {Random} random
 * @returns {{steps: Step[], direction: Direction}} The rooms from the first
 *   one to the last one, and the direction from the start to the other side of the map.
 */
const planMainPath = ({ rooms, theme, layout }, sizes, random) => {
  const isRing = layout === "ring";
  // About how many rooms lie side by side on the map.
  const roomsAcross = Math.sqrt(rooms);
  const waves = Math.max(1, Math.floor(roomsAcross / ROOMS_PER_WAVE));
  const curve = createCurve(isRing, Math.min(MAX_WAVES, waves), random);
  const distances = getDistances(curve);
  const curveLength = distances[CURVE_POINTS];
  const count = Math.min(
    rooms,
    Math.round(
      Math.max(
        MIN_PATH_LENGTH * roomsAcross,
        Math.min(MAX_PATH_SHARE * rooms, PATH_DENSITY * curveLength * roomsAcross),
      ),
    ),
  );
  const end = isRing ? Math.floor(count / 2) : count - 1;

  const themes = chooseThemes(theme, Math.ceil(count / ROOMS_PER_THEME), random);
  const steps = Array.from({ length: count }, (_, index) => {
    /** @type {Step["role"]} */
    let role = "way";
    if (index === end) {
      role = "final";
    } else if (index === 0) {
      role = "gate";
    }
    const isLast = index === count - 1;
    const isOnWay = isRing || (index > 0 && !isLast);
    // Loops need entrances that the main path leaves free.
    const wayCount = (isOnWay ? 2 : 1) + (layout === "loops" && !isLast ? 1 : 0);
    const stepTheme = themes[Math.floor((index * themes.length) / count)];
    // Not every size has a gate or a final room with enough entrances. All other rooms can
    // have any size.
    const suitable = sizes.filter(({ min }) =>
      getDrawings(min, stepTheme).some(
        ({ kind, sideCount }) => kind === role && sideCount >= wayCount,
      ),
    );
    const options = suitable.length > 0 ? suitable : sizes;
    const range =
      role === "final"
        ? random.pick(options.slice(0, FINAL_SIZES))
        : random.pick(options, ({ pathWeight }) => pathWeight);
    // When a room does not fit, a smaller one often does.
    const smallestFirst = options.map(({ min }) => min).reverse();
    return {
      role,
      theme: stepTheme,
      wayCount,
      sizes: [pickSize(range, random), ...smallestFirst],
    };
  });

  // The curve is as long as all rooms and hallways together, and leads in one of four
  // directions.
  const direction = random.pick(DIRECTIONS);
  const { dx, dy } = direction;
  const tiles = steps.reduce(
    (sum, { sizes: [{ short, long }] }) => sum + (short + long) / 2 + HALLWAY_TILES,
    0,
  );
  const scale = tiles / curveLength;
  const placed = steps.map((step, i) => {
    const share = i / (isRing ? count : Math.max(1, count - 1));
    const { x, y } = curve[distances.findIndex((other) => other >= share * curveLength - ROUNDING)];
    return {
      ...step,
      target: { x: round(scale * (x * dx - y * dy)), y: round(scale * (x * dy + y * dx)) },
    };
  });
  return { steps: placed, direction };
};

export default planMainPath;
