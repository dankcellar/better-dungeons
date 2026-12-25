import pick from "./pick.js";
import { THEMES, getMatchingThemes } from "./themes.js";
import { getGap } from "./tiles.js";

// The least number of main rooms that share a theme, if the map has enough rooms.
// Small rooms next to them join later.
const MIN_AREA_ROOMS = 5;

// The first room has at most this many tiles between its floor and the edge of the map,
// if possible. It can be this much further away when it has space for a gate.
const MAX_EDGE_DISTANCE = 8;

// The final room is one of the largest rooms that suit it. This is their share.
const FINAL_ROOM_SHARE = 0.25;

// How often the themes are chosen, to find some with a first and a final room that
// fit.
const THEME_TRIES = 8;

// Extra hallways add loops to the map: the chance for each possible one, the most
// tiles it can cross, and the most steps of the main path between its rooms.
const LOOP_CHANCE = 0.5;
const MAX_LOOP_GAP = 21;
const MAX_LOOP_STEPS = 2;

/**
 * Lists the items that have the lowest value.
 * @template T
 * @param {T[]} items - A list that is not empty.
 * @param {function(T): number} getValue - Returns the value of an item.
 * @returns {T[]} One or more of the items.
 */
const getLowest = (items, getValue) => {
  const values = items.map(getValue);
  const lowest = Math.min(...values);
  return items.filter((_, index) => values[index] === lowest);
};

/**
 * Finds the rooms that can be the final one: some of the largest that suit it. The
 * largest of all is only the final room on some maps, so it can also be something else.
 * @param {Array<Object>} floors - Floors of the rooms, from the largest to the smallest.
 * @param {function(Object): boolean} canBeFinal - Tells if a final room fits on a floor.
 * @returns {number[]} Indexes of one or more rooms.
 */
const findFinalRooms = (floors, canBeFinal) => {
  const suitable = [...floors.keys()].filter((room) => canBeFinal(floors[room]));
  return suitable.length === 0
    ? [0]
    : suitable.slice(0, Math.ceil(suitable.length * FINAL_ROOM_SHARE));
};

/**
 * Joins all rooms with as little hallway as possible. The final room is joined
 * last, so no way to another one of these rooms leads through it.
 * @param {Array<Object>} floors - Floors of the rooms.
 * @param {number} final - Index of the final room.
 * @returns {Array<Array<number>>} For every room the rooms it is joined with.
 */
const joinRooms = (floors, final) => {
  const joined = floors.map(() => []);
  if (floors.length < 2) {
    return joined;
  }
  const first = final === 0 ? 1 : 0;
  // The closest joined room of every room that is still alone.
  const closest = floors.map((floor) => ({
    room: first,
    gap: getGap(floor, floors[first]),
  }));
  const open = new Set(floors.keys());
  open.delete(first);
  while (open.size > 0) {
    const others = [...open].filter((room) => room !== final || open.size === 1);
    const next = others.reduce((best, room) =>
      closest[room].gap < closest[best].gap ? room : best,
    );
    const { room } = closest[next];
    joined[room].push(next);
    joined[next].push(room);
    open.delete(next);
    open.forEach((other) => {
      const gap = getGap(floors[other], floors[next]);
      if (gap < closest[other].gap) {
        closest[other] = { room: next, gap };
      }
    });
  }
  return joined;
};

/**
 * Walks from one room to all others.
 * @param {Array<Array<number>>} joined - Result of joinRooms().
 * @param {number} start - Index of the first room.
 * @returns {{order: number[], parents: number[]}} All rooms in the order they are
 *   reached, and for every room the one before it, or -1 for the first.
 */
const walk = (joined, start) => {
  const parents = joined.map(() => -1);
  const order = [start];
  // The list grows while it is read.
  for (let i = 0; i < order.length; i += 1) {
    joined[order[i]].forEach((next) => {
      if (next !== parents[order[i]]) {
        parents[next] = order[i];
        order.push(next);
      }
    });
  }
  return { order, parents };
};

