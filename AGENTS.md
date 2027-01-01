# Notes for changing the code

These are for people and coding agents. The [README](README.md) has the features, the guarantees, how the generator works and the rules for new rooms. [index.d.ts](index.d.ts) describes the API.

## Where things are

src/index.js leads through all steps: getSettings() checks the options, createPlan() puts rooms and hallways on an endless map, and drawDungeon() draws that plan into a grid. The planner knows no tiles, and draw.js never changes a plan.

| File | What it does |
| --- | --- |
| src/options.js | Defaults and checks of the options |
| src/sizes.js | The sizes that rooms can have, and how often |
| src/planner.js | Puts rooms and hallways on the map |
| src/main-path.js | Plans the rooms of the main path: roles, themes, sizes and where they should be |
| src/places.js | Lists where a new room can be attached |
| src/routes.js | Lists the ways that a hallway can take |
| src/room-rating.js | Rates how well a drawing suits a place, and says which themes and kinds go together |
| src/drawings.js, src/rooms/ | The pre-made rooms by theme and kind, turned and mirrored |
| src/furniture.js | Finds the furniture in a drawing, and which way it faces |
| src/plain-rooms.js | Draws the rooms of the theme plain |
| src/draw.js | Draws a finished plan into a grid, and decides about doors |
| src/tiles.js | The enum of everything that can be on a tile |
| src/rectangles.js, src/random.js | Helpers |
| src/types.d.ts | Types that are only used inside the package |
| docs/ | The demo. furniture.js has the pictures of the furniture. bundle.js is built and not committed |

## Rules

- Do not add test files or dependencies. After a change to the generator, create a few hundred dungeons with different options and seeds in a script outside of the repository, and check what the README promises under "What you can rely on".
- The same options and seed always give the same dungeon. All random numbers come from src/random.js, and only a missing seed uses Math.random(). Nothing is kept between dungeons but caches.
- Math.sin(), Math.hypot() and similar functions differ in the last digits between browsers. A result must not depend on them, which is why src/main-path.js rounds.
- Every theme needs rooms of every size, some of them with entrances on two sides. Otherwise the main path cannot lead on.
- Speed matters. 60 rooms take about 0.05 seconds, and 1,000 rooms of mixed themes 2 to 7 seconds. Maps with only large rooms are the slowest, and 1,000 of them take 10 to 20 seconds.
- A new type of furniture needs a value in src/tiles.js and index.d.ts, a symbol in src/furniture.js, a picture in docs/furniture.js, a short name in docs/index.html if it has more than six letters, and a line in README.md. Never change a value that is already in a release, because saved dungeons have it.
- When options, output or rules change, update index.d.ts, README.md, CHANGELOG.md and the demo.
- Try a change of the demo in a browser, also at the width of a phone: every layout, the theme plain, one room, and an option with a wrong value.

## Releasing

- A patch keeps the dungeon of every seed. New options or properties, or other dungeons for the same seeds, are a minor version. Anything that breaks code is a major one, and CHANGELOG.md says what to change.
- Set the version in package.json and package-lock.json, and look at what `npm pack --dry-run` lists.
- Then start the workflow "Publish to npm" on master, which runs `npm test` first. A push to master only updates the demo. The workflow needs no token, because npm trusts it: the package's settings on npmjs.com name dankcellar, better-dungeons and publish.yml.
- The repository only allows actions that are pinned to a full commit, so update the commit and the version behind it together.
- Do not raise the Node.js version under engines without need. npm silently installs the broken 3.1.1 on versions that a newer release excludes.
