/** @import { Facing, Furniture, Point, Rectangle, Tile } from "../index.js" */
/** @import { Direction, Drawing } from "./types.js" */
import { DIRECTIONS, getFront, getMiddle, getTiles } from "./rectangles.js";
import { TILES } from "./tiles.js";

/**
 * How a piece of furniture is read from a drawing, and which way it faces:
 * - `isSingle`: every tile is a piece of its own. Otherwise, a rectangle of tiles is one.
 * - `isLong`: the front is a short side, as the foot of a bed. Otherwise it is a long one.
 * - `isOpen`: the front can be any side, as of a bridge or a dais.
 * - `isFlat`: it lies on the floor, so you can walk on it and other pieces can stand on it.
 * - `isWay`: it leads over or along something, so it does not go on below a pool or a pit.
 * - `isTrack`: it is a line that can turn and cross itself.
 * - `isDeep`: it takes the place of the floor, and goes on below boats and around columns.
 * - `partners`: it faces one of these symbols next to it, as a chair a table.
 * @typedef {object} Kind
 * @property {Tile} type
 * @property {boolean} [isSingle]
 * @property {boolean} [isLong]
 * @property {boolean} [isOpen]
 * @property {boolean} [isFlat]
 * @property {boolean} [isWay]
 * @property {boolean} [isTrack]
 * @property {boolean} [isDeep]
 * @property {string} [partners]
 */

/** @type {Record<string, Kind>} */
const KINDS = {
  // Instead of the floor.
  "~": { type: TILES.POOL, isDeep: true },
  "%": { type: TILES.LAVA, isDeep: true },
  V: { type: TILES.PIT, isDeep: true },
  // To sit and work at.
  c: { type: TILES.CHAIR, isSingle: true, partners: "td-wyLAOn" },
  s: { type: TILES.STOOL, isSingle: true, partners: "td-wyLA" },
  b: { type: TILES.BENCH, partners: "t" },
  T: { type: TILES.THRONE },
  t: { type: TILES.TABLE },
  d: { type: TILES.DESK, partners: "cs" },
  "-": { type: TILES.COUNTER },
  w: { type: TILES.WORKBENCH },
  y: { type: TILES.ALCHEMY_TABLE },
  L: { type: TILES.LECTERN, isSingle: true },
  // Beds and graves.
  B: { type: TILES.BED, isLong: true },
  K: { type: TILES.BUNK_BED, isLong: true },
  r: { type: TILES.BEDROLL, isLong: true },
  f: { type: TILES.COFFIN, isLong: true },
  S: { type: TILES.SARCOPHAGUS, isLong: true },
  G: { type: TILES.GRAVE, isLong: true },
  u: { type: TILES.URN, isSingle: true },
  x: { type: TILES.BONES },
  // To keep things in.
  C: { type: TILES.CHEST },
  $: { type: TILES.GOLD },
  l: { type: TILES.BARREL, isSingle: true },
  q: { type: TILES.CRATE, isSingle: true },
  z: { type: TILES.SACK, isSingle: true },
  k: { type: TILES.BOOKCASE },
  h: { type: TILES.SHELF },
  v: { type: TILES.CABINET },
  W: { type: TILES.WEAPON_RACK },
  a: { type: TILES.ARMOR, isSingle: true },
  O: { type: TILES.MIRROR },
  // With fire, to cook and to forge.
  F: { type: TILES.FIREPLACE },
  E: { type: TILES.OVEN },
  p: { type: TILES.CAULDRON },
  "*": { type: TILES.CAMPFIRE },
  H: { type: TILES.FORGE },
  J: { type: TILES.ANVIL, isSingle: true },
  M: { type: TILES.MILLSTONE },
  m: { type: TILES.MACHINE },
  // Grand things.
  A: { type: TILES.ALTAR },
  I: { type: TILES.STATUE },
  R: { type: TILES.ORGAN },
  D: { type: TILES.CRYSTAL },
  ">": { type: TILES.TELESCOPE },
  n: { type: TILES.PORTAL },
  // With water.
  "@": { type: TILES.FOUNTAIN },
  Q: { type: TILES.WELL },
  N: { type: TILES.BATHTUB, isLong: true },
  P: { type: TILES.PRIVY, isSingle: true },
  j: { type: TILES.TROUGH },
  U: { type: TILES.BOAT, isLong: true },
  // In caves and dens.
  "!": { type: TILES.MUSHROOM },
  "?": { type: TILES.PLANT },
  "[": { type: TILES.LOG, isLong: true },
  e: { type: TILES.NEST },
  ",": { type: TILES.RUBBLE },
  "<": { type: TILES.ORE },
  ";": { type: TILES.HAY },
  i: { type: TILES.STALAGMITE },
  "&": { type: TILES.WEB },
  // To fight and to lock up.
  "}": { type: TILES.BALLISTA },
  "/": { type: TILES.BARRICADE },
  Y: { type: TILES.TRAINING_DUMMY, isSingle: true },
  X: { type: TILES.CAGE },
  Z: { type: TILES.TORTURE_RACK, isLong: true },
  g: { type: TILES.CART, isLong: true },
  // To walk on.
  "^": { type: TILES.STAIRS, isFlat: true, isWay: true },
  ":": { type: TILES.HATCH, isFlat: true },
  "=": { type: TILES.RUG, isFlat: true },
  _: { type: TILES.DAIS, isOpen: true, isFlat: true },
  "]": { type: TILES.BRIDGE, isOpen: true, isFlat: true, isWay: true, partners: ".+^=_(" },
  "|": { type: TILES.RAILS, isFlat: true, isTrack: true },
  "(": { type: TILES.MAGIC_CIRCLE, isFlat: true },
};

