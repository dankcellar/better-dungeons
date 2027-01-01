/**
 * Everything that can be on a tile. The first values say what the ground is: `ROOM`,
 * `HALLWAY` and `DOOR` are floor that you can walk on. The values from 101 on are furniture.
 */
export declare const TILES: Readonly<{
  WALL: 1;
  ROOM: 2;
  HALLWAY: 3;
  DOOR: 4;
  /** A support column. It stands on the floor, but it is solid like a wall. */
  COLUMN: 5;
  // There is no floor in these.
  POOL: 6;
  LAVA: 7;
  PIT: 8;
  // To sit and work at.
  CHAIR: 101;
  STOOL: 102;
  BENCH: 103;
  THRONE: 104;
  TABLE: 105;
  DESK: 106;
  COUNTER: 107;
  WORKBENCH: 108;
  ALCHEMY_TABLE: 109;
  LECTERN: 110;
  // Beds and graves.
  BED: 201;
  BUNK_BED: 202;
  BEDROLL: 203;
  COFFIN: 204;
  SARCOPHAGUS: 205;
  GRAVE: 206;
  URN: 207;
  BONES: 208;
  // To keep things in.
  CHEST: 301;
  GOLD: 302;
  BARREL: 303;
  CRATE: 304;
  SACK: 305;
  BOOKCASE: 306;
  SHELF: 307;
  CABINET: 308;
  WEAPON_RACK: 309;
  ARMOR: 310;
  MIRROR: 311;
  // With fire, to cook and to forge.
  FIREPLACE: 401;
  OVEN: 402;
  CAULDRON: 403;
  CAMPFIRE: 404;
  FORGE: 405;
  ANVIL: 406;
  MILLSTONE: 407;
  MACHINE: 408;
  // Grand things.
  ALTAR: 501;
  STATUE: 502;
  ORGAN: 503;
  CRYSTAL: 504;
  TELESCOPE: 505;
  PORTAL: 506;
  // With water.
  FOUNTAIN: 601;
  WELL: 602;
  BATHTUB: 603;
  PRIVY: 604;
  TROUGH: 605;
  BOAT: 606;
  // In caves and dens.
  MUSHROOM: 701;
  PLANT: 702;
  LOG: 703;
  NEST: 704;
  RUBBLE: 705;
  ORE: 706;
  HAY: 707;
  STALAGMITE: 708;
  WEB: 709;
  // To fight and to lock up.
  BALLISTA: 801;
  BARRICADE: 802;
  TRAINING_DUMMY: 803;
  CAGE: 804;
  TORTURE_RACK: 805;
  CART: 806;
  // To walk on.
  STAIRS: 901;
  HATCH: 902;
  RUG: 903;
  DAIS: 904;
  BRIDGE: 905;
  RAILS: 906;
  MAGIC_CIRCLE: 907;
}>;

/** A value of TILES. */
export type Tile = (typeof TILES)[keyof typeof TILES];

/** The style of the pre-made rooms. */
export type Theme =
  "castle" | "garrison" | "crypt" | "temple" | "arcane" | "depths" | "wilds" | "rogues";

/** All themes. */
export declare const THEMES: readonly Theme[];

/**
 * The way a dungeon leads:
 * - `path`: from a start to an end, with rooms on the side. There is only one way.
 * - `loops`: the same, but some hallways lead around, so there is more than one way.
 * - `ring`: all the way round and back to the start, with the end halfway.
 */
export type Layout = "path" | "loops" | "ring";

/** All layouts. */
export declare const LAYOUTS: readonly Layout[];

export interface DungeonOptions {
  /** Number of rooms, from 1 to 1000. Loops need 4 and a ring needs 3. The default is 20. */
  rooms?: number;
  /**
   * The shortest side that a room can have, from 5 to 100 tiles. Pre-made rooms allow 13
   * at most. The default is 5.
   */
  minRoomSize?: number;
  /**
   * The longest side that a room can have, from 5 to 100 tiles. Pre-made rooms have sides
   * of 5, 8, 13 and 21 tiles. The default is 21, or minRoomSize when that is higher.
   */
  maxRoomSize?: number;
  /**
   * The style of all rooms. `mixed` has areas with different themes, and `plain` has
   * simple rooms without names, doors and columns. The default is `mixed`.
   */
  theme?: Theme | "mixed" | "plain";
  /** The way the dungeon leads. The default is `path`. */
  layout?: Layout;
  /**
   * The same options and seed always give the same dungeon. The default is a random
   * seed, which is in the options of the dungeon.
   */
  seed?: string | number;
}

/** A place in the grid. */
export interface Point {
  x: number;
  y: number;
}

/** A part of the grid. */
export interface Rectangle extends Point {
  width: number;
  height: number;
}

/** A room. Its rectangle is the floor without the outer wall. */
export interface Room extends Rectangle {
  /** The name of a pre-made room, or null for a plain one. */
  name: string | null;
  theme: Theme | "plain";
  /** What a pre-made room is for, for example `kitchen`, or null. */
  kind: string | null;
  /** The free tile closest to the middle. Nothing on it is in the way. */
  center: Point;
  /** All tiles of the room without its walls. Columns and furniture stand on some of them. */
  tiles: Point[];
  /**
   * Everything that stands or lies on the floor, from the bottom to the top. Flat pieces,
   * pools, lava and pits can go on below other pieces and below columns.
   */
  furniture: Furniture[];
}

/** The sides of the map. */
export type Facing = "north" | "east" | "south" | "west";

/** A piece of furniture. Its rectangle is a part of the floor of its room. */
export interface Furniture extends Rectangle {
  /** What it is, such as `TILES.CHEST`. */
  type: Tile;
  /**
   * Where its front is, for example the foot of a bed or the seat of a throne. To show it
   * with a picture, draw the picture with the front at the bottom, and turn it.
   */
  facing: Facing;
  /** Whether it lies flat on the floor, such as a rug, stairs or a bridge. */
  isFlat: boolean;
}

/** A hallway, or a doorway between two rooms that share a wall. */
export interface Hallway {
  /** Indexes of the rooms that it leads to. */
  rooms: number[];
  /** All tiles, including the openings in the walls of the rooms. */
  tiles: Point[];
}

export interface Dungeon {
  /** All options with their values. They create the same dungeon again. */
  options: Required<DungeonOptions>;
  /** Size of the grid. */
  width: number;
  height: number;
  /**
   * Everything that is on a tile, from the bottom to the top, read as `grid[y][x]`. A tile
   * with a chest is `[TILES.ROOM, TILES.CHEST]`.
   */
  grid: Tile[][][];
  /** For every tile the index of its room, or -1. Read as `roomIndexes[y][x]`. */
  roomIndexes: number[][];
  rooms: Room[];
  hallways: Hallway[];
  /**
   * Indexes of the rooms on the main path, from the start to the end. In a ring the
   * path goes on from the end, and its last room leads back to the start.
   */
  mainPath: number[];
  /** Index of the first room. */
  start: number;
  /**
   * Index of the final room. In a step of createDungeonSteps() without a final room, it is
   * the last room of the main path so far.
   */
  end: number;
}

/**
 * Creates a dungeon.
 * @throws {TypeError | RangeError} When an option is not valid.
 */
export declare function createDungeon(options?: DungeonOptions): Dungeon;

/**
 * Creates a dungeon room by room, for example to animate it. Every step is a dungeon of
 * its own, and the last one is finished.
 * @throws {TypeError | RangeError} When an option is not valid.
 */
export declare function createDungeonSteps(
  options?: DungeonOptions,
): Generator<Dungeon, void, void>;
