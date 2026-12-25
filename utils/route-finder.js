// Extra cost of a turn, so hallways stay straight instead of forming stairs.
const TURN_COST = 5;

/**
 * Finds the cheapest route for a hallway. A route is a list of square blocks of
 * tiles that move one tile at a time. A block is named by the index of its top left
 * tile, which is y * width + x.
 */
export default class RouteFinder {
  /**
   * @param {number} width - Width of the grid.
   * @param {number} length - Length of the grid.
   */
  constructor(width, length) {
    this.steps = [1, width, -1, -width];
    // A state is a block together with the direction the route came from.
    this.totals = new Float64Array(width * length * 4).fill(Infinity);
    this.previous = new Int32Array(width * length * 4);
    this.costs = new Int16Array(width * length).fill(-1);
    // queue[total] holds the states to continue from.
    this.queue = [];
    this.touched = [];
    this.touchedBlocks = [];
  }

  /**
   * Finds the cheapest route from any start to a target.
   * @param {number[]} starts - Blocks that the route can start from.
   * @param {function(number): boolean} isTarget - Tells if a block is a target.
   * @param {function(number): number} getBlockCost - Returns the whole number cost
   *   of a block, or 0 when no route can use it.
   * @param {number} [maxTotal] - Highest cost of a route.
   * @returns {number[] | null} Blocks from start to target, or null.
   */
  find(starts, isTarget, getBlockCost, maxTotal = Infinity) {
    this.clear();
    const getCost = (block) => {
      if (this.costs[block] === -1) {
        this.costs[block] = getBlockCost(block);
        this.touchedBlocks.push(block);
      }
      return this.costs[block];
    };
    starts.forEach((block) => {
      if (getCost(block) > 0) {
        this.steps.forEach((_, direction) => {
          this.addState(block * 4 + direction, 0, -1);
        });
      }
    });
    for (let total = 0; total < this.queue.length && total <= maxTotal; total += 1) {
      const states = this.queue[total] ?? [];
      while (states.length > 0) {
        const state = states.pop();
        // A state that was reached in a cheaper way is also queued there.
        if (this.totals[state] === total) {
          const block = Math.floor(state / 4);
          if (isTarget(block)) {
            return this.getRoute(state);
          }
          this.steps.forEach((step, direction) => {
            const next = block + step;
            const cost = getCost(next);
            if (cost > 0) {
              const turnCost = direction === state % 4 ? 0 : TURN_COST;
              this.addState(next * 4 + direction, total + cost + turnCost, state);
            }
          });
        }
      }
    }
    return null;
  }

  /**
   * Forgets the last search.
   */
  clear() {
    this.touched.forEach((state) => {
      this.totals[state] = Infinity;
    });
    this.touchedBlocks.forEach((block) => {
      this.costs[block] = -1;
    });
    this.touched = [];
    this.touchedBlocks = [];
    this.queue = [];
  }

  /**
   * Queues a state if this is the cheapest way to reach it so far.
   * @param {number} state - The state.
   * @param {number} total - Cost of the route up to and including the state.
   * @param {number} previous - The state before it, or -1 at a start.
   */
  addState(state, total, previous) {
    if (total >= this.totals[state]) {
      return;
    }
    if (this.totals[state] === Infinity) {
      this.touched.push(state);
    }
    this.totals[state] = total;
    this.previous[state] = previous;
    this.queue[total] ??= [];
    this.queue[total].push(state);
  }

  /**
   * Lists the blocks of a route.
   * @param {number} last - The last state of the route.
   * @returns {number[]} Blocks from start to end.
   */
  getRoute(last) {
    const route = [];
    for (let state = last; state !== -1; state = this.previous[state]) {
      route.push(Math.floor(state / 4));
    }
    return route.reverse();
  }
}
