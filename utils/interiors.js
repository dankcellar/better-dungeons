/**
 * Drawings of room interiors, with one character per tile:
 *
 *   .     floor of the room itself
 *   #     solid tile, such as a pillar or a cut corner
 *   a-z   a side room. Each letter becomes a room of its own, with a door
 *
 * A drawing stretches to the size of a room: a row that is the same as the one
 * next to it can repeat, and so can a column. Drawings are also turned and
 * mirrored, so one direction is enough. Every space has to be two tiles wide, also
 * between a pillar and a wall. A side room that touches the floor of the room gets
 * its door there, and any other side room is entered through one that does.
 */
const DRAWINGS = [
  // --- Side rooms ---
  // Closet in a corner
  `
  aaa..
  aaa..
  .....
  .....
  `,
  // Larger closet in a corner
  `
  aaaa....
  aaaa....
  aaaa....
  ........
  ........
  ........
  `,
  // Small back room
  `
  aa...
  aa...
  aa...
  aa...
  `,
  // Back room
  `
  aaa......
  aaa......
  aaa......
  aaa......
  `,
  // Vault behind a back room
  `
  aaabbb......
  aaabbb......
  aaabbb......
  aaabbb......
  `,
  // Chamber against the middle of a wall
  `
  ..aaaa..
  ..aaaa..
  ..aaaa..
  ........
  ........
  `,
  // Closets in two corners
  `
  aa..bb
  aa..bb
  ......
  ......
  `,
  // Larger closets in two corners
  `
  aaa....bbb
  aaa....bbb
  aaa....bbb
  ..........
  ..........
  ..........
  `,
  // Closets in opposite corners
  `
  aaa....
  aaa....
  .......
  .......
  ....bbb
  ....bbb
  `,
  // Rooms at both ends
  `
  aaa......bbb
  aaa......bbb
  aaa......bbb
  aaa......bbb
  `,
  // Row of cells
  `
  aaabbbccc
  aaabbbccc
  aaabbbccc
  .........
  .........
  .........
  `,
  // Long row of cells
  `
  aaabbbcccddd
  aaabbbcccddd
  aaabbbcccddd
  ............
  ............
  ............
  `,
  // Rooms on both sides of a passage
  `
  aaaabbbb
  aaaabbbb
  aaaabbbb
  ........
  ........
  ccccdddd
  ccccdddd
  ccccdddd
  `,
  // Free-standing vault with a walk around it
  `
  ........
  ........
  ..aaaa..
  ..aaaa..
  ..aaaa..
  ........
  ........
  `,
  // Two rooms that hook into each other
  `
  aaaaa..
  aaaaa..
  aa.....
  aa.....
  .......
  .......
  `,
  // Vault in the corner of a side room
  `
  aabbb....
  aabbb....
  bbbbb....
  bbbbb....
  .........
  .........
  .........
  `,

  // --- Shapes and pillars ---
  // Cut corners
  `
  #...#
  .....
  .....
  #...#
  `,
  // One cut end
  `
  ##...
  #....
  .....
  .....
  #....
  ##...
  `,
  // Rounded chamber
  `
  ##....##
  #......#
  ........
  ........
  #......#
  ##....##
  `,
  // Missing corner
  `
  ##...
  ##...
  .....
  .....
  .....
  `,
  // Missing corners on opposite sides
  `
  ##....
  ##....
  ......
  ......
  ....##
  ....##
  `,
  // Cross
  `
  ##....##
  ##....##
  ........
  ........
  ........
  ##....##
  ##....##
  `,
  // Recess at one end
  `
  ##...##
  ##...##
  .......
  .......
  .......
  `,
  // Pillar in the middle
  `
  .....
  .....
  ..#..
  .....
  .....
  `,
  // Two pillars
  `
  ........
  ........
  ..#..#..
  ........
  ........
  `,
  // Four pillars
  `
  ........
  ........
  ..#..#..
  ........
  ........
  ..#..#..
  ........
  ........
  `,
  // Pillared hall
  `
  ...........
  ...........
  ..#..#..#..
  ...........
  ...........
  ..#..#..#..
  ...........
  ...........
  `,
  // Row of pillars
  `
  ...........
  ...........
  ..#..#..#..
  ...........
  ...........
  `,
  // Niches along two walls
  `
  #..#..#..#
  ..........
  ..........
  ..........
  #..#..#..#
  `,
  // Niches along one wall
  `
  ..#..#..
  ........
  ........
  ........
  `,
  // Archway between two halves
  `
  ....#....
  ....#....
  .........
  .........
  ....#....
  ....#....
  `,
  // Half wall
  `
  ...#...
  ...#...
  .......
  .......
  `,
  // Winding passage
  `
  ...#.......
  ...#.......
  ...#...#...
  .......#...
  .......#...
  `,
  // Solid block in the middle
  `
  ........
  ........
  ..####..
  ..####..
  ........
  ........
  `,

  // --- Both ---
  // Pillars that lead to a room at the end
  `
  ...........aaa
  ...........aaa
  ..#..#..#..aaa
  ...........aaa
  ...........aaa
  ..#..#..#..aaa
  ...........aaa
  ...........aaa
  `,
  // Cut corners with a back room
  `
  #......aaa
  .......aaa
  .......aaa
  .......aaa
  #......aaa
  `,
  // Recess between two closets
  `
  aaa...bbb
  aaa...bbb
  .........
  .........
  .........
  ##.....##
  `,
  // Cross with rooms in two corners
  `
  aaa....bbb
  aaa....bbb
  aaa....bbb
  ..........
  ..........
  ..........
  ###....###
  ###....###
  `,

  // --- Long rooms ---
  // Pillars between two end rooms
  `
  aaaa...........bbbb
  aaaa...........bbbb
  aaaa..#..#..#..bbbb
  aaaa...........bbbb
  aaaa...........bbbb
  `,
  // Hall with a vault behind a back room
  `
  aaaa.........bbbbcccc
  aaaa.........bbbbcccc
  aaaa.........bbbbcccc
  aaaa.........bbbbcccc
  `,
  // Long row of niches
  `
  #..#..#..#..#..#
  ................
  ................
  ................
  #..#..#..#..#..#
  `,
  // Long winding passage
  `
  ...#.......#.......
  ...#.......#.......
  ...#...#...#...#...
  .......#.......#...
  .......#.......#...
  `,
  // Three halls in a row
  `
  ......#......#......
  ....................
  ....................
  ......#......#......
  `,

  // --- Large rooms ---
  // Rooms around crossing passages
  `
  aaaa..bbbb
  aaaa..bbbb
  aaaa..bbbb
  ..........
  ..........
  cccc..dddd
  cccc..dddd
  cccc..dddd
  `,
  // Rooms on both sides of a long passage
  `
  aaaabbbbcccc
  aaaabbbbcccc
  aaaabbbbcccc
  ............
  ............
  ddddeeeeffff
  ddddeeeeffff
  ddddeeeeffff
  `,
  // Rooms on three sides of a hall
  `
  aaaabbbbbcccc
  aaaabbbbbcccc
  aaaabbbbbcccc
  aaaa.....cccc
  dddd.....eeee
  dddd.....eeee
  dddd.....eeee
  dddd.....eeee
  `,
  // Great hall with rooms at both ends
  `
  aaaa..............bbbb
  aaaa..............bbbb
  aaaa..#..#..#..#..bbbb
  aaaa..............bbbb
  aaaa..............bbbb
  cccc..............dddd
  cccc..............dddd
  cccc..#..#..#..#..dddd
  cccc..............dddd
  cccc..............dddd
  `,
  // Rows of shelves
  `
  ..............
  ..............
  ..##..##..##..
  ..##..##..##..
  ..##..##..##..
  ..............
  ..............
  `,
  // Rooms beside a walk around a solid block
  `
  aaaabbbbcccc
  aaaabbbbcccc
  aaaabbbbcccc
  ............
  ............
  ..########..
  ..########..
  ............
  ............
  `,
  // Round hall
  `
  ####....####
  ##........##
  #..........#
  #..........#
  ............
  ............
  ............
  ............
  #..........#
  #..........#
  ##........##
  ####....####
  `,
  // Throne room
  `
  ##..........##
  #............#
  ..............
  ...#......#...
  ..............
  ..............
  ...#......#...
  ..............
  ..............
  ...#......#...
  ..............
  ..............
  `,
];

