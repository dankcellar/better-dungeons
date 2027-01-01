/** @import { Direction, Drawing, Entrance, Place, Plan, PlannedEntrance, PlannedHallway, PlannedRoom, Settings, Size, Spot, Wish } from "./types.js" */
/** @import { Point, Rectangle } from "../index.js" */
import { getDrawings, getTurned } from "./drawings.js";
import planMainPath from "./main-path.js";
import { getPlacesAtHallway, getPlacesNearby, getPlacesNextDoor } from "./places.js";
import { createPlainRooms } from "./plain-rooms.js";
import Random from "./random.js";
import {
  Space,
  expand,
  getBounds,
  getDistance,
  getFront,
  getMiddle,
  getSpacing,
  isWithin,
} from "./rectangles.js";
import { getSuitableRooms, isPair, rateRoom } from "./room-rating.js";
import { getBlock, getRoutes } from "./routes.js";
import { getSizes, pickSize } from "./sizes.js";

// How many of the most suitable drawings are tried for one place.
const MAX_DRAWINGS = 8;

// How much every tile counts when a place for a room of the main path is chosen: the
// distance from where the room should be, and the hallway. See rateRoom() for the drawing.
const TARGET_POINTS = -5;
const HALLWAY_POINTS = -2;

// How much every tile counts that the entrance of a dead end moves by, when another room
// takes its place.
const SHIFT_POINTS = -10;

// The highest cost of a hallway that closes a loop. It can lead around the room, so the
// longest side of the room comes on top. A ring is closed at any cost.
const MAX_LOOP_COST = 30;

// There is about one loop for this many rooms, and it leaves out at most this many
// steps of the main path.
const ROOMS_PER_LOOP = 8;
const MAX_LOOP_STEPS = 3;

// Tiles for the hallways of a loop outside of the space that the main path takes up.
const LOOP_MARGIN = 6;

// With fewer entrances than this that have space in front, the next side room has to have
// one as well. Otherwise dead ends could close the map.
const MIN_WAYS_OUT = 8;

// With fewer of them than this for every room that is left, a room where the way can go on
// is better. Otherwise a large map runs out of places and has to grow.
const WAYS_OUT_PER_ROOM = 0.15;

// The map grows by this share of a room when there is no place left for it. After too
// many times without one, there is no way out of the other rooms.
const GROWTH = 0.25;
const MAX_GROWTHS = 30;

// Most plans work the first time. The hardest settings need up to about 50.
const MAX_FAILURES = 1000;

// Larger than any map.
const FAR = 1e6;

/**
 * Tells if an entrance can take the place of another one at a doorway, because it has the
 * same middle and is not wider.
 * @param {Entrance} entrance
 * @param {Entrance} other
 * @returns {boolean}
 */
const isSameSpot = (entrance, other) =>
  getDistance(getMiddle(entrance), getMiddle(other)) === 0 &&
  Math.max(entrance.width, entrance.height) <= Math.max(other.width, other.height);

/**
 * Puts rooms and hallways on an endless map. Every new room is placed at the end of a
 * short hallway, at the side of a hallway or right next to another room. So there are
 * always as many rooms as wanted, and every hallway leads from entrance to entrance.
 */
class Planner {
  /**
   * @param {Settings} settings
   * @param {Random} random
   */
  constructor(settings, random) {
    this.settings = settings;
    this.random = random;
    this.sizes = getSizes(settings);
    const { steps, direction } = planMainPath(settings, this.sizes, random);
    this.steps = steps;
    this.direction = direction;
    this.end = steps.findIndex(({ role }) => role === "final");
    /** @type {PlannedRoom[]} */
    this.rooms = [];
    /** @type {PlannedHallway[]} */
    this.hallways = [];
    // The entrances that something can still lead to.
    /** @type {PlannedEntrance[]} */
    this.freeEntrances = [];
    // The rooms that have the same drawing, by name.
    /** @type {Map<string | null, PlannedRoom[]>} */
    this.copies = new Map();
    // How many rooms of every kind each theme has.
    /** @type {Map<string, number>} */
    this.kindCounts = new Map();
    // The entrances and parts of hallways where a room was already tried, by its size and the
    // bounds. Trying them again would take time and hardly ever help.
    /** @type {Map<string, Set<Rectangle>>} */
    this.tried = new Map();
    this.space = new Space();
    // Everything has to lie within these two. The first one keeps every room from
    // being further out than the start, and the second one keeps the map small.
    this.halfPlane = { x: -FAR, y: -FAR, width: 2 * FAR, height: 2 * FAR };
    this.bounds = this.halfPlane;
  }

