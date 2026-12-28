# Passtime

Ad-free hub of small pastime games. Plain HTML/CSS/JS, no build step.

- `index.html`: hub page; lists one `<script>` per game.
- `hub.js`: registry, `#hash` router, localStorage wrapper. Nothing game-specific.
- `cloud-save.js`: used only when the page runs as a claude.ai artifact, where browser storage can't be relied on. Mirrors every save to the artifact's database (needs the `db` and `user` capabilities). Does nothing on the normal site.
- `style.css`: shared look (glazed `.t` tile, `.btn`, `.game`, `.bar`, `.score`, overlay `.card`).
- `games/tessera.js`: block-placement puzzle (8x8, clear rows/columns).
- `games/pour.js`: colour-sorting glasses, levels checked solvable by a small search.
- `games/lanterns.js`: lights-out style; Hint derived from the generating taps.
- `games/threads.js`: connect matching beads, fill every square; levels cut from a random full-grid path.
- `games/sudoku.js`: generated puzzles with a unique solution, notes, undo, slip highlighting.
- `games/inlay.js`: piece-packing puzzle; boards cut into random pieces (always solvable), exact-fit search for Hint, four difficulties.
- `games/upcoming.js`: "coming soon" tiles.

Shared helpers on `Hub`: `rng(seed)` (seeded random, so level N is always the same), `back` (top-bar back button), `PALETTE`, `fmt`, `esc`.

## Adding a game
1. Create `games/<id>.js` and call:
   `Hub.register({ id, name, glaze, blurb, icon, mount(el, api) { ...; return { unmount(), state() } } })`
2. `api` gives: `best()`, `score(n)`, `load()`, `save(state)`, `clear()`, `exit()`.
3. Add its `<script>` to `index.html` and remove its entry from `upcoming.js`.