// A drawing is not stretched to more than this many times its size.
const MAX_STRETCH = 3;

/**
 * Splits a drawing into its rows.
 * @param {string} drawing - One of the drawings above.
 * @returns {string[]} Rows of the drawing.
 */
const parseDrawing = (drawing) => drawing.trim().split(/\s+/);

/**
 * Turns rows into columns, or columns into rows.
 * @param {string[]} lines - Rows or columns of a drawing.
 * @returns {string[]} The lines in the other direction.
 */
const transpose = (lines) =>
  Array.from(lines[0], (_, i) => lines.map((line) => line[i]).join(""));

/**
 * Turns and mirrors a drawing.
 * @param {string[]} rows - Rows of a drawing.
 * @returns {string[][]} The drawing in every direction that gives different text.
 */
const getDirections = (rows) => {
  const mirror = (lines) => lines.slice().reverse();
  const directions = [rows, transpose(rows)]
    .flatMap((lines) => [lines, mirror(lines)])
    .flatMap((lines) => [lines, transpose(mirror(transpose(lines)))]);
  return [...new Map(directions.map((lines) => [lines.join(), lines])).values()];
};

const LAYOUTS = DRAWINGS.map((drawing) => getDirections(parseDrawing(drawing)));

/**
 * Yields items in random order. Items with a higher weight tend to come first.
 * @param {Array<T>} items - The items.
 * @param {function(T): number} getWeight - Returns the weight of an item.
 * @param {function(): number} prng - Random number generator.
 * @yields {T} The next item.
 * @template T
 */