  /** @returns {Plan | null} The plan, or null when a room has no place. */
  create() {
    const isDone =
      this.steps.every(({ sizes }, index) => sizes.some((size) => this.addPathRoom(index, size))) &&
      this.addLoops() &&
      this.addSideRooms();
    if (!isDone) {
      return null;
    }
    if (this.settings.theme !== "plain") {
      this.finishDeadEnds();
    }
    return {
      settings: this.settings,
      rooms: this.rooms,
      hallways: this.hallways,
      bounds: this.getUsedBounds(),
      pathLength: this.steps.length,
      end: this.end,
    };
  }

  /**
   * Adds the next room of the main path.
   * @param {number} index
   * @param {Size} size
   * @returns {boolean} False when it has no place.
   */
  addPathRoom(index, size) {
    const step = this.steps[index];
    const { target } = step;
    const isLast = index === this.steps.length - 1;
    const { target: next } = this.steps[index + 1] ?? step;
    const neighbor = this.rooms[index - 1];
    const drawings = this.rateDrawings(this.listDrawings(size), { ...step, neighbor });
    if (index === 0) {
      this.addFirstRoom(drawings[0].drawing, next, step.wayCount);
      return true;
    }

    const starts = this.freeEntrances.filter(({ room }) => room === index - 1);
    const places = starts.flatMap((from) =>
      drawings.flatMap(({ drawing, points }) =>
        getPlacesNearby(from, drawing).map((place) => ({
          place,
          from,
          points:
            points +
            TARGET_POINTS * getDistance(getMiddle(place.floor), target) +
            HALLWAY_POINTS * place.cost,
        })),
      ),
    );
    places.sort((a, b) => b.points - a.points);
    return places.some(({ place, from }) => {
      const { x, y } = getMiddle(place.floor);
      const isTowardsNext = (/** @type {Direction} */ { dx, dy }) =>
        dx * (next.x - x) + dy * (next.y - y) > 0;
      return this.tryPlace(place, { from }, index, {
        testWayOut: isLast ? undefined : isTowardsNext,
        isClosing: isLast && this.settings.layout === "ring",
      });
    });
  }

  /**
   * Adds the first room, with an entrance towards the next one.
   * @param {Drawing} drawing
   * @param {Point} next - Where the next room should be.
   * @param {number} wayCount - Number of hallways that have to lead away from it.
   */
  addFirstRoom(drawing, next, wayCount) {
    const { dx, dy } = this.direction;
    const rate = (/** @type {Drawing} */ { entrances }) => {
      const ways = entrances.filter((way) => way.dx * dx + way.dy * dy >= 0);
      return ways.length < wayCount
        ? -FAR
        : Math.max(...ways.map((way) => way.dx * next.x + way.dy * next.y));
    };
    const [turned] = this.random.shuffle(getTurned(drawing)).sort((a, b) => rate(b) - rate(a));
    const { width, height } = turned;
    const floor = { x: -Math.round(width / 2), y: -Math.round(height / 2), width, height };
    this.addRoom(this.createRoom(turned, floor, 0));

    // No other room is further out than this one, so it is at the edge of the map. It lies
    // around 0,0, and everything else ahead of that.
    this.halfPlane = getBounds([
      floor,
      { ...this.halfPlane, x: (dx - 1) * FAR, y: (dy - 1) * FAR },
    ]);
  }

