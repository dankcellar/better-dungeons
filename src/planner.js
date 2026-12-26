/** @import { Drawing, Entrance, Layout, OpenEntrance, Place, Plan, PlannedHallway, PlannedRoom, RatedPlace, SecondHallway, Settings, Size, Spot } from "./types.js" */
/** @import { Point, Rectangle } from "../index.js" */
/** @import Random from "./random.js" */
import { getDrawings, getLayouts } from "./drawings.js";
import planMainPath from "./main-path.js";
import {
  getPlacesAtHallway,
  getPlacesNearby,
  getPlacesNextDoor,
  placeEntrances,
} from "./places.js";
import { createPlainRooms } from "./plain-rooms.js";
import { Space, expand, getBounds, getSpacing, isWithin } from "./rectangles.js";
import { getSuitableRooms, isPair, rateRoom } from "./room-rating.js";
import { getRoutes } from "./routes.js";
import { getSizes, pickSize } from "./sizes.js";

// How many of the most suitable drawings are tried for one place.
const MAX_DRAWINGS = 8;

// How much every tile counts when a place for a room of the main path is chosen: the
// distance from where the room should be, and the hallway. See POINTS in
// room-rating.js for the drawing.
const TARGET_POINTS = -5;
const HALLWAY_POINTS = -2;
const RANDOM_POINTS = 24;

// How many tiles have to be free in front of an entrance, so another room can be there.
const WAY_OUT = 6;

// The highest cost of a hallway that closes a ring or a loop. It can lead around the
// room, so the longest side of the room comes on top. It also gets a little higher with
// every plan that did not work.
const MAX_RING_COST = 30;
const MAX_LOOP_COST = 20;

// There is about one loop for this many rooms, and it leaves out at most this many
// steps of the main path.
const ROOMS_PER_LOOP = 8;
const MAX_LOOP_STEPS = 3;

// Tiles for the hallways of a loop outside of the space that the main path takes up.
const LOOP_MARGIN = 6;

// With fewer entrances than this that have space in front, the next side room has to have
// one as well. Otherwise dead ends could close the map.
const MIN_WAYS_OUT = 4;

// The map grows by this share of a room when there is no place left for it. After too
// many times without one, there is no way out of the other rooms.
const GROWTH = 0.25;
const MAX_GROWTHS = 30;

// Most plans work the first time. Maps with 1,000 rooms need up to about 50.
const MAX_FAILURES = 1000;

// Larger than any map.
const FAR = 1e6;

/**
 * @param {Rectangle} rectangle
 * @returns {Point}
 */
const getMiddle = ({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 });

/**
 * Lists the entrances of a room that nothing leads to yet.
 * @param {PlannedRoom} room
 * @returns {PlannedRoom["entrances"]}
 */
const getFreeEntrances = ({ entrances }) => entrances.filter(({ isUsed }) => !isUsed);

/**
 * Finds the tiles in front of an entrance.
 * @param {Entrance} entrance
 * @param {number} length - How far they go.
 * @returns {Rectangle}
 */
const getFront = ({ cells, dx, dy }, length) =>
  getBounds(
    [1, length].map((tiles) => ({
      x: cells[0].x + dx * tiles,
      y: cells[0].y + dy * tiles,
      width: dx === 0 ? cells.length : 1,
      height: dy === 0 ? cells.length : 1,
    })),
  );

/**
 * Puts rooms and hallways on an endless map. Every new room is placed at the end of a
 * short hallway, at the side of a hallway or right next to another room. So there are
 * always as many rooms as wanted, and every hallway leads from entrance to entrance.
 */
