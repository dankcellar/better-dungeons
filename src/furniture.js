/** @import { Facing, Furniture, FurnitureType, Point, Rectangle } from "../index.js" */
/** @import { Direction, Drawing } from "./types.js" */
import { DIRECTIONS, getFront, getMiddle, getTiles } from "./rectangles.js";

/**
 * How a piece of furniture is read from a drawing, and which way it faces:
 * - `isSingle`: every tile is a piece of its own. Otherwise, a rectangle of tiles is one.
 * - `isLong`: the front is a short side, as the foot of a bed. Otherwise it is a long one.
 * - `isOpen`: the front can be any side, as of a bridge or a dais.
 * - `isFlat`: it lies on the floor, so you can walk on it and other pieces can stand on it.
 * - `isWay`: it leads over or along something, so it does not go on below a pool or a pit.
 * - `isTrack`: it is a line that can turn and cross itself.
 * - `isDeep`: it lies in the floor, so it goes on below boats and around columns.
 * - `partners`: it faces one of these symbols next to it, as a chair a table.
 * @typedef {object} Kind
 * @property {FurnitureType} type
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
  // To sit and work at.
  c: { type: "chair", isSingle: true, partners: "td-wyLAOn" },
  s: { type: "stool", isSingle: true, partners: "td-wyLA" },
  b: { type: "bench", partners: "t" },
  T: { type: "throne" },
  t: { type: "table" },
  d: { type: "desk", partners: "cs" },
  "-": { type: "counter" },
  w: { type: "workbench" },
  y: { type: "alchemy table" },
  L: { type: "lectern", isSingle: true },
  // Beds and graves.
  B: { type: "bed", isLong: true },
  K: { type: "bunk bed", isLong: true },
  r: { type: "bedroll", isLong: true },
  f: { type: "coffin", isLong: true },
  S: { type: "sarcophagus", isLong: true },
  G: { type: "grave", isLong: true },
  u: { type: "urn", isSingle: true },
  x: { type: "bones" },
  // To keep things in.
  C: { type: "chest" },
  $: { type: "gold" },
  l: { type: "barrel", isSingle: true },
  q: { type: "crate", isSingle: true },
  z: { type: "sack", isSingle: true },
  k: { type: "bookcase" },
  h: { type: "shelf" },
  v: { type: "cabinet" },
  W: { type: "weapon rack" },
  a: { type: "armor", isSingle: true },
  O: { type: "mirror" },
  // With fire, to cook and to forge.
  F: { type: "fireplace" },
  E: { type: "oven" },
  p: { type: "cauldron" },
  "*": { type: "campfire" },
  H: { type: "forge" },
  J: { type: "anvil", isSingle: true },
  M: { type: "millstone" },
  m: { type: "machine" },
  // Grand things.
  A: { type: "altar" },
  I: { type: "statue" },
  R: { type: "organ" },
  D: { type: "crystal" },
  ">": { type: "telescope" },
  n: { type: "portal" },
  // With water.
  "@": { type: "fountain" },
  Q: { type: "well" },
  "~": { type: "pool", isDeep: true },
  N: { type: "bathtub", isLong: true },
  P: { type: "privy", isSingle: true },
  j: { type: "trough" },
  U: { type: "boat", isLong: true },
  // In caves and dens.
  "!": { type: "mushroom" },
  "?": { type: "plant" },
  "[": { type: "log", isLong: true },
  e: { type: "nest" },
  ",": { type: "rubble" },
  "<": { type: "ore" },
  ";": { type: "hay" },
  i: { type: "stalagmite" },
  "&": { type: "web" },
  "%": { type: "lava", isDeep: true },
  V: { type: "pit", isDeep: true },
  // To fight and to lock up.
  "}": { type: "ballista" },
  "/": { type: "barricade" },
  Y: { type: "training dummy", isSingle: true },
  X: { type: "cage" },
  Z: { type: "torture rack", isLong: true },
  g: { type: "cart", isLong: true },
  // To walk on.
  "^": { type: "stairs", isFlat: true, isWay: true },
  ":": { type: "hatch", isFlat: true },
  "=": { type: "rug", isFlat: true },
  _: { type: "dais", isOpen: true, isFlat: true },
  "]": { type: "bridge", isOpen: true, isFlat: true, isWay: true, partners: ".+^=_(" },
  "|": { type: "rails", isFlat: true, isTrack: true },
  "(": { type: "magic circle", isFlat: true },
};

/** All types of furniture. */
export const FURNITURE = Object.freeze(Object.values(KINDS).map(({ type }) => type));

// What people look at when they do not sit at a table, the most important first.
/** @type {FurnitureType[]} */
const SIGHTS = ["throne", "altar", "lectern", "organ", "cage", "statue", "campfire", "fireplace"];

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
      isSolid: !piece.kind.isFlat,
    }))
    .sort((a, b) => Number(a.isSolid) - Number(b.isSolid));
  knownFurniture.set(drawing, furniture);
  return furniture;
};
