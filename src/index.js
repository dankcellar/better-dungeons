/** @import { Dungeon } from "../index.js" */
/** @import { Settings } from "./types.js" */
import drawDungeon from "./draw.js";
import getSettings from "./options.js";
import createPlan from "./planner.js";

export { LAYOUTS } from "./options.js";
export { THEMES } from "./drawings.js";
export { FURNITURE } from "./furniture.js";
export { TILES } from "./tiles.js";

// See index.d.ts for what these do.

/** @type {typeof import("../index.js").createDungeon} */
export const createDungeon = (options = {}) => drawDungeon(createPlan(getSettings(options)));

/**
 * @param {Settings} settings
 * @returns {Generator<Dungeon, void, void>}
 */
const drawSteps = function* drawSteps(settings) {
  const plan = createPlan(settings);
  for (let count = 1; count <= plan.rooms.length; count += 1) {
    yield drawDungeon(plan, count);
  }
};

// A generator only starts with the first step, so the options are checked before it.
/** @type {typeof import("../index.js").createDungeonSteps} */
export const createDungeonSteps = (options = {}) => drawSteps(getSettings(options));
