# Tests

Headless logic tests with `node:test`. Test logic, not feel or rendering (see
[Workflow](WORKFLOW.md)).

## Two tiers

| Command | Runs | When |
| --- | --- | --- |
| `npm test` | **Fast tier:** `tests/*.test.js` (unit and logic). About 5 s. | Before every commit. |
| `npm run test:full` | Fast tier plus **heavy tier:** `tests/slow/*.test.js`. About 7 s. | Once, before integrating into main (with `npm run build`). |

Both scripts pass `--test-concurrency=2`, so a run uses at most two cores and several
sessions can work at once.

A reproduction test for a bug fix may run alone: `node --test tests/<file>.test.js`.

## The convention

Heavy tests live in `tests/slow/`. A test belongs there when it plays a whole mission
headlessly, runs multi-floor navigation and AI, builds a full map world, or otherwise takes
more than about half a second on its own. Currently: `floorsAi`, `liveMission`,
`nightingaleMission`. Slow tests import from `../../src/...` and `../helpers/...`.
Shared helpers stay in `tests/helpers/`.

Never delete or weaken a test to move it between tiers; moving a file only changes when it
runs.

## Housekeeping

Stop any dev server, preview or headless browser you started before you finish. Never
leave `npm run dev` running.
