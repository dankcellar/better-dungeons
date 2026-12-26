# Skill: Change Workflow

## Use This Skill When

- You are adding a new feature or modifying dungeon generation behavior.

## Core Rules

- Make the smallest possible change that satisfies the request.
- Keep exported API shape stable unless the request explicitly changes it.
- Preserve deterministic output for a fixed seed unless a behavior change is intended.
- Do not add tests in this repository. Run a script to validate a change instead.
- Do not add new dependencies unless the request requires it.

## Where Things Are

| File | What it does |
| --- | --- |
| index.d.ts | The public types and their documentation |
| src/index.js | createDungeon() and createDungeonSteps() |
| src/options.js | Defaults and checks of the options |
| src/sizes.js | The sizes that rooms can have, and how often |
| src/main-path.js | Plans the rooms of the main path: roles, themes, sizes and where they should be |
| src/planner.js | Puts rooms and hallways on an endless map |
| src/places.js | Lists where a new room can be attached |
| src/routes.js | Lists the ways that a hallway can take |
| src/room-rating.js | Rates how well a drawing suits a place |
| src/drawings.js, src/rooms/ | The pre-made rooms, turned and mirrored |
| src/room-kinds.js, src/themes.js | What each room is for, and which themes go together |
| src/plain-rooms.js | Draws the rooms of the theme plain |
| src/draw.js | Draws a finished plan into a grid, and decides about doors |
| src/rectangles.js, src/random.js, src/tiles.js | Helpers |
| src/types.d.ts | Types that are only used inside the package |

## Recommended Implementation Flow

1. Follow a dungeon through src/index.js: getSettings(), createPlan(), drawDungeon().
2. Change the step where the behavior belongs. The planner knows no tiles, and draw.js never changes a plan.
3. Run `npm run types` and `npm run example`.
4. Create a few hundred dungeons with different options and seeds in a script outside of the repository, and check the rules in the README section "What you can rely on".
5. Update index.d.ts, README.md and CHANGELOG.md when options, output or rules change.
