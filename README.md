# better-dungeons

Better dungeons creates dungeons for games. You tell it how many rooms you want and how large they can be, and it builds a map around them: themed rooms with walls, doors and columns of their own, hallways that lead from entrance to entrance, and a way from a start to an end. The same options and seed always give the same dungeon, in every browser and version of Node.js.

Check out the [better-dungeons interactive demo](https://dankcellar.github.io/better-dungeons/)

[![npm](https://img.shields.io/npm/v/better-dungeons.svg)](https://www.npmjs.com/package/better-dungeons)
[![npm](https://img.shields.io/npm/dt/better-dungeons.svg)](https://www.npmjs.com/package/better-dungeons)
[![CI](https://github.com/dankcellar/better-dungeons/actions/workflows/ci.yml/badge.svg)](https://github.com/dankcellar/better-dungeons/actions/workflows/ci.yml)

```bash
npm install better-dungeons
```

The package has no dependencies, includes TypeScript types, and runs in Node.js 18 or newer and in browsers. It is an ES module, so load it with `import`.

Do you use version 5? The [changelog](CHANGELOG.md) shows what to change.

## Example

```js
import { createDungeon } from "better-dungeons";

const dungeon = createDungeon({ rooms: 12, theme: "crypt", seed: "my seed" });

// Print the map.
const symbols = { 1: "#", 2: " ", 3: ".", 4: "+", 5: "o" };
console.log(dungeon.grid.map((row) => row.map((tile) => symbols[tile]).join("")).join("\n"));

// Name the rooms on the way from the start to the end.
console.log(dungeon.mainPath.map((room) => dungeon.rooms[room].name));
```

## Options

`createDungeon(options)` returns a finished dungeon. Every option can be left out.

| Option | Default | Value |
| --- | --- | --- |
| `rooms` | `20` | Number of rooms, up to 1,000. The dungeon always has exactly this many |
| `minRoomSize` | `5` | The shortest side that a room can have, from 5 to 100 tiles |
| `maxRoomSize` | `21` | The longest side that a room can have, up to 100 tiles. When it is left out, a `minRoomSize` above 21 raises it |
| `theme` | `"mixed"` | The [style of the rooms](#themes): `"mixed"`, `"plain"` or a single theme |
| `layout` | `"path"` | The [way the dungeon leads](#layouts): `"path"`, `"loops"` or `"ring"` |
| `seed` | random | Any string or finite number |

There is no option for the size of the map. It is always as large as its rooms and hallways need. An option with an unknown name or a wrong value throws an error that says what is allowed. The package also exports the lists `THEMES` and `LAYOUTS`, for example for a menu.

A dungeon with 20 rooms takes a few hundredths of a second, and one with 1,000 rooms takes several seconds, or longer with only very large rooms.

### Layouts

- `path` leads from a start to an end, with other rooms on the side. There is only one way to every room.
- `loops` also leads from a start to an end, but some hallways lead around, so there is more than one way. There is about one loop for every 8 rooms, and always at least one. A map with only small rooms, or only the large rooms of a single theme, can have fewer. It needs at least 4 rooms.
- `ring` leads all the way round and back to the start, with the end about halfway. It needs at least 3 rooms.

### Themes

There are over 1,200 pre-made rooms in 8 themes: `castle`, `garrison`, `crypt`, `temple`, `arcane`, `depths`, `wilds` and `rogues`. Each room is the floor plan of a real place, such as a throne room, a cell block, a cloister or a mine. Three quarters of the rooms are exact mirror images of themselves, such as throne rooms, chapels and tombs. Most of the others are irregular on purpose, such as caves, back alleys and quarters that grew over time.

- `mixed` divides the map into areas, and each one has its own theme. 20 rooms have about two areas, larger maps have more, and very small ones have only one. The themes change in steps that make sense, for example from the wilds to a crypt to a temple.
- The name of a theme gives every room that theme.
- `plain` has simple rooms without names, doors and columns.

### Room sizes

The sides of pre-made rooms are 5, 8, 13 or 21 tiles without the outer wall, and the largest room is 13 by 21. `minRoomSize` and `maxRoomSize` choose which of them are used, so `minRoomSize` can be 13 at most. Every theme has rooms of every size, so with `theme: "crypt"`, `maxRoomSize: 8` makes a tight maze of small chambers, and `minRoomSize: 13` a crypt with only grand halls.

Plain rooms can have any sides from 5 to 100 tiles.

## The dungeon

A dungeon is plain data, so you can save it as JSON or send it to a worker.

| Property | Value |
| --- | --- |
| `grid` | The [tiles](#tiles), read as `grid[y][x]` |
| `width`, `height` | Size of the grid |
| `rooms` | All [rooms](#rooms) |
| `hallways` | All hallways, and doorways between two rooms that share a wall. Each has the indexes of its `rooms` and its `tiles` |
| `mainPath` | Indexes of the rooms on the way from the start to the end. In a ring, the way goes on from the end and back to the start |
| `start`, `end` | Index of the first and the final room |
| `roomIndexes` | The index of the room for every tile, or `-1`. Read as `roomIndexes[y][x]` |
| `options` | All options with their values, also the seed. `createDungeon(dungeon.options)` creates the same dungeon again |

### Tiles

`TILES`, which you can import from the package, has these values under the names `WALL`, `ROOM`, `HALLWAY`, `DOOR` and `COLUMN`.

- `1`: wall
- `2`: room
- `3`: hallway
- `4`: door, which belongs to a room
- `5`: support column, which is solid like a wall

### Rooms

| Property | Value |
| --- | --- |
| `name` | Name of a pre-made room, such as `"Banquet Hall"` |
| `theme` | Theme of the room |
| `kind` | What a pre-made room is for, such as `"kitchen"`, `"guard"` or `"tomb"`. See [all kinds](#kinds) |
| `x`, `y`, `width`, `height` | The floor without the outer wall |
| `center` | The room tile closest to the middle, for example to put a player or a monster on |
| `tiles` | All tiles that you can walk on, with the doors |

Plain rooms have the name and kind `null`.

## Room by room

`createDungeonSteps` takes the same options and yields a dungeon for every room that is added, for example to animate it. The last one is finished. Until the final room is there, `end` is the last room of the main path so far.

```js
import { createDungeonSteps } from "better-dungeons";

for (const dungeon of createDungeonSteps({ rooms: 12, seed: "my seed" })) {
  draw(dungeon.grid);
}
```

## What you can rely on

- You can walk from every room to every other room, and nothing is only connected at a corner.
- A hallway leads from entrance to entrance. It is 2 or 3 tiles wide, lies in the middle of an entrance where possible, and has at most two corners. Only the opening in the wall of a room can be a single tile wide.
- Hallways never cross each other or a room. A room beside the main path can open to the side of a hallway, or share a wall and a doorway with a room that it belongs to, such as a treasure vault behind a throne room.
- The first room is at the edge of the map. It is a gate, a pier or the mouth of a cave, and the final room is a place such as a throne room or a dragon's lair. If the theme has none that fits in the sizes that you chose, another room takes its place. A single room is a final room.
- Apart from a ring, there is only one way into the final room, and no hallway leads on from it.
- A hallway beside the main path ends at a room worth the way, such as a bedroom, a shrine or a treasure vault. Halls, dining rooms, guard posts and corridors are only at such a dead end when no other room of the size fits.
- A name only repeats when no unused room of the same size suits the place.
- A door is left out when another door is close by at the same hallway, because that looks like an airlock.

## How it works

1. A curve is planned for the main path: waves from one side of the map to the other, or a ring. Its length depends on the number of rooms and their sizes.
2. The rooms of the main path are placed along the curve. Each one is chosen, turned and mirrored so that a short hallway leads to it.
3. The other rooms are placed beside them, from the largest to the smallest. The space that they can use only grows when no place is left, which keeps the map compact.
4. Side rooms that nothing leads on from are looked at once more. If another drawing makes a better end, with a single entrance and a purpose, it takes the place.
5. Rooms and hallways are drawn into a grid that fits exactly around them.

## Adding a room

The rooms are drawn as text in the [src/rooms](src/rooms) folder, one file per theme. Each file sorts its rooms by [kind](#kinds):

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
- Decide what the room is for and where its main object would stand, such as a bed, an altar or a chest, and draw the walls around that. The object should be in sight from the entrance.
- Every inner wall needs a reason, such as a niche for a coffin, a pier between two beds or a cell with a door. No part of the floor should be a slit 1 tile wide, and a space behind a door needs at least 2x2 tiles.
- A room with one entrance is for the end of a hallway. Every theme needs some in all sizes up to 5x21, with the entrance on a short side and on a long side, and of a kind other than `gate`, `guard`, `link`, `hall` and `dining`.
- Make a room either an exact mirror image of itself, with its entrances, doors and columns, or clearly irregular. A room that is only almost symmetrical looks like a mistake.
- Leave out furniture and other objects, and check that the plan still makes sense when it is turned and mirrored. An entrance that nothing leads to stays a wall, so the plan has to make sense without it.
- A ring leads through its final room, so every theme needs some rooms of the kind `final` with entrances on two sides, best in each size that has final rooms.
- Any new drawing changes the maps of existing seeds.

### Kinds

The kind says what a room is for. The generator uses it to choose a room that suits its place on the map and the rooms around it.

| Kind | Rooms |
| --- | --- |
| `gate` | Where you arrive from outside. The first room of a map is one of these, if one fits |
| `final` | The climax of a map. The final room is one of these, if one fits |
| `guard` | Guard posts, defenses and traps |
| `link` | Corridors, stairs, galleries and other rooms that lead somewhere else |
| `hall` | Rooms where many people meet, and large open spaces |
| `dining` | Rooms to eat in |
| `kitchen` | Rooms to cook in |
| `store` | Cellars, armories and warehouses |
| `living` | Bedrooms, barracks and other rooms where people live |
| `water` | Baths, wells, springs and cisterns |
| `stable` | Rooms where people keep animals |
| `cells` | Prisons and cages |
| `shrine` | Chapels, altars and other places of worship |
| `tomb` | Graves and burial chambers |
| `study` | Libraries, offices and rooms to think in |
| `workshop` | Laboratories, forges, mills and mines |
| `vault` | Treasure and secrets |
| `lair` | Dens and nests |

## Development

There are no test files. `npm test` checks the types, prints a dungeon and builds the demo. To see the demo, run `npm run build:docs` and open `docs/index.html`. [AGENTS.md](AGENTS.md) says where things are and what to look out for.

## TODO

- Add treasure to rooms
- Add objects such as tables to pre-made rooms