  /**
   * Picks sizes for some rooms.
   * @param {number} count
   * @param {"pathWeight" | "sideWeight"} weight
   * @returns {Size[]}
   */
  pickSizes(count, weight) {
    return Array.from({ length: count }, () =>
      pickSize(
        this.random.pick(this.sizes, (size) => size[weight]),
        this.random,
      ),
    );
  }

  /**
   * Finds the part of the map that is used so far.
   * @returns {Rectangle}
   */
  getUsedBounds() {
    return getBounds([
      ...this.rooms.map(({ floor }) => floor),
      ...this.hallways.flatMap(({ parts }) => parts),
    ]);
  }

  /**
   * Adds the rooms that close a loop, if the layout has any. They need the most space, so
   * they come before the other rooms beside the main path.
   * @returns {boolean} False when there is no place for any of them.
   */
  addLoops() {
    const { rooms, layout } = this.settings;
    if (layout !== "loops") {
      return true;
    }
    const pathBounds = this.getUsedBounds();
    const count = Math.min(rooms - this.rooms.length, Math.ceil(rooms / ROOMS_PER_LOOP));
    const added = this.pickSizes(count, "pathWeight").filter((size) => {
      this.bounds = expand(pathBounds, size.short + LOOP_MARGIN);
      return this.addSideRoom(size, true);
    });
    return added.length > 0;
  }

  /**
   * Adds all other rooms beside the main path, from the largest to the smallest.
   * @returns {boolean} False when there is no place for one.
   */
  addSideRooms() {
    this.bounds = this.getUsedBounds();
    return this.pickSizes(this.settings.rooms - this.rooms.length, "sideWeight")
      .sort((a, b) => b.short * b.long - a.short * a.long)
      .every((size) => {
        for (let growths = 0; growths < MAX_GROWTHS; growths += 1) {
          if (this.addSideRoom(size, false)) {
            return true;
          }
          this.bounds = expand(this.bounds, Math.ceil(GROWTH * size.short));
        }
        return false;
      });
  }

  /**
   * Adds a room beside the main path, at the first random spot where one fits.
   * @param {Size} size
   * @param {boolean} isLoop - True when a second hallway has to lead to another room.
   * @returns {boolean} False when there is no place for it.
   */
  addSideRoom(size, isLoop) {
    const key = JSON.stringify([isLoop, size, this.bounds]);
    const tried = this.tried.get(key) ?? new Set();
    this.tried.set(key, tried);
    const waysOut = this.getWaysOut(this.freeEntrances.filter(({ room }) => room !== this.end));
    const left = this.settings.rooms - this.rooms.length;
    const isWayOutNeeded = waysOut.length < Math.min(MIN_WAYS_OUT, left - 1);
    const isWayOutBetter = isWayOutNeeded || waysOut.length < WAYS_OUT_PER_ROOM * left;
    const spots = this.getSpots()
      // A loop never leads into the final room.
      .filter(({ from }) => !isLoop || from.room !== this.end)
      .filter(({ from, part }) => !tried.has(part ?? from))
      // Hardly any room fits where the next two tiles are taken, so this saves time.
      .filter(({ from, part }) => part !== undefined || this.isFree(getFront(from, 2)));
    const listed = this.listDrawings(size);
    return this.random.shuffle(spots).some((spot) => {
      tried.add(spot.part ?? spot.from);
      const neighbor = this.rooms[spot.from.room];
      const drawings = this.rateDrawings(listed, {
        role: "side",
        theme: neighbor.drawing.theme,
        wayCount: isLoop || isWayOutBetter ? 2 : 1,
        target: getMiddle(neighbor.floor),
        neighbor,
      });
      return drawings.some(({ drawing }) =>
        this.random
          .shuffle(this.getPlaces(spot, drawing))
          .sort((a, b) => a.cost - b.cost)
          .some((place) =>
            this.tryPlace(place, spot, neighbor.pathIndex, {
              testWayOut: isWayOutNeeded ? () => true : undefined,
              isClosing: isLoop,
            }),
          ),
      );
    });
  }

