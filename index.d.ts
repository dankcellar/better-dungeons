/**
 * What is on a tile: 1 wall, 2 room, 3 hallway, 4 door or 5 support column. You cannot
 * walk on walls and columns.
 */
export type Tile = 1 | 2 | 3 | 4 | 5;

/** The names of the tile values. */
export declare const TILES: Readonly<{
  WALL: 1;
  ROOM: 2;
  HALLWAY: 3;
  DOOR: 4;
  COLUMN: 5;
}>;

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
  /** All tiles of the floor, including the doors. Furniture stands on some of them. */
  tiles: Point[];
  /**
   * Everything that stands or lies on the floor, from the bottom to the top. Flat pieces,
   * pools, lava and pits can go on below other pieces and below columns.
   */
  furniture: Furniture[];
}

/** What stands or lies on the floor of a room. */
export type FurnitureType =
  | "chair"
  | "stool"
  | "bench"
  | "throne"
  | "table"
  | "desk"
  | "counter"
  | "workbench"
  | "alchemy table"
  | "lectern"
  | "bed"
  | "bunk bed"
  | "bedroll"
  | "coffin"
  | "sarcophagus"
  | "grave"
  | "urn"
  | "bones"
  | "chest"
  | "gold"
  | "barrel"
  | "crate"
  | "sack"
  | "bookcase"
  | "shelf"
  | "cabinet"
  | "weapon rack"
  | "armor"
  | "mirror"
  | "fireplace"
  | "oven"
  | "cauldron"
  | "campfire"
  | "forge"
  | "anvil"
  | "millstone"
  | "machine"
  | "altar"
  | "statue"
  | "organ"
  | "crystal"
  | "telescope"
  | "portal"
  | "fountain"
  | "well"
  | "pool"
  | "bathtub"
  | "privy"
  | "trough"
  | "boat"
  | "mushroom"
  | "plant"
  | "log"
  | "nest"
  | "rubble"
  | "ore"
  | "hay"
  | "stalagmite"
  | "web"
  | "lava"
  | "pit"
  | "ballista"
  | "barricade"
  | "training dummy"
  | "cage"
  | "torture rack"
  | "cart"
  | "stairs"
  | "hatch"
  | "rug"
  | "dais"
  | "bridge"
  | "rails"
  | "magic circle";

/** The sides of the map. */
export type Facing = "north" | "east" | "south" | "west";

/** A piece of furniture. Its rectangle is a part of the floor of its room. */
export interface Furniture extends Rectangle {
  type: FurnitureType;
  /**
   * Where its front is, for example the foot of a bed or the seat of a throne. To show it
   * with a picture, draw the picture with the front at the bottom, and turn it.
   */
  facing: Facing;
  /** Whether it is in the way. You can walk on rugs, stairs and other flat things. */
  isSolid: boolean;
}

/** All types of furniture. */
export declare const FURNITURE: readonly FurnitureType[];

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
  /** The tiles, read as `grid[y][x]`. */
  grid: Tile[][];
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
