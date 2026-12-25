/**
 * Tile value: 0 open cave (generation steps only), 1 wall, 2 room, 3 hallway,
 * 4 door, 5 support column. You cannot walk on 1 and 5. Doors and columns only
 * exist with the premadeRooms option.
 */
export type Tile = 0 | 1 | 2 | 3 | 4 | 5;

export interface Point {
  x: number;
  y: number;
}

/** Theme of a pre-made room. */
export type Theme =
  | "castle"
  | "garrison"
  | "crypt"
  | "temple"
  | "arcane"
  | "depths"
  | "wilds"
  | "rogues";

export interface DungeonOptions {
  /**
   * Fills the cave with named, pre-made rooms that have doors, columns and inner
   * walls, and that lead from a first room to a final one.
   */
  premadeRooms?: boolean;
  /**
   * Gives all pre-made rooms the same theme. By default a map mixes several themes.
   * A theme also turns premadeRooms on, unless that is set to false.
   */
  theme?: Theme | null;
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
  /** Tiles of each room, including its doors but not its columns. */
  rooms: Point[][];
  /** Name of each room, or null when it is not a pre-made room. */
  roomNames: (string | null)[];
  /** Theme of each room, or null when it is not a pre-made room. */
  roomThemes: (Theme | null)[];
  /** Same shape as grid: the index into rooms, or -1 outside rooms. */
  roomIndexes: number[][];
  /** The tile closest to the middle of each room, always inside the room and never a door. */
  roomCenters: Point[];
  /** Indexes of the rooms that can be reached from each other. */
  connectedRooms: number[];
  /**
   * Tiles of each hallway, including the ones that cross a room. With pre-made rooms,
   * the entrance of every side room has an entry as well.
   */
  paths: Point[][];
  /** Indexes of the rooms on the way from the first to the final room. */
  mainPath: number[];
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
