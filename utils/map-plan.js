// The number of main rooms that share a theme. Small rooms next to them join later.
const MIN_AREA_ROOMS = 5;

// Extra hallways add loops to the map: the chance for each possible one, the most
// tiles it can cross, and the most steps of the main path between its rooms.
const LOOP_CHANCE = 0.5;
const MAX_LOOP_GAP = 21;
const MAX_LOOP_STEPS = 2;

// Themes that go well next to each other, so a map changes step by step, for
// example from a cave to a crypt to a temple.
const THEME_PAIRS = [
  ["castle", "garrison"],
  ["castle", "temple"],
  ["castle", "arcane"],
  ["garrison", "rogues"],
  ["garrison", "depths"],
  ["crypt", "temple"],
  ["crypt", "arcane"],
  ["crypt", "depths"],
  ["crypt", "wilds"],
  ["temple", "arcane"],
  ["depths", "rogues"],
  ["depths", "wilds"],
  ["wilds", "rogues"],
];

/**
 * Counts the tiles that a hallway between two floors has to cross at least.
 * @param {{x: number, y: number, width: number, length: number}} a - A floor.
 * @param {{x: number, y: number, width: number, length: number}} b - Another floor.
 * @returns {number} The number of tiles, sideways and downwards together.
 */
const getGap = (a, b) =>
  Math.max(0, a.x - b.x - b.width, b.x - a.x - a.width) +
  Math.max(0, a.y - b.y - b.length, b.y - a.y - a.length);

/**
 * Picks a random item of a list.
 * @template T
 * @param {T[]} items - A list that is not empty.
 * @param {function(): number} random - Returns a number from 0 to 1, without 1.
 * @returns {T} One of the items.
 */
const pick = (items, random) => items[Math.floor(random() * items.length)];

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
 * Joins all rooms with as little hallway as possible. The final room is joined
 * last, so it is a dead end and no way to another room leads through it.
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
 * Finds a room at the edge of the map that is far away from the final room.
 * @param {Array<Object>} floors - Floors of the rooms.
 * @param {Array<Array<number>>} joined - Result of joinRooms().
 * @param {number} final - Index of the final room.
 * @param {{width: number, length: number}} map - Size of the map.
 * @returns {number} Index of the start room.
 */
const findStart = (floors, joined, final, map) => {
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
  const far = order.filter((room) => distances[room] >= 0.75 * farthest);
  const getEdgeDistance = ({ x, y, width, length }) =>
    Math.min(x, y, map.width - x - width, map.length - y - length);
  return getLowest(far, (room) => getEdgeDistance(floors[room]))[0];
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
 * @param {function(string, boolean, boolean): number} countRooms - Tells how many
 *   suitable first and final rooms a theme has for this map.
 * @param {function(): number} random - Returns a number from 0 to 1, without 1.
 * @returns {string[]} The theme of every area.
 */
const chooseThemes = (areaParents, finalArea, countRooms, random) => {
  const themes = areaParents.map(() => null);
  const allThemes = [...new Set(THEME_PAIRS.flat())];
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
    const suitable =
      next === undefined
        ? allThemes
        : THEME_PAIRS.filter((pair) => pair.includes(next)).map(([a, b]) =>
            a === next ? b : a,
          );
    const getLack = (theme) =>
      -countRooms(theme, area === 0, area === finalArea);
    const getUses = (theme) => themes.filter((other) => other === theme).length;
    themes[area] = pick(
      getLowest(getLowest(suitable, getLack), getUses),
      random,
    );
  });
  return themes;
};

/**
 * Chooses more pairs of rooms for a hallway, so there is more than one way around the
 * map. The rooms are close to each other and about as far along the main path, so no
 * hallway skips a large part of it. None of them leads to the final room.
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
  return floors.flatMap((_, from) =>
    near[from]
      .filter((to) => isPossible(from, to) && !isRoomBetween(from, to))
      .filter(() => random() < LOOP_CHANCE)
      .map((to) => ({ from, to })),
  );
};

/**
 * Plans how to walk through a map, before its rooms are chosen.
 * @param {Array<{x: number, y: number, width: number, length: number}>} floors -
 *   Floors of the rooms, from the largest to the smallest.
 * @param {{width: number, length: number}} map - Size of the map.
 * @param {function(string | null, string, Object): boolean} hasRoom - Tells if a
 *   theme, or any theme for null, has a room of a kind that fits on a floor.
 * @param {function(): number} random - Returns a number from 0 to 1, without 1.
 * @returns {Object} The plan.
 */
const planMap = (floors, map, hasRoom, random) => {
  // The largest room where a final room fits.
  const final = Math.max(
    0,
    floors.findIndex((floor) => hasRoom(null, "final", floor)),
  );
  const joined = joinRooms(floors, final);
  const start = findStart(floors, joined, final, map);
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
  const themes = chooseThemes(
    areaParents,
    areas[final],
    (theme, isFirst, isLast) =>
      Number(isFirst && hasRoom(theme, "gate", floors[start])) +
      Number(isLast && hasRoom(theme, "final", floors[final])),
    random,
  );
  const loops = chooseLoops(floors, joined, progress, final, random);
  loops.forEach(({ from, to }) => {
    joined[from].push(to);
    joined[to].push(from);
  });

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
    themes: areas.map((area) => themes[area]),
  };
};

export default planMap;