/** Furniture that takes the place of the floor. */
export const DEEP_TILES = Object.values(KINDS)
  .filter(({ isDeep }) => isDeep)
  .map(({ type }) => type);

// What people look at when they do not sit at a table, the most important first.
const SIGHTS = [
  TILES.THRONE,
  TILES.ALTAR,
  TILES.LECTERN,
  TILES.ORGAN,
  TILES.CAGE,
  TILES.STATUE,
  TILES.CAMPFIRE,
  TILES.FIREPLACE,
];

/** @type {(Direction & {facing: Facing})[]} */
const FACINGS = DIRECTIONS.map(({ dx, dy }) => ({
  dx,
  dy,
  facing: dx === 0 ? (dy < 0 ? "north" : "south") : dx < 0 ? "west" : "east",
}));

/** @typedef {Rectangle & {kind: Kind}} Piece - Counted from the first tile of the drawing. */

/**
 * Finds the rectangle that a piece of furniture takes up.
 * @param {string[]} rows
 * @param {Point} start - Its first tile.
 * @param {(x: number, y: number) => boolean} isFree - Whether no other piece has a tile.
 * @returns {Rectangle}
 */
const findShape = (rows, { x, y }, isFree) => {
  const symbol = rows[y][x];
  const { isSingle, isFlat, isWay } = KINDS[symbol];
  if (isSingle) {
    return { x, y, width: 1, height: 1 };
  }
  const isVisible = (/** @type {number} */ column, /** @type {number} */ row) =>
    rows[row]?.[column] === symbol && isFree(column, row);
  // A rug goes on below a table or a column, so only its corners have to be visible.
  const isPart = (/** @type {number} */ column, /** @type {number} */ row) => {
    const other = KINDS[rows[row]?.[column]];
    const isCovered = other
      ? !other.isFlat && !(isWay && other.isDeep)
      : rows[row]?.[column] === "o";
    return isVisible(column, row) || Boolean(isFlat && isCovered);
  };

  // Follows the first row or the first column, and then adds more of the same length.
  const follow = (/** @type {boolean} */ isRow) => {
    const test = (/** @type {typeof isPart} */ isOne, /** @type {number} */ i, line = 0) =>
      isRow ? isOne(x + i, y + line) : isOne(x + line, y + i);
    let length = 1;
    for (let i = 1; test(isPart, i); i += 1) {
      length = test(isVisible, i) ? i + 1 : length;
    }
    // Where an area gets wider, a new piece begins. So both ends of a ring look the same.
    const isWhole = (/** @type {number} */ line) =>
      Array.from({ length }, (_, i) => i).every((i) => test(isPart, i, line)) &&
      (isFlat || !(test(isVisible, -1, line) || test(isVisible, length, line)));
    let depth = 1;
    for (let line = 1; isWhole(line); line += 1) {
      const isCorner = test(isVisible, 0, line) && test(isVisible, length - 1, line);
      depth = isCorner ? line + 1 : depth;
    }
    return { x, y, width: isRow ? length : depth, height: isRow ? depth : length };
  };
  const shape = follow(true);
  if (!isFlat) {
    return shape;
  }
  // Two rugs with a bench between them look like a single one in that direction.
  const other = follow(false);
  return other.width * other.height > shape.width * shape.height ? other : shape;
};

/**
 * Finds the straight part of a track that a tile belongs to. Parts that meet share a tile.
 * @param {string[]} rows
 * @param {Point} start - Its first tile that is not a part of another one.
 * @returns {Rectangle}
 */
const findTrack = (rows, { x, y }) => {
  // Counts the tiles to the last one of the track, or to the next one.
  const follow = (/** @type {number} */ dx, /** @type {number} */ dy, isNext = false) => {
    let last = 0;
    for (let i = 1; !(isNext && last > 0); i += 1) {
      const other = KINDS[rows[y + i * dy]?.[x + i * dx]];
      if (other?.isTrack) {
        last = i;
      } else if (!other || other.isFlat) {
        // It goes on below a cart, but not below a rug.
        break;
      }
    }
    return last;
  };
  const left = follow(-1, 0, true);
  const right = follow(1, 0);
  if (left + right > 0) {
    return { x: x - left, y, width: left + 1 + right, height: 1 };
  }
  const up = follow(0, -1, true);
  return { x, y: y - up, width: 1, height: up + 1 + follow(0, 1) };
};

/**
 * Finds the pieces of furniture in a drawing.
 * @param {string[]} rows
 * @returns {Piece[]}
 */
