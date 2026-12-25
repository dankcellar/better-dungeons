# better-dungeons

Better dungeons is a fast seedable procedural dungeon generator that currently creates an open floor plan type of dungeon. To do this it first generates a cellular automata cave and begins to simulate life. Once finished, rectangular rooms are created within the cave to fit available space, then dedicated hallway carving runs to connect every room, and finally the leftover cave becomes wall. With the `premadeRooms` option, the cave is filled with [named, pre-made rooms](#pre-made-rooms) instead.

Tile values in `dungeon.grid`, which is read as `grid[y][x]`:

- `0`: open cave (only during generation steps, never in the finished dungeon)
- `1`: wall
- `2`: room
- `3`: hallway (at least 2 tiles wide, except at the entrance of a [pre-made room](#pre-made-rooms))
- `4`: door (only with [pre-made rooms](#pre-made-rooms))
- `5`: support column, which is solid like a wall (only with [pre-made rooms](#pre-made-rooms))

Rooms and hallways follow these rules:

- `dungeon.roomIndexes` has the same shape as `dungeon.grid`. It holds the index into `dungeon.rooms` for every room tile and door, and `-1` everywhere else.
- Every room is one connected area that fits at least the minimum room size. A hallway that crosses a room keeps the room's tiles as `2`, and its full route is still listed in `dungeon.paths`.
- Hallways never walk through walls or cut corners. If two rooms have no open route between them, a tunnel is dug to join their caves. If the only open route is one tile wide somewhere, that spot is widened. Hallways between [pre-made rooms](#pre-made-rooms) take the cheapest way, which can also be a tunnel.
- Room and hallway tiles never touch only at a corner. The few hallway tiles added to close such a gap are not part of any path.
- `dungeon.roomCenters` holds the tile closest to the middle of each room. It is always inside that room and never a door.
- If the cave has space for a room of the minimum size, the dungeon has at least one room. If not, `dungeon.rooms` is empty and the whole grid is wall.

Check out the [better-dungeons interactive demo](https://dankcellar.github.io/better-dungeons/)

[![npm](https://img.shields.io/npm/v/better-dungeons.svg)](https://www.npmjs.com/package/better-dungeons)
[![npm](https://img.shields.io/npm/dt/better-dungeons.svg)](https://www.npmjs.com/package/better-dungeons)
[![CI](https://github.com/dankcellar/better-dungeons/actions/workflows/ci.yml/badge.svg)](https://github.com/dankcellar/better-dungeons/actions/workflows/ci.yml)

```bash
npm install better-dungeons
```

The package has no dependencies, includes TypeScript types, and runs in Node.js 18 or newer and in browsers. It is an ES module, so load it with `import`.

## Example

```js
import { createWriteStream } from "fs";
import createDungeon from "better-dungeons";

const dungeon = createDungeon(100, 100, 0.3, 5, 5, Date.now().toString());
const file = createWriteStream("dungeon.txt");
dungeon.grid.forEach(cell => {
  file.write(cell.join(",") + "\n");
});
file.end();
```

## API

`createDungeon(gridWidth, gridLength, percentWalls, minRoomWidth, minRoomLength, seed, options)` returns the finished dungeon.

| Argument | Value |
| --- | --- |
| `gridWidth`, `gridLength` | Whole number of tiles, 0 or more |
| `percentWalls` | Chance for a tile to start as a wall, from `0` to `1` |
| `minRoomWidth`, `minRoomLength` | Smallest room size, 0 or more. Fractions are rounded up |
| `seed` | Any string or number. The same arguments and seed always give the same dungeon, also when the seed is left out |
| `options` | Optional object. `{ premadeRooms: true }` uses [pre-made rooms](#pre-made-rooms), which are off by default |

Numbers can also be passed as numeric strings. A missing or out-of-range number throws an error that names the argument, and so does an option with the wrong type. To use `options` without a seed, pass `undefined` as the seed.

`createDungeonSteps` takes the same arguments and returns a generator that runs one step at a time, for example to animate the generation:

```js
import { createDungeonSteps } from "better-dungeons";

const steps = createDungeonSteps(100, 100, 0.3, 5, 5, "my seed");
let step = steps.next();
while (!step.done) {
  draw(step.value.grid);
  step = steps.next();
}
draw(step.value.grid);
```

Every step yields the same dungeon object. To keep a history, store `step.value.grid`, because a grid is never changed after it was yielded. The finished dungeon is the return value, so a `for...of` loop does not see it.

## Pre-made rooms

```js
const dungeon = createDungeon(100, 100, 0.3, 5, 5, "my seed", { premadeRooms: true });
dungeon.roomNames[0]; // "Sluice Works"
```

The cave is filled with rooms from a set of 377 drawings in 8 themes: castle, garrison, crypt, temple, arcane, depths, wilds and rogues. Each one is the floor plan of a real place, such as a throne room, a cell block, a cloister or a mine. It brings its own walls, columns, doors and entrances, and hallways lead from entrance to entrance.

- `dungeon.roomNames` has the name of every room, in the same order as `dungeon.rooms`. A name only repeats when all others of its size are already on the map. Rooms that are not pre-made have the name `null`.
- Rooms are turned in steps of 90 degrees and mirrored at random. A room is a single entry in `dungeon.rooms`, even if it has walls and doors inside.
- Doors are tiles with the value `4`. They belong to their room in `dungeon.rooms` and `dungeon.roomIndexes`. An entrance without a door is a hallway tile.
- Columns are tiles with the value `5`. You cannot walk on them, so they are not in `dungeon.rooms`, and `dungeon.roomIndexes` is `-1` there.
- An entrance that no hallway leads to is a wall. A door at an entrance is left out when another one is close, so a short hallway never has a door at both ends.
- Some rooms get an extra hallway, so there can be more than one way around the map.
- An entrance, a door or a gap between two walls inside a room can be a single tile wide. Everywhere else, hallways are at least 2 tiles wide.

The sides of a room are 5, 8, 13 or 21 tiles without its outer wall. These are Fibonacci numbers, so 21 by 13 is a golden rectangle, and it is also the largest size. A map has only a few large rooms and many small ones. The lower the wall density, the more large rooms fit. With 0.3 or less, a map of 100 by 100 tiles usually has one of the largest. The minimum room size still applies, for example `8, 8` leaves out all rooms with a side of 5. If no pre-made room fits into the cave, the map gets normal rooms.

### Adding a room

The rooms are drawn as text in the [rooms](rooms) folder, one file per theme:

```js
"Banquet Hall": `
  #####..################
  #...#..#...........####
  #...+..+..o..o..o....##
  #####..+..............#
  .......#..............#
  .......#..............#
  #####..+..............#
  #...+..+..o..o..o....##
  #...#..#...........####
  #####..################
`,
```

- `.` is floor, `#` is solid, `+` is a door and `o` is a column. The outermost tiles are the outer wall, and an opening of 1 to 3 tiles in it is an entrance, with or without a door.
- Every room needs at least one entrance. An entrance is either all door or all floor, with floor right behind each of its tiles.
- The floor inside the outer wall has to be 5x5, 5x8, 8x8, 5x13, 8x13, 5x21, 13x13, 8x21 or 13x21 tiles. One direction is enough.
- All floor has to be connected, and two open tiles must not touch only at a corner.
- A column needs floor on all four sides. A wall has to be attached to the outer wall or enclose a room of its own. Use columns or piers of at least 2x2 tiles for everything that stands free.
- Leave out furniture and other objects, and check that the plan still makes sense when it is turned and mirrored.
- Any new drawing changes the maps of existing seeds that use pre-made rooms.

## TODO

- Option to prefer more cave or room like features
- Better room creation for more negative space
- Add treasure to rooms
- Add objects such as tables to pre-made rooms
