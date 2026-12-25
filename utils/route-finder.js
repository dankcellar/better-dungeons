// Extra cost of a turn, so hallways stay straight instead of forming stairs.
const TURN_COST = 5;

/**
 * Finds the cheapest route for a hallway that is two tiles wide. A route is a list
 * of 2x2 blocks that move one tile at a time. A block is named by the index of its
 * top left tile, which is y * width + x.
 *
 * Costs that were computed for one route are kept for the next one. That makes it
 * fast to grow a network, where every route adds more places to start from.
 */
export default class RouteFinder {
  /**
   * @param {ArrayLike<number>} blockCosts - Whole number cost of every block. A
   *   route never uses a block with cost 0. The costs may go down between routes,
   *   but not up. A later route can then cost slightly more than the cheapest one,
   *   because the costs that were already added up are kept.
   * @param {number} width - Width of the grid.
   */
  constructor(blockCosts, width) {
    this.blockCosts = blockCosts;
    this.steps = [1, width, -1, -width];
    // A state is a block together with the direction the route came from.
    this.totals = new Float64Array(blockCosts.length * 4).fill(Infinity);
    this.previous = new Int32Array(blockCosts.length * 4);
    // queue[total] holds the states to continue from.
    this.queue = [];
    this.touched = [];
  }

  /**
   * Forgets all starts and costs.
   */
  clear() {
    this.touched.forEach((state) => {
      this.totals[state] = Infinity;
    });
    this.touched = [];
    this.queue = [];
  }

  /**
   * Adds blocks that a route can start from.
   * @param {number[]} blocks - The blocks.
   */
  addStarts(blocks) {
    blocks.forEach((block) => {
      if (this.blockCosts[block] > 0) {
        this.steps.forEach((_, direction) => {
          this.addState(block * 4 + direction, 0, -1);
        });
      }
    });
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
   * Finds the cheapest route from any start to a target.
   * @param {function(number): boolean} isTarget - Tells if a block is a target.
   * @param {number} [maxTotal] - Highest cost of a route.
   * @returns {number[] | null} Blocks from start to target, or null.
   */
  find(isTarget, maxTotal = Infinity) {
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
            const cost = this.blockCosts[next];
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
