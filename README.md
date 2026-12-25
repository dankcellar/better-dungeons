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

With the `doors` option, rooms also get [doors](#doors). With the `interiors` option, rooms also get [pre-made interiors](#interiors) with smaller side rooms and pillars.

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
| `options` | Optional object. `{ doors: true }` adds [doors](#doors), and `{ interiors: true }` adds doors and [pre-made interiors](#interiors). Both are off by default |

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

### Doors

```js
const dungeon = createDungeon(100, 100, 0.3, 5, 5, "my seed", { doors: true });
```

The rooms are the same as without doors. `dungeon.doors` lists the doors where hallways enter a room or lead straight from one room into the next. Hallways that cross the same straight side between two areas share one door. A door stands on the edge between two tiles, so it has no tile value of its own:

| Field | Value |
| --- | --- |
| `room` | Index into `dungeon.rooms` of the room the door belongs to |
| `otherRoom` | Index of the room on the other side, or `-1` for a hallway |
| `inside` | The one or two tiles of the room at the door |
| `outside` | The tiles on the other side. `outside[i]` is right next to `inside[i]` |

The rest of every room border counts as a wall, also where two open tiles meet there. In other words, two tiles side by side with different values in `dungeon.roomIndexes` are only connected if a door has one in `inside` and the other at the same position in `outside`. If your game has diagonal steps, allow one only where both ways around the corner are open, or it can slip past a door. Every room can still be reached through the doors without diagonal steps.

Some details of the map differ from the one without doors:

- Hallway tiles that no door leads to become wall.
- A hallway that runs half inside a room can be one tile wide outside of it.
- Two rooms, or two hallways, can touch only at a corner. There is never a door at such a spot.
- A route in `dungeon.paths` can cross the side of a room next to its door, instead of through it.

### Interiors

```js
const dungeon = createDungeon(100, 100, 0.3, 5, 5, "my seed", { interiors: true });
```

Most rooms get a pre-made interior, such as a closet in a corner, a row of cells, a vault behind a back room, pillars, niches or a round shape. About 1 in 10 rooms stays plain, and so does a room where no interior fits. This also turns on [doors](#doors), because side rooms need them. Passing `doors: false` together with `interiors: true` throws an error.

- The hallway tiles and the places of their doors are the same as with only `doors`. Interiors only change the inside of rooms, so a hallway can now lead into a side room.
- Every side room is a room of its own in `dungeon.rooms`, `dungeon.roomIndexes` and `dungeon.roomCenters`. The main room keeps its index, and side rooms are added at the end.
- The minimum room size applies before interiors are added. Side rooms and what is left of the main room can be smaller, but they are at least 2 tiles wide everywhere.
- Every side room has one door that leads to its main room, directly or through another side room. About half of the side rooms are dead ends, and the others also have a door to a hallway or to another room.
- Pillars and other solid parts are normal wall tiles, so they are no longer part of the room.
- The routes in `dungeon.paths` are made before the interiors. Tiles that became solid are left out, so a path can have gaps, and it can cross the side of a side room where there is no door.

The interiors are drawn as text in [utils/interiors.js](utils/interiors.js). They stretch, turn and mirror to fit a room. To add one, draw it there:

```
aaa.....
aaa.....
........
........
..#..#..
........
........
```

A `.` is the floor of the main room, `#` is solid, and each letter is a side room. Every space needs to be 2 tiles wide, also between a pillar and a wall. Only rows and columns that are the same as the one next to them can stretch. Any new drawing changes the interiors of existing seeds.

## TODO

- Option to prefer more cave or room like features
- Better room creation for more negative space
- Add more pre-made interiors
