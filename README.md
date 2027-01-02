# better-dungeons

Better dungeons creates dungeons for games. You tell it how many rooms you want and how large they can be, and it builds a map around them: themed and furnished rooms with walls, doors and columns of their own, hallways that lead from entrance to entrance, and a way from a start to an end. The same options and seed always give the same dungeon, in every browser and version of Node.js.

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

// Print the map, with a symbol for what is at the top of every tile.
const symbols = { 1: "#", 2: " ", 3: ".", 4: "+", 5: "o", 6: "~" };
const getSymbol = (tile) => symbols[tile.at(-1)] ?? "x";
console.log(dungeon.grid.map((row) => row.map(getSymbol).join("")).join("\n"));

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

There are over 1,200 pre-made rooms in 8 themes: `castle`, `garrison`, `crypt`, `temple`, `arcane`, `depths`, `wilds` and `rogues`. Each room is the floor plan of a real place, such as a throne room, a cell block, a cloister or a mine. Three quarters of the rooms are exactly symmetrical, with everything in them, such as throne rooms, chapels and tombs. The others are irregular on purpose, such as caves, back alleys and homes with rooms of different sizes.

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
| `grid` | Everything that is on each of the [tiles](#tiles), read as `grid[y][x]` |
| `width`, `height` | Size of the grid |
| `rooms` | All [rooms](#rooms) |
| `hallways` | All hallways, and doorways between two rooms that share a wall. Each has the indexes of its `rooms` and its `tiles` |
| `mainPath` | Indexes of the rooms on the way from the start to the end. In a ring, the way goes on from the end and back to the start |
| `start`, `end` | Index of the first and the final room |
| `roomIndexes` | The index of the room for every tile, or `-1`. Read as `roomIndexes[y][x]` |
| `options` | All options with their values, also the seed. `createDungeon(dungeon.options)` creates the same dungeon again |

### Tiles

`grid[y][x]` lists everything that is on a tile, from the bottom to the top. The values are those of the enum `TILES`, which you can import from the package. One tile is a square of 5 by 5 feet, as in Dungeons & Dragons.

| Value | Name | What it is |
| --- | --- | --- |
| 1 | `WALL` | Wall, with nothing else on the tile |
| 2 | `ROOM` | Floor of a room |
| 3 | `HALLWAY` | Floor of a hallway |
| 4 | `DOOR` | Door, which belongs to a room |
| 5 | `COLUMN` | Support column. It stands on the floor, but it is solid like a wall |
| 6 | `POOL` | Water instead of the floor |
| 7 | `LAVA` | Lava instead of the floor |
| 8 | `PIT` | Hole in the floor |
| 101 to 907 | | [Furniture](#furniture), such as `CHEST` or `TABLE` |

A chest stands on the floor of a room, so its tile is both:

```js
import { createDungeon, TILES } from "better-dungeons";

const { grid } = createDungeon();
// grid[y][x] is a list such as
// [TILES.ROOM]                           the free floor of a room
// [TILES.ROOM, TILES.CHEST]              a chest on the floor
// [TILES.ROOM, TILES.RUG, TILES.TABLE]   a table on a rug
// [TILES.POOL, TILES.BOAT]               a boat on the water

const hasChest = (x, y) => grid[y][x].includes(TILES.CHEST);

// Add what else is in the way in your game, such as TILES.STATUE.
const OBSTACLES = [TILES.WALL, TILES.COLUMN, TILES.POOL, TILES.LAVA, TILES.PIT];
const isWalkable = (x, y) => !OBSTACLES.some((value) => grid[y][x].includes(value));
```

The first value is always the ground: a wall, the floor of a room or a hallway, a door, or a pool, lava or a pit instead of the floor. What stands there follows, so a tile with a chest is still walkable floor. A bridge counts as floor: `[TILES.ROOM, TILES.BRIDGE]`.

To show a dungeon with your own 2D tiles, draw one for every value in the list:

```js
grid.forEach((row, y) => {
  row.forEach((tile, x) => {
    tile.forEach((value) => drawPicture(pictures[value], x, y));
  });
});
```

### Rooms

| Property | Value |
| --- | --- |
| `name` | Name of a pre-made room, such as `"Banquet Hall"` |
| `theme` | Theme of the room |
| `kind` | What a pre-made room is for, such as `"kitchen"`, `"guard"` or `"tomb"`. See [all kinds](#kinds) |
| `x`, `y`, `width`, `height` | The floor without the outer wall |
| `center` | The free room tile closest to the middle, for example to put a player or a monster on |
| `tiles` | All tiles of the room without its walls. Columns and furniture stand on some of them |
| `furniture` | Every piece of [furniture](#furniture) with its size and direction |

Plain rooms have the name and kind `null`, and no furniture.

### Furniture

Every pre-made room is furnished for what it is: a mess hall has long tables and benches, a throne room a throne on a dais with a carpet, and a dragon's lair a nest in a heap of gold. The grid says which furniture is on a tile, and every piece fills whole tiles. Many are larger than one tile, so `room.furniture` also lists them as a whole:

| Property | Value |
| --- | --- |
| `type` | What it is, such as `TILES.TABLE` |
| `x`, `y`, `width`, `height` | The tiles that it stands on |
| `facing` | Where its front is: `"north"`, `"east"`, `"south"` or `"west"`. A bed has its foot there, and a chair its seat |
| `isFlat` | Whether it lies flat on the floor, so that other pieces can stand on it, such as a rug, stairs or a bridge |

The pieces are listed from the bottom to the top, so a rug comes before the table on it. Rugs and other flat pieces go on below furniture and columns, and a pool goes on below a boat. To show a whole piece with a single picture, draw the picture with its front at the bottom, and turn it to the side that `facing` says.

```js
// Find all treasure chests.
const chests = dungeon.rooms.flatMap(({ furniture }) =>
  furniture.filter(({ type }) => type === TILES.CHEST),
);
```

These are all types of furniture, with the sizes that the rooms use: how many tiles a piece is wide, seen from its front, and how many it is deep. The symbols are for [adding a room](#adding-a-room).

| Furniture | Values | Sizes | Symbols |
| --- | --- | --- | --- |
| Instead of the floor | 6 `POOL`<br>7 `LAVA`<br>8 `PIT` | 1–21 x 1–5<br>1–15 x 1–3<br>1–11 x 1–7 | `~`<br>`%`<br>`V` |
| To sit and work at | 101 `CHAIR`<br>102 `STOOL`<br>103 `BENCH`<br>104 `THRONE`<br>105 `TABLE`<br>106 `DESK`<br>107 `COUNTER`<br>108 `WORKBENCH`<br>109 `ALCHEMY_TABLE`<br>110 `LECTERN` | 1 x 1<br>1 x 1<br>1–7 x 1<br>1–3 x 1–2<br>1–11 x 1–4<br>1–3 x 1<br>1–9 x 1<br>1–5 x 1<br>1–4 x 1<br>1 x 1 | `c`<br>`s`<br>`b`<br>`T`<br>`t`<br>`d`<br>`-`<br>`w`<br>`y`<br>`L` |
| Beds and graves | 201 `BED`<br>202 `BUNK_BED`<br>203 `BEDROLL`<br>204 `COFFIN`<br>205 `SARCOPHAGUS`<br>206 `GRAVE`<br>207 `URN`<br>208 `BONES` | 1–2 x 2<br>1 x 2<br>1 x 2<br>1 x 2<br>1–2 x 2–4<br>1 x 2<br>1 x 1<br>1–3 x 1–3 | `B`<br>`K`<br>`r`<br>`f`<br>`S`<br>`G`<br>`u`<br>`x` |
| To keep things in | 301 `CHEST`<br>302 `GOLD`<br>303 `BARREL`<br>304 `CRATE`<br>305 `SACK`<br>306 `BOOKCASE`<br>307 `SHELF`<br>308 `CABINET`<br>309 `WEAPON_RACK`<br>310 `ARMOR`<br>311 `MIRROR` | 1–2 x 1<br>1–6 x 1–3<br>1 x 1<br>1 x 1<br>1 x 1<br>1–8 x 1<br>1–9 x 1<br>1–3 x 1<br>1–5 x 1<br>1 x 1<br>1–4 x 1 | `C`<br>`$`<br>`l`<br>`q`<br>`z`<br>`k`<br>`h`<br>`v`<br>`W`<br>`a`<br>`O` |
| With fire, to cook and to forge | 401 `FIREPLACE`<br>402 `OVEN`<br>403 `CAULDRON`<br>404 `CAMPFIRE`<br>405 `FORGE`<br>406 `ANVIL`<br>407 `MILLSTONE`<br>408 `MACHINE` | 1–5 x 1<br>1–3 x 1–3<br>1–2 x 1–2<br>1–3 x 1–3<br>2–4 x 1–4<br>1 x 1<br>1–3 x 1–3<br>1–4 x 1–4 | `F`<br>`E`<br>`p`<br>`*`<br>`H`<br>`J`<br>`M`<br>`m` |
| Grand things | 501 `ALTAR`<br>502 `STATUE`<br>503 `ORGAN`<br>504 `CRYSTAL`<br>505 `TELESCOPE`<br>506 `PORTAL` | 1–5 x 1–3<br>1–4 x 1–4<br>3–6 x 1–2<br>1–3 x 1–3<br>1–3 x 1–3<br>1–5 x 1 | `A`<br>`I`<br>`R`<br>`D`<br>`>`<br>`n` |
| With water | 601 `FOUNTAIN`<br>602 `WELL`<br>603 `BATHTUB`<br>604 `PRIVY`<br>605 `TROUGH`<br>606 `BOAT` | 1–4 x 1–4<br>1–3 x 1–3<br>1–2 x 2–3<br>1 x 1<br>1–5 x 1<br>1–3 x 2–8 | `@`<br>`Q`<br>`N`<br>`P`<br>`j`<br>`U` |
| In caves and dens | 701 `MUSHROOM`<br>702 `PLANT`<br>703 `LOG`<br>704 `NEST`<br>705 `RUBBLE`<br>706 `ORE`<br>707 `HAY`<br>708 `STALAGMITE`<br>709 `WEB` | 1–3 x 1–3<br>1–3 x 1–3<br>1–2 x 2–6<br>1–5 x 1–4<br>1–3 x 1–3<br>1–6 x 1–3<br>1–4 x 1–4<br>1–2 x 1–2<br>1–3 x 1–3 | `!`<br>`?`<br>`[`<br>`e`<br>`,`<br>`<`<br>`;`<br>`i`<br>`&` |
| To fight and to lock up | 801 `BALLISTA`<br>802 `BARRICADE`<br>803 `TRAINING_DUMMY`<br>804 `CAGE`<br>805 `TORTURE_RACK`<br>806 `CART` | 1–3 x 1–3<br>1–5 x 1<br>1 x 1<br>1–3 x 1–3<br>1–2 x 2–3<br>1–2 x 2–4 | `}`<br>`/`<br>`Y`<br>`X`<br>`Z`<br>`g` |
| To walk on | 901 `STAIRS`<br>902 `HATCH`<br>903 `RUG`<br>904 `DAIS`<br>905 `BRIDGE`<br>906 `RAILS`<br>907 `MAGIC_CIRCLE` | 2–8 x 1–6<br>1–2 x 1–2<br>1–21 x 1–6<br>1–13 x 1–13<br>1–4 x 1–9<br>2–21 x 1<br>3–9 x 3–9 | `^`<br>`:`<br>`=`<br>`_`<br>`]`<br>`\|`<br>`(` |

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
- Furniture is never in the way of a door or an opening, and you can walk to every free tile without climbing over it.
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
  ##...##################
  #....vvv.ll@ll.vvv#lhh#
  #.................+..w#
  #....cccccccccc..F#..w#
  ....cttttttttttc.F#.EE#
  ....cttttttttttc.F#.EE#
  #....cccccccccc..F#..w#
  #.................+..w#
  #....vvv.ll@ll.vvv#lhh#
  ##...##################
`,
```

- `.` is floor, `#` is solid, `+` is a door and `o` is a column. All other symbols are [furniture](#furniture) that stands on the floor. The outermost tiles are the outer wall, and an opening of 1 to 3 tiles in it is an entrance, with or without a door.
- Every room needs at least one entrance. An entrance is either all door or all floor, with floor right behind each of its tiles.
- The floor inside the outer wall has to be 5x5, 5x8, 8x8, 5x13, 8x13, 5x21, 13x13, 8x21 or 13x21 tiles. One direction is enough.
- All floor has to be connected, and two open tiles must not touch only at a corner.
- A column needs floor on all four sides. A wall has to be attached to the outer wall, continue a counter, or enclose a room of its own. Everything else that stands free is a column or furniture.
- Decide what the room is for and where its main object stands, such as a bed, an altar or a chest, and draw the rest around that. The object should be in sight from the entrance.
- Use walls inside a room only to separate things, such as a cell with a door, a pantry or the stalls of a stable. A calm shape with good furniture is better than notches and niches. No part of the floor should be a slit 1 tile wide, and a space behind a door needs at least 2x2 tiles.
- A room with one entrance is for the end of a hallway. Every theme needs some in all sizes up to 5x21, with the entrance on a short side and on a long side, and of a kind other than `gate`, `guard`, `link`, `hall` and `dining`.
- Put the entrances of `guard`, `link`, `hall` and `dining` rooms where other rooms of the theme and size have one, best in the middle of a side. Then a better room can take the place of one that ends up at a dead end.
- A room is either exactly symmetrical or clearly irregular. One that is only almost symmetrical looks like a mistake. Symmetrical means that the walls, entrances, doors, columns and all furniture are a mirror image, with the main object in the middle and the rest in pairs. In an irregular room, such as a cave or a home, at least half of everything has no mirror image.
- Touching tiles with the same symbol are one piece of furniture when they form a rectangle, so leave a gap between two beds. Any other shape, such as a pond or a heap of gold, becomes several pieces. Only chairs, barrels and other pieces that are always a single tile can stand side by side. The corners of a rug, a dais or another flat piece have to be visible, and the rest of it can be below other pieces.
- No furniture stands right in front of a door or an entrance, and all free floor is connected. The generator finds out by itself which way a piece faces: its back is at a wall, and a chair faces the table next to it.
- Check that the plan still makes sense when it is turned and mirrored. An entrance that nothing leads to stays a wall, so the plan has to make sense without it.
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

- Add lights, such as torches, candles and chandeliers, to the rooms
