# better-dungeons

Better dungeons is a fast seedable procedural dungeon generator that currently creates an open floor plan type of dungeon. To do this it first generates a cellular automata cave and begins to simulate life. Once finished, rectangular rooms are created within the cave to fit available space, then dedicated hallway carving runs to connect every room, and finally cave walls are smoothed around room boundaries.

Tile values in `dungeon.grid`:

- `0`: walkable floor
- `1`: wall
- `2`: room
- `3`: hallway (at least 2 tiles wide)

Rooms and hallways follow these rules:

- `dungeon.roomIndexes` has the same shape as `dungeon.grid`. It holds the index into `dungeon.rooms` for every room tile, and `-1` everywhere else.
- Every room is one connected area that fits at least the minimum room size. A hallway that crosses a room keeps the room's tiles as `2`, and its full route is still listed in `dungeon.paths`.
- Hallways never walk through walls or cut corners. If two rooms have no open route between them, a tunnel is dug to join their caves. If the only open route is one tile wide somewhere, that spot is widened.
- Room and hallway tiles never touch only at a corner.

Check out the [better-dungeons interactive demo](https://dankcellar.github.io/better-dungeons/)

[![npm](https://img.shields.io/npm/v/better-dungeons.svg)](https://www.npmjs.com/package/better-dungeons)
[![npm](https://img.shields.io/npm/dt/better-dungeons.svg)](https://www.npmjs.com/package/better-dungeons)
[![CI](https://github.com/dankcellar/better-dungeons/actions/workflows/ci.yml/badge.svg)](https://github.com/dankcellar/better-dungeons/actions/workflows/ci.yml)

```bash
npm install better-dungeons
```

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

## TODO

- Option to prefer more cave or room like features
- Generate interior walls and doors within rooms
- Better room creation for more negative space
- Add pre-made rooms
