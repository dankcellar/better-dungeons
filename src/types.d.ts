import type { DungeonOptions, Point, Rectangle, Room } from "../index.js";

/** The options with all their values. */
export type Settings = Required<DungeonOptions>;

/** The sides of a floor, without the outer wall. */
export interface Size {
  short: number;
  long: number;
}

/** Similar sizes, and how often there is one on the main path and beside it. */
export interface SizeRange {
  min: Size;
  max: Size;
  pathWeight: number;
  sideWeight: number;
}

/** One of the two is 1 or -1, and the other is 0. */
export interface Direction {
  dx: number;
  dy: number;
}

/** An opening in the outer wall of a room, with the direction out of the room. */
export interface Entrance extends Rectangle, Direction {
  isDoor: boolean;
}

/** A room before it has a place on the map. The width and height are those of its floor. */
export interface Drawing extends Pick<Room, "name" | "theme" | "kind" | "width" | "height"> {
  /** The tiles with the outer wall. */
  rows: string[];
  /** Counted from the first tile of the floor, so the outer wall starts at -1,-1. */
  entrances: Entrance[];
  /** Number of sides with an entrance. */
  sideCount: number;
}

/** An entrance on the map. It is a part of the wall until something leads to it. */
export interface PlannedEntrance extends Entrance {
  /** Index of its room. */
  room: number;
}

/** A room on the map. */
export interface PlannedRoom {
  drawing: Drawing;
  floor: Rectangle;
  entrances: PlannedEntrance[];
  /** The step of the main path where the way to the room starts. */
  step: number;
}

/** A hallway. Without parts it is a doorway between two rooms that share a wall. */
export interface PlannedHallway {
  /** The straight parts. */
  parts: Rectangle[];
  /** The entrances that it leads to. The first two are the ones that it was made for. */
  openings: PlannedEntrance[];
}

/** What a room should be like at its place on the map. */
export interface Wish {
  /** The role on the main path, or `side` beside it. A ring has its final room halfway. */
  role: "gate" | "way" | "final" | "side";
  theme: Room["theme"];
  /** Number of hallways that lead to it. */
  wayCount: number;
  /** Number of sides that should stay free for loops. */
  spareCount: number;
  /** About where the middle of the room should be. */
  target: Point;
  /** The room that it is attached to. Only the first one has none. */
  neighbor?: PlannedRoom;
}

/** A room of the main path before it is drawn. */
export interface Step extends Wish {
  /** The size that it should have, and then others to try when it does not fit. */
  sizes: Size[];
}

/** The way of a hallway. */
export interface Route {
  /** The straight parts. */
  parts: Rectangle[];
  /** Lower is better. */
  cost: number;
}

/** A square in front of an entrance, where a hallway starts or ends. */
export interface Block extends Point, Direction {
  /** The width of the hallway. */
  width: number;
  /** Higher when the square is not in the middle of the entrance. */
  cost: number;
}

/** A place where a new room fits next to something else, and the hallway to it. */
export interface Place extends Route {
  drawing: Drawing;
  floor: Rectangle;
  /** Index of the entrance that leads to the rest of the map. */
  entrance: number;
}

/** Where a side room can be attached: at an entrance or at the side of a hallway. */
export interface Spot {
  /** The entrance, or the one where the hallway starts. */
  from: PlannedEntrance;
  hallway?: PlannedHallway;
  /** A straight part of the hallway. */
  part?: Rectangle;
}

/** All rooms and hallways on an endless map. */
export interface Plan {
  settings: Settings;
  rooms: PlannedRoom[];
  hallways: PlannedHallway[];
  /** The smallest rectangle around all of them. */
  bounds: Rectangle;
  /** Number of rooms on the main path, which are the first ones. */
  pathLength: number;
  /** Index of the final room. */
  end: number;
}