  /**
   * Goes through the rooms beside the main path with several entrances that nothing leads
   * on from. The drawing that suits a dead end best takes their place. It has the same size
   * and theme, and an entrance that the same hallway leads to.
   */
  finishDeadEnds() {
    this.rooms.slice(this.steps.length).forEach((room, i) => {
      const index = this.steps.length + i;
      const { drawing, floor, pathIndex, entrances } = room;
      const ways = this.hallways.filter(({ openings }) =>
        openings.some((opening) => opening.room === index),
      );
      if (ways.length > 1 || entrances.length === 1) {
        return;
      }
      const [{ openings, parts }] = ways;
      const own = openings.findIndex((opening) => opening.room === index);
      const isWayIn = (/** @type {PlannedEntrance} */ entrance) =>
        parts.length === 0
          ? isSameSpot(entrance, openings[own])
          : parts.some((part) => isWithin(getFront(entrance, 1), part));
      const getShift = (/** @type {PlannedEntrance} */ entrance) =>
        getDistance(getMiddle(entrance), getMiddle(openings[own]));

      // Every room that fits, turned so that its entrance is closest to the one before.
      /** @type {Map<string | null, {drawing: Drawing, wayIn: number, shift: number}>} */
      const fitting = new Map();
      const size = {
        short: Math.min(floor.width, floor.height),
        long: Math.max(floor.width, floor.height),
      };
      this.listDrawings(size)
        .filter(({ theme, kind }) => theme === drawing.theme && kind !== "gate" && kind !== "final")
        .flatMap(getTurned)
        .filter(({ width }) => width === floor.width)
        .forEach((turned) => {
          this.createRoom(turned, floor, pathIndex, index).entrances.forEach((entrance, wayIn) => {
            const shift = getShift(entrance);
            if (isWayIn(entrance) && shift < (fitting.get(turned.name)?.shift ?? FAR)) {
              fitting.set(turned.name, { drawing: turned, wayIn, shift });
            }
          });
        });
      if (fitting.size === 0) {
        return;
      }
      this.forgetRoom(room);
      const [best] = this.rateDrawings(
        [...fitting.values()].map((other) => other.drawing),
        {
          role: "side",
          theme: drawing.theme,
          wayCount: 1,
          target: getMiddle(floor),
          neighbor: this.rooms[openings[own === 0 ? 1 : 0].room],
        },
      )
        .flatMap(({ drawing: { name }, points }) => {
          const other = fitting.get(name);
          return other ? [{ ...other, points: points + SHIFT_POINTS * other.shift }] : [];
        })
        .sort((a, b) => b.points - a.points);
      this.rooms[index] = this.createRoom(best.drawing, floor, pathIndex, index);
      openings[own] = this.rooms[index].entrances[best.wayIn];
      this.countRoom(this.rooms[index]);
    });
  }

  /**
   * Lists where a side room can be attached: every free entrance and every straight part
   * of a hallway.
   * @returns {Spot[]}
   */
  getSpots() {
    return [
      ...this.freeEntrances.map((from) => ({ from })),
      ...this.hallways.flatMap((hallway) =>
        hallway.parts.map((part) => ({ from: hallway.openings[0], hallway, part })),
      ),
    ];
  }

  /**
   * Lists the places for a side room at a spot.
   * @param {Spot} spot
   * @param {Drawing} drawing
   * @returns {Place[]}
   */
  getPlaces({ from, part }, drawing) {
    if (part !== undefined) {
      return getPlacesAtHallway(part, drawing);
    }
    // No hallway leads on from the final room, but a vault can lie right behind it.
    const isNextDoor = isPair(drawing.kind, this.rooms[from.room].drawing.kind);
    return [
      ...(isNextDoor ? getPlacesNextDoor(from, drawing) : []),
      ...(from.room === this.end ? [] : getPlacesNearby(from, drawing)),
    ];
  }

