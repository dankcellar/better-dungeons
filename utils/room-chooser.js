// Kinds of rooms that belong next to each other, see room-kinds.js.
const KIND_PAIRS = [
  ["cells", "guard"],
  ["cells", "workshop"],
  ["dining", "hall"],
  ["dining", "kitchen"],
  ["dining", "store"],
  ["final", "guard"],
  ["final", "hall"],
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
  ["kitchen", "water"],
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

// How much each reason counts. A name only repeats when all other rooms of its size
// are on the map, so that counts more than everything else together.
const POINTS = {
  REPEATED_NAME: -1000,
  SPECIAL_PLACE: 150,
  SPECIAL_KIND_ELSEWHERE: -40,
  THEME: 100,
  MISSING_ENTRANCE: -20,
  PAIR: 9,
  WAY_KIND_ON_WAY: 8,
  END_KIND_ON_WAY: -8,
  LINK_AT_END: -12,
  SAME_KIND_IN_AREA: -4,
  RANDOM: 8,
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
 * Tells if a room can be a side room, which is not the first or the last one.
 * @param {{kind: string | null}} room - A room.
 * @returns {boolean} True if it can.
 */
export const isSideRoom = ({ kind }) => !SPECIAL_KINDS.includes(kind);

/**
 * Rates how well a room suits a place on the map.
 * @param {{theme: string, kind: string | null, layouts: Array<Object>}} room - A
 *   room from getPremadeRooms().
 * @param {Object} place - The place.
 * @param {string} place.theme - Theme of the area.
 * @param {string | null} place.role - "gate" for the first room of the map, "final"
 *   for the last one, "way" for the main path in between, or null.
 * @param {number} place.wayCount - Number of hallways that lead to the room.
 * @param {Array<{kind: string | null}>} place.neighbors - The rooms they come from.
 * @param {Array<{kind: string | null}>} place.area - All rooms of the area so far.
 * @param {number} useCount - How often the room is on the map.
 * @param {function(): number} random - Returns a number from 0 to 1, without 1.
 * @returns {number} Points, higher is better.
 */
export const rateRoom = (room, place, useCount, random) => {
  const { kind } = room;
  const isOnWay = place.role === "way";
  const isAtEnd = place.role === null && place.wayCount < 2;
  // Every hallway should have its own side of the room.
  const sides = new Set(room.layouts[0].entrances.map(({ dx, dy }) => 2 * dx + dy));
  const missing = Math.max(0, place.wayCount - sides.size);
  const reasons = [
    [POINTS.REPEATED_NAME, useCount],
    [POINTS.THEME, room.theme === place.theme],
    [POINTS.SPECIAL_PLACE, !isSideRoom(room) && kind === place.role],
    [POINTS.SPECIAL_KIND_ELSEWHERE, !isSideRoom(room) && kind !== place.role],
    [POINTS.MISSING_ENTRANCE, missing],
    [POINTS.PAIR, place.neighbors.filter((other) => isPair(kind, other.kind)).length],
    [POINTS.WAY_KIND_ON_WAY, isOnWay && WAY_KINDS.includes(kind)],
    [POINTS.END_KIND_ON_WAY, isOnWay && END_KINDS.includes(kind)],
    [POINTS.LINK_AT_END, isAtEnd && kind === "link"],
    [POINTS.SAME_KIND_IN_AREA, place.area.filter((other) => other.kind === kind).length],
    [POINTS.RANDOM, random()],
  ];
  return reasons.reduce((total, [points, count]) => total + points * count, 0);
};
