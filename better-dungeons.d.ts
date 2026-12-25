/** Tile value: 0 open cave (generation steps only), 1 wall, 2 room, 3 hallway. */
export type Tile = 0 | 1 | 2 | 3;

export interface Point {
  x: number;
  y: number;
}

/**
 * A door on the edge between a room and what lies next to it. With doors, the
 * rest of every room border counts as a wall.
 */
export interface Door {
  /** Index of the room the door belongs to. */
  room: number;
  /** Index of the room on the other side, or -1 for a hallway. */
  otherRoom: number;
  /** The one or two tiles of the room at the door. */
  inside: Point[];
  /** The tiles on the other side: outside[i] is right next to inside[i]. */
  outside: Point[];
}

export interface DungeonOptions {
  /**
   * Adds doors where hallways enter rooms. Off by default, but turned on by
   * interiors.
   */
  doors?: boolean;
  /**
   * Gives most rooms a pre-made interior, such as side rooms, pillars or cut
   * corners. Off by default. Cannot be combined with doors: false.
   */
  interiors?: boolean;
}

export interface Dungeon {
  seed: unknown;
  gridWidth: number;
  gridLength: number;
  percentWalls: number;
  minRoomWidth: number;
  minRoomLength: number;
  /** Every option with its value. */
  options: Required<DungeonOptions>;
  /** Tiles, read as grid[y][x]. */
  grid: Tile[][];
  /** Tiles of each room. */
  rooms: Point[][];
  /** Same shape as grid: the index into rooms, or -1 outside rooms. */
  roomIndexes: number[][];
  /** The tile closest to the middle of each room, always inside the room. */
  roomCenters: Point[];
  /** Indexes of the rooms that can be reached from each other. */
  connectedRooms: number[];
  /**
   * Tiles of each hallway, including the ones that cross a room. With interiors,
   * tiles that became solid are left out, so a path can have gaps.
   */
  paths: Point[][];
  /** Doors between rooms and hallways or other rooms. Empty without the doors option. */
  doors: Door[];
}

/**
 * Creates a dungeon.
 * @param gridWidth - Whole number of tiles, 0 or more.
 * @param gridLength - Whole number of tiles, 0 or more.
 * @param percentWalls - Chance for a tile to start as a wall, from 0 to 1.
 * @param minRoomWidth - Smallest room width, 0 or more.
 * @param minRoomLength - Smallest room length, 0 or more.
 * @param seed - The same arguments and seed always give the same dungeon.
 * @param options - Optional features, all off by default.
 * @throws {TypeError|RangeError} When a numeric argument is missing or out of
 *   range, or an option is invalid.
 */
export default function createDungeon(
  gridWidth: number,
  gridLength: number,
  percentWalls: number,
  minRoomWidth: number,
  minRoomLength: number,
  seed?: string | number,
  options?: DungeonOptions,
): Dungeon;

/**
 * Creates a dungeon one step at a time. Takes the same arguments as
 * createDungeon. Every step yields the same Dungeon object, and the finished
 * dungeon is the generator's return value.
 */
export function createDungeonSteps(
  gridWidth: number,
  gridLength: number,
  percentWalls: number,
  minRoomWidth: number,
  minRoomLength: number,
  seed?: string | number,
  options?: DungeonOptions,
): Generator<Dungeon, Dungeon, void>;