function* inRandomOrder(items, getWeight, prng) {
  const rest = items.slice();
  let total = rest.reduce((sum, item) => sum + getWeight(item), 0);
  while (rest.length > 0) {
    let position = prng() * total;
    let index = 0;
    while (position >= getWeight(rest[index])) {
      position -= getWeight(rest[index]);
      index += 1;
    }
    const [item] = rest.splice(index, 1);
    total -= getWeight(item);
    yield item;
  }
}

/**
 * Repeats lines of a drawing until it has the requested size. Only a line that is
 * the same as the one next to it can repeat. A symmetric drawing stays symmetric.
 * Different letters count as different, so a drawing with two matching side rooms
 * can stretch unevenly.
 * @param {string[]} lines - Rows or columns of a drawing.
 * @param {number} size - Number of lines to end up with.
 * @param {function(): number} prng - Random number generator.
 * @returns {string[] | null} The stretched lines, or null when they do not fit.
 */
const stretch = (lines, size, prng) => {
  if (size < lines.length || size > lines.length * MAX_STRETCH) {
    return null;
  }

  const last = lines.length - 1;
  const isSymmetric = lines.every((line, i) => line === lines[last - i]);
  // In a symmetric drawing, a line and its mirror image repeat together. Only
  // the equal lines around the center can repeat on their own.
  const isSingle = (i) =>
    !isSymmetric ||
    lines
      .slice(Math.min(i, last - i), Math.max(i, last - i) + 1)
      .every((line) => line === lines[i]);
  const repeatable = [...lines.keys()].filter(
    (i) => lines[i] === lines[i - 1] || lines[i] === lines[i + 1],
  );
  const single = repeatable.filter((i) => isSingle(i));

  const copies = lines.map(() => 1);
  let missing = size - lines.length;
  while (missing > 0) {
    const choices = missing === 1 ? single : repeatable;
    if (choices.length === 0) {
      return null;
    }
    const i = choices[Math.floor(prng() * choices.length)];
    const repeated = isSingle(i) ? [i] : [i, last - i];
    repeated.forEach((line) => {
      copies[line] += 1;
    });
    missing -= repeated.length;
  }
  return lines.flatMap((line, i) => new Array(copies[i]).fill(line));
};

/**
 * Yields interiors in random order, stretched to the size of a room. Larger
 * drawings tend to come first, because they fit fewer rooms.
 * @param {number} width - Width of the room.
 * @param {number} length - Length of the room.
 * @param {function(): number} prng - Random number generator.
 * @yields {string[]} Rows of the interior, read as interior[y][x].
 */
export default function* getInteriors(width, length, prng) {
  const getArea = ([rows]) => rows.length * rows[0].length;
  for (const directions of inRandomOrder(LAYOUTS, getArea, prng)) {
    for (const layout of inRandomOrder(directions, () => 1, prng)) {
      const rows = stretch(layout, length, prng);
      const columns = rows && stretch(transpose(rows), width, prng);
      if (columns) {
        yield transpose(columns);
      }
    }
  }
}