class Planner {
  /**
   * @param {Settings} settings
   * @param {Random} random
   * @param {number} failures - Number of plans that did not work before this one.
   */
  constructor(settings, random, failures) {
    this.settings = settings;
    this.random = random;
    this.failures = failures;
    this.sizes = getSizes(settings);
    const { steps, direction } = planMainPath(settings, this.sizes, random);
    this.steps = steps;
    this.direction = direction;
    this.end = steps.findIndex(({ role }) => role === "final");
    /** @type {PlannedRoom[]} */
    this.rooms = [];
    /** @type {PlannedHallway[]} */
    this.hallways = [];
    // The rooms that have the same drawing, by name.
    /** @type {Map<string | null, PlannedRoom[]>} */
    this.copies = new Map();
    // How many rooms of every kind each theme has.
    /** @type {Map<string, number>} */
    this.kindCounts = new Map();
    this.space = new Space();
    // Everything has to lie within these two. The first one keeps every room from
    // being further out than the start, and the second one keeps the map small.
    this.halfPlane = { x: -FAR, y: -FAR, width: 2 * FAR, height: 2 * FAR };
    this.bounds = this.halfPlane;
  }

  /** @returns {Plan | null} The plan, or null when a room has no place. */
  create() {
    // When a room of the main path does not fit, a smaller one often does.
    const smallSizes = this.sizes
      .map(({ short, long }) => ({ short: short.min, long: long.min }))
      .reverse();
    const isDone =
      this.steps.every(({ size }, index) =>
        [size, ...smallSizes].some((other) => this.addPathRoom(index, other)),
      ) &&
      this.addLoops() &&
      this.addSideRooms();
    return isDone
      ? {
          rooms: this.rooms,
          hallways: this.hallways,
          pathLength: this.steps.length,
          end: this.end,
        }
      : null;
  }

  /**
   * Adds the next room of the main path.
   * @param {number} index
   * @param {Size} size
   * @returns {boolean} False when it has no place.
   */
  addPathRoom(index, size) {
    const { role, theme, target } = this.steps[index];
    const isRing = this.settings.layout === "ring";
    const isLast = index === this.steps.length - 1;
    const wayCount = isRing || (index > 0 && !isLast) ? 2 : 1;
    // Loops need entrances that the main path leaves free.
    const spareCount = this.settings.layout === "loops" && !isLast ? 1 : 0;
    const next = this.steps[(index + 1) % this.steps.length].target;
    const drawings = this.rateDrawings(this.listDrawings(size), {
      theme,
      role,
      wayCount,
      spareCount,
      neighbors: this.rooms.slice(-1),
      position: target,
    });
    if (index === 0) {
      this.addFirstRoom(drawings[0].drawing, next, wayCount);
      return true;
    }

    const parent = index - 1;
    const places = getFreeEntrances(this.rooms[parent]).flatMap((from) =>
      drawings.flatMap(({ drawing, points }) =>
        getPlacesNearby(from, drawing, true).map((place) => {
          const { x, y } = getMiddle(place.floor);
          const distance = Math.hypot(x - target.x, y - target.y);
          return {
            place,
            from,
            points:
              points +
              TARGET_POINTS * distance +
              HALLWAY_POINTS * place.route.cost +
              RANDOM_POINTS * this.random.next(),
          };
        }),
      ),
    );
    places.sort((a, b) => b.points - a.points);
    /** @type {SecondHallway | null} */
    let closing = null;
    const found = places.find(({ place }) => {
      if (!this.isFreePlace(place)) {
        return false;
      }
      if (!isLast) {
        const { x, y } = getMiddle(place.floor);
        return this.getWaysOut(place).some(
          ({ dx, dy }) => dx * (next.x - x) + dy * (next.y - y) > 0,
        );
      }
      closing = isRing
        ? this.findSecondHallway(place, [0], true, MAX_RING_COST + size.long + this.failures)
        : null;
      return !isRing || closing !== null;
    });
    if (found === undefined) {
      return false;
    }
    this.addRoom(found.place, index, { parent, from: found.from }, closing);
    return true;
  }

