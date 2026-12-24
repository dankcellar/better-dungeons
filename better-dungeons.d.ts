/** Tile value: 0 open cave (generation steps only), 1 wall, 2 room, 3 hallway. */
export type Tile = 0 | 1 | 2 | 3;

export interface Point {
  x: number;
  y: number;
}

export interface Dungeon {
  seed: unknown;
  gridWidth: number;
  gridLength: number;
  percentWalls: number;
  minRoomWidth: number;
  minRoomLength: number;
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
  /** Tiles of each hallway, including the ones that cross a room. */
  paths: Point[][];
}

/**
 * Creates a dungeon.
 * @param gridWidth - Whole number of tiles, 0 or more.
 * @param gridLength - Whole number of tiles, 0 or more.
 * @param percentWalls - Chance for a tile to start as a wall, from 0 to 1.
 * @param minRoomWidth - Smallest room width, 0 or more.
 * @param minRoomLength - Smallest room length, 0 or more.
 * @param seed - The same arguments and seed always give the same dungeon.
 * @throws {TypeError|RangeError} When a numeric argument is missing or out of range.
 */
export default function createDungeon(
  gridWidth: number,
  gridLength: number,
  percentWalls: number,
  minRoomWidth: number,
  minRoomLength: number,
  seed?: string | number,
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
): Generator<Dungeon, Dungeon, void>;