  /**
   * Adds a room at a place, if there is enough space for it and for all that it needs.
   * @param {Place} place
   * @param {Spot} spot - What it is attached to.
   * @param {number} pathIndex - The room of the main path where the way to it starts.
   * @param {object} needs
   * @param {(entrance: Direction) => boolean} [needs.testWayOut] - Tells if the way can go
   *   on from an entrance with space in front. Without this test, the way can end here.
   * @param {boolean} needs.isClosing - True when a second hallway has to close a ring or a
   *   loop.
   * @returns {boolean} False when there is not enough space.
   */
  tryPlace(place, spot, pathIndex, { testWayOut, isClosing }) {
    const { drawing, floor, parts } = place;
    const hasSpace =
      this.isFree(floor) &&
      parts.every((part) => getSpacing(part, floor) >= 1 && this.isFree(part));
    if (!hasSpace) {
      return false;
    }
    const room = this.createRoom(drawing, floor, pathIndex);
    if (testWayOut !== undefined && !this.getWaysOut(room.entrances, parts).some(testWayOut)) {
      return false;
    }
    const second = isClosing ? this.findSecondHallway(room, place, spot) : undefined;
    if (isClosing && second === undefined) {
      return false;
    }

    this.addRoom(room);
    const { from, hallway } = spot;
    const entrance = room.entrances[place.entrance];
    if (hallway !== undefined) {
      hallway.openings.push(entrance);
      this.closeEntrances([entrance]);
    } else {
      this.addHallway({ parts, openings: [from, entrance] });
      if (parts.length === 0 && from.room === this.end) {
        // The dungeon ends here, so nothing else leads on from a vault behind the final room.
        this.closeEntrances(room.entrances);
      }
    }
    if (second !== undefined) {
      this.addHallway(second);
    }
    return true;
  }

  /**
   * Finds the best second hallway for a new room: to the first room in a ring, or else to
   * a room nearby, so there are two ways around the map.
   * @param {PlannedRoom} room
   * @param {Place} place - Where it is.
   * @param {Spot} spot - What it is attached to.
   * @returns {PlannedHallway | undefined}
   */
  findSecondHallway({ floor, entrances, pathIndex }, place, { from, hallway }) {
    const isRing = this.settings.layout === "ring";
    const maxCost = isRing ? Infinity : MAX_LOOP_COST + Math.max(floor.width, floor.height);
    const targets = this.freeEntrances.filter(({ room }) =>
      isRing
        ? room === 0
        : (room !== from.room || hallway !== undefined) &&
          room !== this.end &&
          Math.abs(this.rooms[room].pathIndex - pathIndex) <= MAX_LOOP_STEPS,
    );
    const own = [floor, ...place.parts];
    return entrances
      .filter((_, index) => index !== place.entrance)
      .flatMap((entrance) =>
        targets.flatMap((target) =>
          getRoutes(entrance, target).map((route) => ({
            ...route,
            openings: [target, entrance],
          })),
        ),
      )
      .filter(({ cost }) => cost < maxCost)
      .sort((a, b) => a.cost - b.cost)
      .find(({ parts }) =>
        parts.every(
          (part) => own.every((other) => getSpacing(part, other) >= 1) && this.isFree(part),
        ),
      );
  }

  /**
   * Tells if a floor or a part of a hallway can be there.
   * @param {Rectangle} rectangle
   * @returns {boolean}
   */
  isFree(rectangle) {
    return (
      isWithin(rectangle, this.bounds) &&
      isWithin(rectangle, this.halfPlane) &&
      this.space.isFree(rectangle)
    );
  }

  /**
   * Lists the entrances that have space in front for the smallest room with its walls.
   * @param {PlannedEntrance[]} entrances
   * @param {Rectangle[]} [parts] - Parts of a hallway that is not on the map yet.
   * @returns {PlannedEntrance[]}
   */
  getWaysOut(entrances, parts = []) {
    return entrances.filter((entrance) => {
      const front = getBlock(entrance, this.settings.minRoomSize + 2);
      return (
        isWithin(front, this.halfPlane) &&
        this.space.isFree(front) &&
        parts.every((part) => getSpacing(part, front) >= 1)
      );
    });
  }

