/**
 * Turns a text into a number with the FNV-1a hash.
 * @param {string} text
 * @returns {number}
 */
const hash = (text) => {
  let result = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    result = Math.imul(result ^ text.charCodeAt(i), 0x01000193);
  }
  return result;
};

/** Random numbers that are always the same for the same seed. */
export default class Random {
  /** @param {string} seed */
  constructor(seed) {
    this.state = hash(seed);
  }

  /**
   * Returns the next number of the Mulberry32 generator.
   * @returns {number} From 0 to 1, without 1.
   */
  next() {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /**
   * @param {number} min
   * @param {number} max
   * @returns {number} A whole number from min to max.
   */
  integer(min, max) {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  /**
   * Picks an item. One with a higher weight is picked more often.
   * @template T
   * @param {readonly T[]} items - A list that is not empty.
   * @param {(item: T) => number} [getWeight]
   * @returns {T}
   */
  pick(items, getWeight = () => 1) {
    let left = this.next() * items.reduce((total, item) => total + getWeight(item), 0);
    return (
      items.find((item) => {
        left -= getWeight(item);
        return left < 0;
      }) ?? items[items.length - 1]
    );
  }

  /**
   * @template T
   * @param {readonly T[]} items
   * @returns {T[]} The items in a random order.
   */
  shuffle(items) {
    const shuffled = [...items];
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const other = this.integer(0, i);
      [shuffled[i], shuffled[other]] = [shuffled[other], shuffled[i]];
    }
    return shuffled;
  }
}
