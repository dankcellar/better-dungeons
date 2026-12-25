/**
 * Picks a random item of a list.
 * @template T
 * @param {T[]} items - A list that is not empty.
 * @param {function(): number} random - Returns a number from 0 to 1, without 1.
 * @returns {T} One of the items.
 */
const pick = (items, random) => items[Math.floor(random() * items.length)];

export default pick;
