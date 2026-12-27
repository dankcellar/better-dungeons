/** @import { Drawing, PlannedRoom, Wish } from "./types.js" */
/** @import Random from "./random.js" */
import { getDistance, getMiddle } from "./rectangles.js";

// Themes and kinds of rooms that go well next to each other. Every pair is listed once.
/** @type {Record<string, (string | null)[]>} */
const PAIRS = {
  // Themes, so a map changes step by step, for example from a cave to a crypt to a temple.
  castle: ["garrison", "temple", "arcane"],
  garrison: ["rogues", "depths"],
  crypt: ["temple", "arcane", "depths", "wilds"],
  temple: ["arcane"],
  depths: ["rogues", "wilds"],
  wilds: ["rogues"],
  // Kinds, see README.md.
  cells: ["guard", "workshop"],
  dining: ["hall", "kitchen", "store"],
  final: ["guard", "hall", "lair", "vault"],
  gate: ["guard", "hall", "stable", "store"],
  guard: ["living", "vault"],
  hall: ["vault"],
  kitchen: ["living", "store"],
  lair: ["lair", "water"],
  living: ["living", "shrine", "study", "water"],
  shrine: ["shrine", "study", "tomb", "vault"],
  stable: ["store"],
  store: ["workshop"],
  study: ["vault", "workshop"],
  tomb: ["tomb", "vault"],
  water: ["workshop"],
};

// Kinds of rooms that people walk through, and kinds that belong at the end of a
// way instead. All other kinds suit both.
const WAY_KINDS = ["dining", "guard", "hall", "link"];
const END_KINDS = ["cells", "living", "store", "vault"];

// Two rooms with the same drawing are far apart when there are this many tiles between.
const MIN_COPY_DISTANCE = 40;

/**
 * Tells if two themes or two kinds of rooms go well next to each other.
 * @param {string | null} a
 * @param {string | null} b
 * @returns {boolean}
 */
export const isPair = (a, b) =>
  Boolean(PAIRS[a ?? ""]?.includes(b) || PAIRS[b ?? ""]?.includes(a));

/**
 * Lists the rooms that suit the role of a place. The first room is a gate and the last
 * one a final room, and they are never anywhere else. A room with entrances on only one
 * side is a dead end, so it never lies on the way. A link does the opposite, so it is
 * only used where the way can go on. Some sizes have no such room, and then others have to
 * do.
 * @param {Drawing[]} drawings
 * @param {Wish["role"]} role
 * @param {number} wayCount - Number of hallways that lead to the place.
 * @returns {Drawing[]} At least one of the drawings.
 */
export const getSuitableRooms = (drawings, role, wayCount) => {
  const leading = drawings.filter(({ sideCount }) => sideCount >= Math.min(2, wayCount));
  const special = leading.filter(({ kind }) => kind === role);
  const normal = leading.filter(
    ({ kind }) => kind !== "gate" && kind !== "final" && (kind !== "link" || wayCount > 1),
  );
  return [special, normal].find(({ length }) => length > 0) ?? drawings;
};

/**
 * Rates how well a room suits a place on the map.
 * @param {Drawing} drawing
 * @param {Wish} wish - What suits its place on the map.
 * @param {PlannedRoom[]} copies - The rooms on the map that have the same drawing.
 * @param {number} kindCount - How many rooms of the same kind the area has.
 * @param {Random} random
 * @returns {number} Points, higher is better.
 */
export const rateRoom = ({ theme, kind, sideCount }, wish, copies, kindCount, random) => {
  const { role, wayCount, target, neighbor } = wish;
  const isOnWay = role === "way";
  const isDeadEnd = role === "side" && wayCount === 1;
  const isNearCopy = copies.some(
    ({ floor }) => getDistance(getMiddle(floor), target) < MIN_COPY_DISTANCE,
  );
  // Every hallway should have its own side of the room, without closed entrances on the
  // other sides.
  const unusedSides = sideCount - wayCount;

  // The points for each reason, and how often it counts.
  /** @type {[number, number | boolean][]} */
  const reasons = [
    // A name only repeats when all other rooms of its size that suit the place are on the
    // map, and then far away if possible.
    [-1000, copies.length],
    [-1e6, isNearCopy],
    // A room of another theme is only used when the right theme has no suitable room left.
    [300, theme === wish.theme],
    [50, isPair(theme, wish.theme)],
    [-40, Math.max(0, -unusedSides)],
    [-5, Math.max(0, unusedSides)],
    [9, isPair(kind, neighbor?.drawing.kind ?? null)],
    [8, isOnWay && WAY_KINDS.includes(kind ?? "")],
    [-8, isOnWay && END_KINDS.includes(kind ?? "")],
    // A dead end is worth the way there: a chest, a bed or an altar right across from the
    // only entrance. A hall or a guard post makes no sense there.
    [-100, isDeadEnd && WAY_KINDS.includes(kind ?? "")],
    [-30, isDeadEnd && unusedSides > 0],
    // A link beside the main path often leads nowhere.
    [-50, role === "side" && kind === "link"],
    [-4, kindCount],
    [20, random.next()],
  ];
  return reasons.reduce((total, [points, count]) => total + points * Number(count), 0);
};
