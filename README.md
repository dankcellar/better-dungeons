# better-dungeons

Better dungeons is a fast seedable procedural dungeon generator that currently creates an open floor plan type of dungeon. To do this it first generates a cellular automata cave and begins to simulate life. Once finished, rectangular rooms are created within the cave to fit available space, then dedicated hallway carving runs to connect every room, and finally the leftover cave becomes wall.

Tile values in `dungeon.grid`, which is read as `grid[y][x]`:

- `0`: open cave (only during generation steps, never in the finished dungeon)
- `1`: wall
- `2`: room
- `3`: hallway (at least 2 tiles wide)

Rooms and hallways follow these rules:

- `dungeon.roomIndexes` has the same shape as `dungeon.grid`. It holds the index into `dungeon.rooms` for every room tile, and `-1` everywhere else.
- Every room is one connected area that fits at least the minimum room size. A hallway that crosses a room keeps the room's tiles as `2`, and its full route is still listed in `dungeon.paths`.
- Hallways never walk through walls or cut corners. If two rooms have no open route between them, a tunnel is dug to join their caves. If the only open route is one tile wide somewhere, that spot is widened.
- Room and hallway tiles never touch only at a corner. The few hallway tiles added to close such a gap are not part of any path.
- `dungeon.roomCenters` holds the tile closest to the middle of each room, and it is always inside that room.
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

`createDungeon(gridWidth, gridLength, percentWalls, minRoomWidth, minRoomLength, seed)` returns the finished dungeon.

| Argument | Value |
| --- | --- |
| `gridWidth`, `gridLength` | Whole number of tiles, 0 or more |
| `percentWalls` | Chance for a tile to start as a wall, from `0` to `1` |
| `minRoomWidth`, `minRoomLength` | Smallest room size, 0 or more. Fractions are rounded up |
| `seed` | Any string or number. The same arguments and seed always give the same dungeon, also when the seed is left out |

Numbers can also be passed as numeric strings. A missing or out-of-range value throws an error that names the argument.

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

## TODO

- Option to prefer more cave or room like features
- Generate interior walls and doors within rooms
- Better room creation for more negative space
- Add pre-made rooms