  /**
   * Adds the first room, with an entrance towards the next one.
   * @param {Drawing} drawing
   * @param {Point} next - Where the next room should be.
   * @param {number} wayCount - Number of hallways that have to lead away from it.
   */
  addFirstRoom(drawing, next, wayCount) {
    const { dx, dy } = this.direction;
    const rateLayout = (/** @type {Layout} */ { entrances }) => {
      const ways = entrances.filter((way) => way.dx * dx + way.dy * dy >= 0);
      return ways.length < wayCount
        ? -FAR
        : Math.max(...ways.map((way) => way.dx * next.x + way.dy * next.y));
    };
    const [layout] = this.random
      .shuffle(getLayouts(drawing))
      .sort((a, b) => rateLayout(b) - rateLayout(a));
    const x = -Math.round(layout.width / 2);
    const y = -Math.round(layout.height / 2);
    const floor = { x, y, width: layout.width, height: layout.height };
    this.addRoom({ drawing, layout, entrance: -1, floor, route: { parts: [], cost: 0 } }, 0);

    // No other room is further out than the first one, so it is at the edge of the map.
    this.halfPlane = {
      ...this.halfPlane,
      ...(dx !== 0 && { x: dx > 0 ? floor.x : floor.x + floor.width - 2 * FAR }),
      ...(dy !== 0 && { y: dy > 0 ? floor.y : floor.y + floor.height - 2 * FAR }),
    };
  }

  /**
   * Tells if there is space for another room in front of an entrance.
   * @param {Entrance} entrance
   * @param {Rectangle[]} [others] - More rectangles that have to stay free.
   * @returns {boolean}
   */
  isWayOut(entrance, others = []) {
    const front = getFront(entrance, WAY_OUT);
    return (
      isWithin(front, this.halfPlane) &&
      this.space.isFree(front) &&
      others.every((other) => getSpacing(other, front) >= 1)
    );
  }

  /**
   * Lists the entrances of a new room where the way can go on.
   * @param {Place} place
   * @returns {Entrance[]}
   */
  getWaysOut({ layout, entrance, floor, route }) {
    return placeEntrances(layout, floor).filter(
      (other, index) => index !== entrance && this.isWayOut(other, route.parts),
    );
  }

  /**
   * Finds the best hallway from another entrance of a new room to one of some rooms.
   * @param {Place} place
   * @param {number[]} others - Indexes of the rooms where it can lead.
   * @param {boolean} isMain - True for the main path.
   * @param {number} maxCost
   * @returns {SecondHallway | null}
   */
  findSecondHallway({ layout, entrance, floor, route }, others, isMain, maxCost) {
    const own = [floor, ...route.parts];
    /** @type {SecondHallway | null} */
    let best = null;
    let bestCost = maxCost;
    placeEntrances(layout, floor).forEach((from, index) => {
      if (index === entrance) {
        return;
      }
      others.forEach((room) => {
        getFreeEntrances(this.rooms[room]).forEach((to) => {
          getRoutes(from, to, isMain).forEach(({ parts, cost }) => {
            if (
              cost < bestCost &&
              parts.every(
                (part) => this.isFree(part) && own.every((other) => getSpacing(part, other) >= 1),
              )
            ) {
              best = { entrance: index, room, to, parts };
              bestCost = cost;
            }
          });
        });
      });
    });
    return best;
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
    /** @type {Set<OpenEntrance | Rectangle>} */
    const tried = new Set();
    return this.pickSizes(this.settings.rooms - this.rooms.length, "sideWeight")
      .sort((a, b) => b.short * b.long - a.short * a.long)
      .every((size, i, sizes) => {
        const previous = sizes[i - 1];
        if (previous?.short !== size.short || previous.long !== size.long) {
          tried.clear();
        }
        for (let growths = 0; growths < MAX_GROWTHS; growths += 1) {
          if (this.addSideRoom(size, false, tried)) {
            return true;
          }
          this.bounds = expand(this.bounds, Math.ceil(GROWTH * size.short));
          tried.clear();
        }
        return false;
      });
  }

