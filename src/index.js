/** @import { Dungeon } from "../index.js" */
/** @import { Settings } from "./types.js" */
import drawDungeon from "./draw.js";
import getSettings from "./options.js";
import createPlan from "./planner.js";
import Random from "./random.js";

export { LAYOUTS } from "./options.js";
export { THEMES } from "./themes.js";
export { TILES } from "./tiles.js";

// See index.d.ts for what these do.

/** @type {typeof import("../index.js").createDungeon} */
export const createDungeon = (options = {}) => {
  const settings = getSettings(options);
  return drawDungeon(createPlan(settings, new Random(String(settings.seed))), settings);
};

/**
 * @param {Settings} settings
 * @returns {Generator<Dungeon, void, void>}
 */
const drawSteps = function* drawSteps(settings) {
  const plan = createPlan(settings, new Random(String(settings.seed)));
  for (let count = 1; count <= plan.rooms.length; count += 1) {
    yield drawDungeon(plan, settings, count);
  }
};

/** @type {typeof import("../index.js").createDungeonSteps} */
export const createDungeonSteps = (options = {}) => drawSteps(getSettings(options));