const findPieces = (rows) => {
  /** @type {Piece[]} */
  const pieces = [];
  const found = new Set();
  const isFree = (/** @type {number} */ x, /** @type {number} */ y) => !found.has(`${x},${y}`);
  rows.forEach((row, y) => {
    [...row].forEach((symbol, x) => {
      const kind = KINDS[symbol];
      if (!kind || !isFree(x, y)) {
        return;
      }
      const shape = kind.isTrack ? findTrack(rows, { x, y }) : findShape(rows, { x, y }, isFree);
      getTiles(shape)
        .filter((tile) => rows[tile.y][tile.x] === symbol)
        .forEach((tile) => found.add(`${tile.x},${tile.y}`));
      pieces.push({ ...shape, kind });
    });
  });
  return pieces;
};

/**
 * Finds the water below columns and furniture that stand in a pool, and the same for pits
 * and everything else that is deep.
 * @param {Piece[]} pieces
 * @param {string[]} rows
 * @returns {Piece[]}
 */
const findGrounds = (pieces, rows) => {
  const columns = rows.flatMap((row, y) =>
    [...row].flatMap((symbol, x) => (symbol === "o" ? [{ x, y, width: 1, height: 1 }] : [])),
  );
  return [...columns, ...pieces.filter(({ kind }) => !kind.isFlat && !kind.isDeep)].flatMap(
    (place) => {
      const sides = DIRECTIONS.map((direction) =>
        getTiles(getFront({ ...place, ...direction }, 1)).map(({ x, y }) => rows[y]?.[x]),
      );
      const isBoat = rows[place.y][place.x] === "U";
      const ground = sides.flat().find((symbol) => {
        // Boats and bridges are on the water, too.
        const [isNorth, isSouth, isWest, isEast] = sides.map(
          (side) =>
            side.filter((other) => other === symbol || other === "U" || other === "]").length >=
            side.length / 2,
        );
        return KINDS[symbol]?.isDeep && (isBoat || (isNorth && isSouth) || (isWest && isEast));
      });
      return ground ? [{ ...place, kind: KINDS[ground] }] : [];
    },
  );
};

/**
 * Finds out which way a piece faces: a chair to its table, a bed away from the wall at its
 * head, and a throne towards the entrances.
 * @param {Piece} piece
 * @param {Piece[]} pieces - All pieces of the room.
 * @param {Drawing} drawing
 * @returns {Facing}
 */
const getFacing = (piece, pieces, { rows, entrances }) => {
  const { width, height, kind } = piece;
  const isWide = width > height;
  const middle = getMiddle(piece);
  const getShare = (/** @type {Rectangle} */ strip, /** @type {string} */ symbols) => {
    const tiles = getTiles(strip);
    return tiles.filter(({ x, y }) => symbols.includes(rows[y]?.[x])).length / tiles.length;
  };
  // Where people look from here, or where they come from.
  const sights = kind.partners
    ? SIGHTS.map((type) => pieces.filter((other) => other.kind.type === type)).find(
        ({ length }) => length > 0,
      )
    : entrances.map((entrance) => ({ ...entrance, x: entrance.x + 1, y: entrance.y + 1 }));

  const ratings = FACINGS.filter(
    ({ dx }) => width === height || kind.isOpen || (dx === 0) === (isWide !== Boolean(kind.isLong)),
  ).map(({ dx, dy, facing }) => {
    const ahead = getFront({ ...piece, dx, dy }, 1);
    const behind = getFront({ ...piece, dx: -dx, dy: -dy }, 1);
    const seen = (sights ?? []).filter((sight) => {
      const { x, y } = getMiddle(sight);
      return (x - middle.x) * dx + (y - middle.y) * dy > 0;
    });
    const rating =
      24 * getShare(ahead, kind.partners ?? "") +
      8 * (getShare(behind, "#") - getShare(ahead, "#")) +
      (5 * seen.length) / Math.max(1, sights?.length ?? 0) +
      2 * getShare(ahead, ".=_]|(") +
      // A throne or a statue looks along a carpet.
      (kind.partners ? 0 : getShare(ahead, "="));
    return { facing, rating };
  });
  return ratings.reduce((best, other) => (other.rating > best.rating ? other : best)).facing;
};

/** @type {WeakMap<Drawing, Furniture[]>} */
const knownFurniture = new WeakMap();

/**
 * Lists the furniture of a room, from the bottom to the top.
 * @param {Drawing} drawing
 * @returns {Furniture[]} The places are counted from the first tile of the floor.
 */
export const getFurniture = (drawing) => {
  const known = knownFurniture.get(drawing);
  if (known) {
    return known;
  }
  const pieces = findPieces(drawing.rows);
  const furniture = [...findGrounds(pieces, drawing.rows), ...pieces]
    .map((piece) => ({
      type: piece.kind.type,
      x: piece.x - 1,
      y: piece.y - 1,
      width: piece.width,
      height: piece.height,
      facing: getFacing(piece, pieces, drawing),
      isFlat: Boolean(piece.kind.isFlat),
    }))
    .sort((a, b) => Number(b.isFlat) - Number(a.isFlat));
  knownFurniture.set(drawing, furniture);
  return furniture;
};