  /**
   * Adds a room beside the main path, at the first random spot where one fits.
   * @param {Size} size
   * @param {boolean} isLoop - True when a second hallway has to lead to another room.
   * @param {Set<OpenEntrance | Rectangle>} [tried] - Spots without a place for this size.
   * @returns {boolean} False when there is no place for it.
   */
  addSideRoom(size, isLoop, tried = new Set()) {
    // A loop never leads into the final room.
    const spots = this.getSpots().filter(({ parent }) => !isLoop || parent !== this.end);
    const waysOut = spots.filter(
      ({ parent, from }) => parent !== this.end && from !== undefined && this.isWayOut(from),
    ).length;
    const left = this.settings.rooms - this.rooms.length;
    const isWayOutNeeded = waysOut < Math.min(MIN_WAYS_OUT, left - 1);
    const untried = spots.filter(({ from, part }) =>
      from === undefined ? !tried.has(part) : !tried.has(from) && this.isFree(getFront(from, 2)),
    );
    const listed = this.listDrawings(size);
    return this.random.shuffle(untried).some((spot) => {
      tried.add(spot.from ?? spot.part);
      const parent = this.rooms[spot.parent];
      const drawings = this.rateDrawings(listed, {
        theme: parent.theme,
        role: null,
        wayCount: isLoop || isWayOutNeeded ? 2 : 1,
        spareCount: 0,
        neighbors: [parent],
        position: getMiddle(parent.floor),
      });
      return drawings.some(({ drawing }) => {
        /** @type {SecondHallway | null} */
        let second = null;
        const place = this.random
          .shuffle(this.getPlaces(spot, drawing))
          .sort((a, b) => a.route.cost - b.route.cost)
          .find((other) => {
            if (
              !this.isFreePlace(other) ||
              (isWayOutNeeded && this.getWaysOut(other).length === 0)
            ) {
              return false;
            }
            second = isLoop ? this.findLoop(other, spot) : null;
            return !isLoop || second !== null;
          });
        if (place === undefined) {
          return false;
        }
        this.addRoom(place, parent.step, spot, second);
        if (spot.from !== undefined && spot.parent === this.end) {
          // The dungeon ends here, so nothing else leads on from a room behind the final one.
          this.rooms[this.rooms.length - 1].entrances.forEach((other) => {
            other.isUsed = true;
          });
        }
        return true;
      });
    });
  }

  /**
   * Lists where a side room can be attached: every free entrance and every straight part
   * of a hallway.
   * @returns {Spot[]}
   */
  getSpots() {
    return [
      ...this.rooms.flatMap((room, parent) =>
        getFreeEntrances(room).map((from) => ({ parent, from })),
      ),
      ...this.hallways.flatMap((hallway) =>
        hallway.parts.map((part) => ({ parent: hallway.openings[0].room, hallway, part })),
      ),
    ];
  }

  /**
   * Lists the places for a side room at a spot.
   * @param {Spot} spot
   * @param {Drawing} drawing
   * @returns {Place[]}
   */
  getPlaces({ parent, from, part }, drawing) {
    if (part !== undefined) {
      return getPlacesAtHallway(part, drawing);
    }
    // No hallway leads on from the final room, but a vault can lie right behind it.
    return [
      ...(isPair(drawing.kind, this.rooms[parent].kind) ? getPlacesNextDoor(from, drawing) : []),
      ...(parent === this.end ? [] : getPlacesNearby(from, drawing, false)),
    ];
  }