  /**
   * Lists the drawings of a size that the settings allow.
   * @param {Size} size
   * @returns {Drawing[]}
   */
  listDrawings(size) {
    const { theme, minRoomSize } = this.settings;
    return theme === "plain"
      ? createPlainRooms(size, minRoomSize, this.random)
      : getDrawings(size, theme);
  }

  /**
   * Finds the drawings that suit a place best.
   * @param {Drawing[]} listed
   * @param {Wish} wish
   * @returns {{drawing: Drawing, points: number}[]} From the best to the worst.
   */
  rateDrawings(listed, wish) {
    const drawings = getSuitableRooms(listed, wish.role, wish.wayCount);
    // This only saves time, because rateRoom() prefers unused rooms of the right theme anyway.
    const unused = drawings.filter(
      ({ name, theme }) => theme === wish.theme && !this.copies.has(name),
    );
    return (unused.length < MAX_DRAWINGS ? drawings : unused)
      .map((drawing) => {
        const copies = this.copies.get(drawing.name) ?? [];
        const kindCount = this.kindCounts.get(`${wish.theme} ${drawing.kind}`) ?? 0;
        return { drawing, points: rateRoom(drawing, wish, copies, kindCount, this.random) };
      })
      .sort((a, b) => b.points - a.points)
      .slice(0, MAX_DRAWINGS);
  }

  /**
   * Creates a room that is not on the map yet.
   * @param {Drawing} drawing
   * @param {Rectangle} floor
   * @param {number} pathIndex - The room of the main path where the way to it starts.
   * @param {number} [index]
   * @returns {PlannedRoom}
   */
  createRoom(drawing, floor, pathIndex, index = this.rooms.length) {
    const entrances = drawing.entrances.map((entrance) => ({
      ...entrance,
      x: floor.x + entrance.x,
      y: floor.y + entrance.y,
      room: index,
    }));
    return { drawing, floor, entrances, pathIndex };
  }

  /** @param {PlannedRoom} room */
  addRoom(room) {
    this.rooms.push(room);
    this.freeEntrances.push(...room.entrances);
    this.space.add(room.floor);
    this.countRoom(room);
  }

  /** @param {PlannedRoom} room - A room that counts when others are chosen. */
  countRoom(room) {
    const { name, theme, kind } = room.drawing;
    if (name !== null) {
      this.copies.set(name, [...(this.copies.get(name) ?? []), room]);
    }
    const key = `${theme} ${kind}`;
    this.kindCounts.set(key, (this.kindCounts.get(key) ?? 0) + 1);
  }

  /** @param {PlannedRoom} room - A room that gets another drawing, so it no longer counts. */
  forgetRoom(room) {
    const { name, theme, kind } = room.drawing;
    const others = (this.copies.get(name) ?? []).filter((copy) => copy !== room);
    if (others.length > 0) {
      this.copies.set(name, others);
    } else {
      this.copies.delete(name);
    }
    const key = `${theme} ${kind}`;
    this.kindCounts.set(key, (this.kindCounts.get(key) ?? 0) - 1);
  }

  /** @param {PlannedHallway} hallway - A hallway between two rooms on the map. */
  addHallway(hallway) {
    this.hallways.push(hallway);
    hallway.parts.forEach((part) => this.space.add(part));
    this.closeEntrances(hallway.openings);
  }

  /** @param {PlannedEntrance[]} entrances - Entrances that nothing else may lead to. */
  closeEntrances(entrances) {
    this.freeEntrances = this.freeEntrances.filter((other) => !entrances.includes(other));
  }
}

/**
 * Plans the rooms and hallways of a dungeon.
 * @param {Settings} settings
 * @returns {Plan}
 * @throws {Error} When no plan works.
 */
const createPlan = (settings) => {
  const random = new Random(String(settings.seed));
  // The main path can run into a dead end, and then another one is planned.
  for (let failures = 0; failures < MAX_FAILURES; failures += 1) {
    const plan = new Planner(settings, random).create();
    if (plan !== null) {
      return plan;
    }
  }
  throw new Error(`No dungeon found for ${JSON.stringify(settings)}`);
};

export default createPlan;
