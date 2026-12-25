import { getMatchingThemes } from "./themes.js";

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

// Kinds that only suit the first and the last room of a map.
const SPECIAL_KINDS = ["gate", "final"];

// How much each reason counts. A name only repeats when all other rooms of its size that
// suit the place are on the map, and then far away if possible. A dead end does not suit
// the middle of the way. The first room is a gate and the last one a final room, even
// when it has another theme. They are never used anywhere else, unless there is no other
// room of the size. A room of another theme is only used when the right theme has no
// suitable room left.
const POINTS = {
  REPEATED_NAME: -1000,
  REPEATED_NAME_NEARBY: -1e6,
  SPECIAL_PLACE: 350,
  SPECIAL_KIND_ELSEWHERE: -1e9,
  THEME: 300,
  MATCHING_THEME: 50,
  THEME_OF_NEIGHBOR: 40,
  DEAD_END_ON_WAY: -1500,
  MISSING_SIDE: -10,
  UNUSED_SIDE: -5,
  PAIR: 9,
  WAY_KIND_ON_WAY: 8,
  END_KIND_ON_WAY: -8,
  LINK_AT_END: -12,
  SAME_KIND_IN_AREA: -4,
  RANDOM: 20,
};

/**
 * Tells if two rooms belong next to each other.
 * @param {string | null} a - Kind of a room.
 * @param {string | null} b - Kind of another room.
 * @returns {boolean} True if they do.
 */
export const isPair = (a, b) =>
  KIND_PAIRS.some(
    ([first, second]) =>
      (first === a && second === b) || (first === b && second === a),
  );

/**
 * Tells if a room can be a side room. It cannot be the first or the last room of a
 * map, and it does not have to lead anywhere.
 * @param {{kind: string | null}} room - A room.
 * @returns {boolean} True if it can.
 */
export const isSideRoom = ({ kind }) =>
  !SPECIAL_KINDS.includes(kind) && kind !== "link";

/**
 * Rates how well a room suits a place on the map.
 * @param {{theme: string, kind: string | null, layouts: Array<Object>}} room - A
 *   room from getPremadeRooms().
 * @param {Object} place - The place.
 * @param {string} place.theme - Theme of the area.
 * @param {string | null} place.role - "gate" for the first room of the map, "final"
 *   for the last one, "way" for the main path in between, or null.
 * @param {number} place.wayCount - Number of hallways that lead to the room.
 * @param {Array<{theme: string, kind: string | null}>} place.neighbors - The rooms they
 *   come from.
 * @param {Array<{kind: string | null}>} place.areaRooms - All rooms of the area so
 *   far.
 * @param {number} useCount - How often the room is on the map.
 * @param {function(): number} random - Returns a number from 0 to 1, without 1.
 * @param {boolean} [isNearCopy] - True if the same room is already close to the place.
 * @returns {number} Points, higher is better.
 */
export const rateRoom = (room, place, useCount, random, isNearCopy = false) => {
  const { kind } = room;
  const isSpecial = SPECIAL_KINDS.includes(kind);
  const isOnWay = place.role === "way";
  const isAtEnd = place.wayCount < 2;
  // Every hallway should have its own side of the room, without closed entrances on
  // the other sides.
  const sides = new Set(room.layouts[0].entrances.map(({ dx, dy }) => 2 * dx + dy));
  const missingSides = Math.max(0, place.wayCount - sides.size);
  const unusedSides = Math.max(0, sides.size - place.wayCount);
  const sameTheme = place.neighbors.filter((other) => other.theme === room.theme);
  const pairs = place.neighbors.filter((other) => isPair(kind, other.kind));
  const sameKind = place.areaRooms.filter((other) => other.kind === kind);
  const reasons = [
    [POINTS.REPEATED_NAME, useCount],
    [POINTS.REPEATED_NAME_NEARBY, isNearCopy],
    [POINTS.THEME, room.theme === place.theme],
    [POINTS.MATCHING_THEME, getMatchingThemes(place.theme).includes(room.theme)],
    [POINTS.THEME_OF_NEIGHBOR, sameTheme.length],
    [POINTS.SPECIAL_PLACE, isSpecial && kind === place.role],
    [POINTS.SPECIAL_KIND_ELSEWHERE, isSpecial && kind !== place.role],
    [POINTS.DEAD_END_ON_WAY, isOnWay && sides.size < 2],
    [POINTS.MISSING_SIDE, missingSides],
    [POINTS.UNUSED_SIDE, unusedSides],
    [POINTS.PAIR, pairs.length],
    [POINTS.WAY_KIND_ON_WAY, isOnWay && WAY_KINDS.includes(kind)],
    [POINTS.END_KIND_ON_WAY, isOnWay && END_KINDS.includes(kind)],
    [POINTS.LINK_AT_END, isAtEnd && kind === "link"],
    [POINTS.SAME_KIND_IN_AREA, sameKind.length],
    [POINTS.RANDOM, random()],
  ];
  return reasons.reduce((total, [points, count]) => total + points * count, 0);
};