  /**
   * Finds a second hallway for a side room, so there are two ways around the map.
   * @param {Place} place
   * @param {Spot} spot - Where the side room is attached.
   * @returns {SecondHallway | null}
   */
  findLoop(place, { parent, from }) {
    const { step } = this.rooms[parent];
    const { width, height } = place.floor;
    const maxCost = MAX_LOOP_COST + Math.max(width, height) + this.failures;
    const others = [...this.rooms.keys()].filter(
      (room) =>
        (room !== parent || from === undefined) &&
        room !== this.end &&
        Math.abs(this.rooms[room].step - step) <= MAX_LOOP_STEPS &&
        getSpacing(this.rooms[room].floor, place.floor) <= maxCost,
    );
    return this.findSecondHallway(place, others, false, maxCost);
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
   * Tells if a new room and its hallway can be there.
   * @param {Place} place
   * @returns {boolean}
   */
  isFreePlace({ floor, route: { parts } }) {
    return (
      this.isFree(floor) && parts.every((part) => getSpacing(part, floor) >= 1 && this.isFree(part))
    );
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
   * @param {Omit<RatedPlace, "kindCount">} place
   * @returns {{drawing: Drawing, points: number}[]} From the best to the worst.
   */
  rateDrawings(listed, place) {
    const drawings = getSuitableRooms(listed, place.role, place.wayCount);
    // Rooms of another theme are only an option when there are too few left.
    const unused = drawings.filter(
      (drawing) => drawing.theme === place.theme && !this.copies.has(drawing.name),
    );
    return (unused.length < MAX_DRAWINGS ? drawings : unused)
      .map((drawing) => {
        const kindCount = this.kindCounts.get(`${place.theme} ${drawing.kind}`) ?? 0;
        const copies = this.copies.get(drawing.name) ?? [];
        return {
          drawing,
          points: rateRoom(drawing, { ...place, kindCount }, copies, this.random),
        };
      })
      .sort((a, b) => b.points - a.points)
      .slice(0, MAX_DRAWINGS);
  }

  /**
   * Adds a room, and the hallways that lead to it.
   * @param {Place} place
   * @param {number} step - The step of the main path where the way to it starts.
   * @param {Spot} [spot] - Where it is attached. Only the first room has none.
   * @param {SecondHallway | null} [second]
   */
  addRoom({ drawing, layout, entrance, floor, route }, step, spot, second) {
    const { name, theme, kind } = drawing;
    const entrances = placeEntrances(layout, floor).map((other) => ({ ...other, isUsed: false }));
    const room = this.rooms.length;
    this.rooms.push({ name, theme, kind, rows: layout.rows, floor, entrances, step });
    if (name !== null) {
      this.copies.set(name, [...(this.copies.get(name) ?? []), this.rooms[room]]);
    }
    const key = `${theme} ${kind}`;
    this.kindCounts.set(key, (this.kindCounts.get(key) ?? 0) + 1);
    this.space.add(floor);

    if (spot?.hallway !== undefined) {
      entrances[entrance].isUsed = true;
      spot.hallway.openings.push({ room, entrance: entrances[entrance] });
    } else if (spot?.from !== undefined) {
      this.addHallway(route.parts, spot.parent, spot.from, room, entrances[entrance]);
    }
    if (second) {
      this.addHallway(second.parts, second.room, second.to, room, entrances[second.entrance]);
    }
  }

  /**
   * Adds a hallway between two rooms.
   * @param {Rectangle[]} parts - Its straight parts, or none for a doorway in a wall that
   *   the rooms share.
   * @param {number} a - Index of the first room.
   * @param {OpenEntrance} from - Its entrance.
   * @param {number} b - Index of the second room.
   * @param {OpenEntrance} to - Its entrance.
   */
  addHallway(parts, a, from, b, to) {
    from.isUsed = true;
    to.isUsed = true;
    const openings = [
      { room: a, entrance: from },
      { room: b, entrance: to },
    ];
    this.hallways.push({ parts, openings });
    parts.forEach((part) => this.space.add(part));
  }
}

/**
 * Plans the rooms and hallways of a dungeon.
 * @param {Settings} settings
 * @param {Random} random
 * @returns {Plan}
 * @throws {Error} When no plan works.
 */
const createPlan = (settings, random) => {
  // The main path can run into a dead end, and then another one is planned.
  for (let failures = 0; failures < MAX_FAILURES; failures += 1) {
    const plan = new Planner(settings, random, failures).create();
    if (plan !== null) {
      return plan;
    }
  }
  throw new Error(`No dungeon found for ${JSON.stringify(settings)}`);
};

export default createPlan;
