/** @import { Drawing, PlannedRoom, RatedPlace, Step } from "./types.js" */
/** @import Random from "./random.js" */
import { isMatchingTheme } from "./themes.js";

// Kinds of rooms that belong next to each other, see room-kinds.js.
const KIND_PAIRS = [
  ["cells", "guard"],
  ["cells", "workshop"],
  ["dining", "hall"],
  ["dining", "kitchen"],
  ["dining", "store"],
  ["final", "guard"],
  ["final", "hall"],
  ["final", "lair"],
  ["final", "vault"],
  ["gate", "guard"],
  ["gate", "hall"],
  ["gate", "stable"],
  ["gate", "store"],
  ["guard", "living"],
  ["guard", "vault"],
  ["hall", "vault"],
  ["kitchen", "living"],
  ["kitchen", "store"],
  ["lair", "lair"],
  ["lair", "water"],
  ["living", "living"],
  ["living", "shrine"],
  ["living", "study"],
  ["living", "water"],
  ["shrine", "shrine"],
  ["shrine", "study"],
  ["shrine", "tomb"],
  ["shrine", "vault"],
  ["stable", "store"],
  ["store", "workshop"],
  ["study", "vault"],
  ["study", "workshop"],
  ["tomb", "tomb"],
  ["tomb", "vault"],
  ["water", "workshop"],
];

// Kinds of rooms that people walk through, and kinds that belong at the end of a
// way instead.
const WAY_KINDS = ["dining", "guard", "hall", "link"];
const END_KINDS = ["cells", "living", "store", "vault"];

// How much each reason counts. A name only repeats when all other rooms of its size that
// suit the place are on the map, and then far away if possible. A room of another theme
// is only used when the right theme has no suitable room left.
const POINTS = {
  REPEATED_NAME: -1000,
  REPEATED_NAME_NEARBY: -1e6,
  THEME: 300,
  MATCHING_THEME: 50,
  THEME_OF_NEIGHBOR: 40,
  MISSING_SIDE: -40,
  UNUSED_SIDE: -5,
  PAIR: 9,
  WAY_KIND_ON_WAY: 8,
  END_KIND_ON_WAY: -8,
  SAME_KIND_IN_AREA: -4,
  RANDOM: 20,
};

// Two rooms with the same drawing are far apart when there are this many tiles between.
const MIN_COPY_DISTANCE = 40;

/**
 * Tells if two rooms belong next to each other.
 * @param {string | null} a - Kind of a room.
 * @param {string | null} b - Kind of another room.
 * @returns {boolean} True if they do.
 */
export const isPair = (a, b) =>
  KIND_PAIRS.some(
    ([first, second]) => (first === a && second === b) || (first === b && second === a),
  );

/**
 * Lists the rooms that suit the role of a place. The first room is a gate and the last
 * one a final room, and they are never anywhere else. A room with entrances on only one
 * side is a dead end, so it never lies on the way. A link does the opposite, so it is
 * never at the end of a way. Some sizes have no such room, and then others have to do.
 * @param {Drawing[]} drawings
 * @param {Step["role"] | null} role - The role on the main path, or null for a side room.
 * @param {number} wayCount - Number of hallways that lead to the place.
 * @returns {Drawing[]} At least one of the drawings.
 */
export const getSuitableRooms = (drawings, role, wayCount) => {
  const leading = drawings.filter(({ sideCount }) => sideCount >= Math.min(2, wayCount));
  const special = leading.filter(({ kind }) => kind === role);
  const normal = leading.filter(({ kind }) => kind !== "gate" && kind !== "final");
  const ends = normal.filter(({ kind }) => kind !== "link");
  const groups = [special, wayCount > 1 ? normal : ends, normal, drawings];
  return groups.find(({ length }) => length > 0) ?? [];
};

/**
 * Rates how well a room suits a place on the map.
 * @param {Drawing} drawing
 * @param {RatedPlace} place
 * @param {PlannedRoom[]} copies - The rooms on the map that have the same drawing.
 * @param {Random} random
 * @returns {number} Points, higher is better.
 */
export const rateRoom = ({ theme, kind, sideCount }, place, copies, random) => {
  const { role, wayCount, spareCount, neighbors, position, kindCount } = place;
  const isOnWay = role === "way";
  const isNearCopy = copies.some(
    ({ floor }) => Math.hypot(floor.x - position.x, floor.y - position.y) < MIN_COPY_DISTANCE,
  );
  const sameTheme = neighbors.filter((other) => other.theme === theme);
  const pairs = neighbors.filter((other) => isPair(kind, other.kind));
  /** @type {[number, number | boolean][]} */
  const reasons = [
    [POINTS.REPEATED_NAME, copies.length],
    [POINTS.REPEATED_NAME_NEARBY, isNearCopy],
    [POINTS.THEME, theme === place.theme],
    [POINTS.MATCHING_THEME, isMatchingTheme(theme, place.theme)],
    [POINTS.THEME_OF_NEIGHBOR, sameTheme.length],
    // Every hallway should have its own side of the room, without closed entrances on
    // the other sides.
    [POINTS.MISSING_SIDE, Math.max(0, wayCount + spareCount - sideCount)],
    [POINTS.UNUSED_SIDE, Math.max(0, sideCount - wayCount - spareCount)],
    [POINTS.PAIR, pairs.length],
    [POINTS.WAY_KIND_ON_WAY, isOnWay && WAY_KINDS.includes(kind ?? "")],
    [POINTS.END_KIND_ON_WAY, isOnWay && END_KINDS.includes(kind ?? "")],
    [POINTS.SAME_KIND_IN_AREA, kindCount],
    [POINTS.RANDOM, random.next()],
  ];
  return reasons.reduce((total, [points, count]) => total + points * Number(count), 0);
};