/**
 * Picks a room near the edge of the map that is far away from the final room. It has
 * space for a gate, if there is such a room close enough to the edge.
 * @param {Array<Object>} floors - Floors of the rooms.
 * @param {Array<Array<number>>} joined - Result of joinRooms().
 * @param {number} final - Index of the final room.
 * @param {{width: number, length: number}} map - Size of the map.
 * @param {function(Object): boolean} canBeGate - Tells if a gate fits on a floor.
 * @param {function(): number} random - Returns a number from 0 to 1, without 1.
 * @returns {number} Index of the start room.
 */
const findStart = (floors, joined, final, map, canBeGate, random) => {
  const { order, parents } = walk(joined, final);
  const distances = floors.map(() => 0);
  order.slice(1).forEach((room) => {
    const { width, length } = floors[room];
    distances[room] =
      distances[parents[room]] +
      getGap(floors[room], floors[parents[room]]) +
      (width + length) / 2;
  });
  const farthest = Math.max(...distances);
  const getEdgeDistance = ({ x, y, width, length }) =>
    Math.min(x, y, map.width - x - width, map.length - y - length);
  // Lower is better. A room that is not among the farthest ones is only used when it is
  // closer to the edge or has space for a gate.
  const rate = (room) =>
    Math.max(MAX_EDGE_DISTANCE, getEdgeDistance(floors[room])) +
    (canBeGate(floors[room]) ? 0 : MAX_EDGE_DISTANCE) +
    (distances[room] >= 0.75 * farthest ? 0 : 1);
  const far = order.filter((room) => distances[room] >= 0.5 * farthest);
  return pick(getLowest(far, rate), random);
};

/**
 * Divides the rooms into areas of rooms that are joined.
 * @param {number[]} order - Rooms from walk().
 * @param {number[]} parents - Parents from walk().
 * @returns {{areas: number[], areaParents: number[]}} The area of every room, and
 *   for every area the one before it, or -1 for the area of the start room.
 */
const divideIntoAreas = (order, parents) => {
  // Rooms are collected from the ends of the map until there are enough.
  const counts = order.map(() => 1);
  const isAreaStart = order.map(() => false);
  order
    .slice(1)
    .reverse()
    .forEach((room) => {
      if (counts[room] >= MIN_AREA_ROOMS) {
        isAreaStart[room] = true;
      } else {
        counts[parents[room]] += counts[room];
      }
    });
  // Too few rooms are left around the start room, so they join the next area.
  if (counts[order[0]] < MIN_AREA_ROOMS) {
    const next = order.find((room) => isAreaStart[room]);
    if (next !== undefined) {
      isAreaStart[next] = false;
    }
  }

  const areas = order.map(() => 0);
  const areaParents = [-1];
  order.slice(1).forEach((room) => {
    areas[room] = areas[parents[room]];
    if (isAreaStart[room]) {
      areaParents.push(areas[room]);
      areas[room] = areaParents.length - 1;
    }
  });
  return { areas, areaParents };
};

/**
 * Gives every area a theme that goes well with the areas next to it.
 * @param {number[]} areaParents - Result of divideIntoAreas().
 * @param {number} finalArea - Area of the final room.
 * @param {function(string, number): number} countMissing - Tells how many of the
 *   special rooms of an area a theme does not have.
 * @param {function(): number} random - Returns a number from 0 to 1, without 1.
 * @returns {string[]} The theme of every area.
 */
const chooseThemes = (areaParents, finalArea, countMissing, random) => {
  const themes = areaParents.map(() => null);
  const joined = areaParents.map(() => []);
  areaParents.forEach((parent, area) => {
    if (parent !== -1) {
      joined[parent].push(area);
      joined[area].push(parent);
    }
  });
  const { order, parents } = walk(joined, finalArea);
  order.forEach((area) => {
    const next = themes[parents[area]];
    const suitable = next === undefined ? THEMES : getMatchingThemes(next);
    const getMissing = (theme) => countMissing(theme, area);
    const getUses = (theme) => themes.filter((other) => other === theme).length;
    themes[area] = pick(
      getLowest(getLowest(suitable, getMissing), getUses),
      random,
    );
  });
  return themes;
};

/**
 * Chooses more pairs of rooms for a hallway, so there is more than one way around the
 * map. The rooms are close to each other and about as far along the main path, so no
 * hallway skips a large part of it. None of them leads to the final room. The pairs are
 * also added to the joined rooms.
 * @param {Array<Object>} floors - Floors of the rooms.
 * @param {Array<Array<number>>} joined - Result of joinRooms().
 * @param {number[]} progress - For every room the step of the main path where the way
 *   to the room leaves it.
 * @param {number} final - Index of the final room.
 * @param {function(): number} random - Returns a number from 0 to 1, without 1.
 * @returns {Array<{from: number, to: number}>} The pairs.
 */
