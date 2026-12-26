import type { DungeonOptions, Point, Rectangle, Room } from "../index.js";

type RoomTheme = Room["theme"];

/** The sides of a floor, without the outer wall. */
export interface Size {
  short: number;
  long: number;
}

/** The sizes of similar rooms, and how often there is one on the main path and beside it. */
export interface SizeRange {
  short: { min: number; max: number };
  long: { min: number; max: number };
  pathWeight: number;
  sideWeight: number;
}

/** An opening in the outer wall of a room. */
export interface Entrance {
  cells: Point[];
  /** Direction out of the room: one of the two is 1 or -1 and the other is 0. */
  dx: number;
  dy: number;
  isDoor: boolean;
}

/** A room before it has a place on the map. */
export interface Drawing {
  name: string | null;
  theme: RoomTheme;
  kind: string | null;
  rows: string[];
  /** Number of sides with an entrance. */
  sideCount: number;
}

/** A drawing turned in one direction. Its tile 0,0 is the corner of the outer wall. */
export interface Layout {
  /** Size of the floor. */
  width: number;
  height: number;
  rows: string[];
  entrances: Entrance[];
}

/** An entrance on the map. */
export interface OpenEntrance extends Entrance {
  /** True when something leads to it, or when nothing may lead to it. */
  isUsed: boolean;
}

/** A room on the map. */
export interface PlannedRoom {
  name: string | null;
  theme: RoomTheme;
  kind: string | null;
  rows: string[];
  floor: Rectangle;
  /** Only an entrance that leads somewhere is open. */
  entrances: OpenEntrance[];
  /** The step of the main path where the way to the room starts. */
  step: number;
}

/** A room of the main path before it is drawn. */
export interface Step {
  /** The final room can be in the middle of a ring. */
  role: "gate" | "way" | "final";
  theme: RoomTheme;
  size: Size;
  /** The sizes to try when it does not fit, from the smallest one. */
  smallSizes: Size[];
  /** Where the middle of the room should be. */
  target: Point;
}

/** A place where a hallway leads into a room. */
export interface Opening {
  /** Index of the room. */
  room: number;
  entrance: Entrance;
}

/** The way of a hallway. */
export interface Route {
  /** The straight parts. */
  parts: Rectangle[];
  /** Lower is better. */
  cost: number;
}

/** A place where a new room fits next to something else. */
export interface Place {
  drawing: Drawing;
  layout: Layout;
  /** Index of the entrance that leads to the rest of the map. */
  entrance: number;
  floor: Rectangle;
  /** The hallway to it. */
  route: Route;
}

/** What to know about a place to choose the best drawing for it. */
export interface RatedPlace {
  theme: RoomTheme;
  /** The role of a room on the main path, or null for a side room. */
  role: Step["role"] | null;
  /** Number of hallways that lead to it. */
  wayCount: number;
  /** Number of sides that should stay free for loops. */
  spareCount: number;
  /** The rooms these come from, as far as they are known. */
  neighbors: PlannedRoom[];
  /** About where the room is. */
  position: Point;
  /** How many rooms of the same kind the area has. */
  kindCount: number;
}

/** Where a side room can be attached: at an entrance or at a part of a hallway. */
export type Spot = { parent: number } & (
  | { from: OpenEntrance; hallway?: undefined; part?: undefined }
  | { hallway: PlannedHallway; part: Rectangle; from?: undefined }
);

/** Another hallway that leads from a new room to an earlier one. */
export interface SecondHallway {
  /** Index of the entrance of the new room. */
  entrance: number;
  /** Index of the earlier room. */
  room: number;
  to: OpenEntrance;
  parts: Rectangle[];
}

/** A hallway. Without parts it is a doorway between two rooms that share a wall. */
export interface PlannedHallway {
  parts: Rectangle[];
  openings: Opening[];
}

export interface Plan {
  rooms: PlannedRoom[];
  hallways: PlannedHallway[];
  /** Number of rooms on the main path, which are the first ones. */
  pathLength: number;
  /** Index of the final room. */
  end: number;
}

/** The options with all their values. */
export type Settings = Required<DungeonOptions>;