const chooseLoops = (floors, joined, progress, final, random) => {
  const near = floors.map((floor) =>
    [...floors.keys()].filter(
      (other) => getGap(floor, floors[other]) <= MAX_LOOP_GAP,
    ),
  );
  const isPossible = (from, to) =>
    to > from &&
    to !== final &&
    from !== final &&
    Math.abs(progress[from] - progress[to]) <= MAX_LOOP_STEPS &&
    // Rooms that are joined, also through one other room, are close enough.
    !joined[from].includes(to) &&
    !joined[from].some((other) => joined[other].includes(to));
  const isRoomBetween = (from, to) =>
    near[from].some(
      (other) =>
        other !== from &&
        other !== to &&
        getGap(floors[from], floors[other]) + getGap(floors[other], floors[to]) <=
          getGap(floors[from], floors[to]),
    );
  const loops = [];
  floors.forEach((_, from) => {
    near[from].forEach((to) => {
      if (
        isPossible(from, to) &&
        !isRoomBetween(from, to) &&
        random() < LOOP_CHANCE
      ) {
        loops.push({ from, to });
        joined[from].push(to);
        joined[to].push(from);
      }
    });
  });
  return loops;
};

/**
 * Plans how to walk through a map, before its rooms are chosen.
 * @param {Array<{x: number, y: number, width: number, length: number}>} floors -
 *   Floors of the rooms, from the largest to the smallest.
 * @param {{width: number, length: number}} map - Size of the map.
 * @param {string | null} theme - The theme of all rooms, or null to mix the themes.
 * @param {function(string | null, string, Object): boolean} hasRoom - Tells if a
 *   theme, or any theme for null, has a room of a kind that fits on a floor.
 * @param {function(): number} random - Returns a number from 0 to 1, without 1.
 * @returns {Object} The plan.
 */
const planMap = (floors, map, theme, hasRoom, random) => {
  const canBe = (kind) => (floor) => hasRoom(theme, kind, floor);
  const final = pick(findFinalRooms(floors, canBe("final")), random);
  const joined = joinRooms(floors, final);
  const start = findStart(floors, joined, final, map, canBe("gate"), random);
  const { order, parents } = walk(joined, start);

  const mainPath = [final];
  while (parents[mainPath[0]] !== -1) {
    mainPath.unshift(parents[mainPath[0]]);
  }
  const progress = floors.map(() => 0);
  order.slice(1).forEach((room) => {
    const step = mainPath.indexOf(room);
    progress[room] = step === -1 ? progress[parents[room]] : step;
  });

  const { areas, areaParents } = divideIntoAreas(order, parents);
  const specialRooms = [
    { area: areas[start], kind: "gate", floor: floors[start] },
    { area: areas[final], kind: "final", floor: floors[final] },
  ];
  const countMissing = (areaTheme, area) =>
    specialRooms.filter(
      (room) => room.area === area && !hasRoom(areaTheme, room.kind, room.floor),
    ).length;
  const choices =
    theme === null
      ? Array.from({ length: THEME_TRIES }, () =>
          chooseThemes(areaParents, areas[final], countMissing, random),
        )
      : [areaParents.map(() => theme)];
  const [areaThemes] = getLowest(choices, (choice) =>
    choice.map(countMissing).reduce((a, b) => a + b),
  );
  const loops = chooseLoops(floors, joined, progress, final, random);

  return {
    // Indexes of the rooms from the first to the final one.
    mainPath,
    // The main path first, then every other room after the one that leads to it.
    order: [...mainPath, ...order.filter((room) => !mainPath.includes(room))],
    // For every room the one that leads to it, or -1 for the first room.
    parents,
    // Pairs of rooms that get an extra hallway.
    loops,
    // For every room all rooms with a hallway to it.
    joined,
    // For every room the step of the main path where the way to the room leaves it.
    progress,
    // Index of the area and theme of every room.
    areas,
    themes: areas.map((area) => areaThemes[area]),
  };
};

export default planMap;
