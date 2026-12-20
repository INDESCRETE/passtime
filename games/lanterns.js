/* Lanterns: tap a lantern to flip it and its four neighbours. Put every lantern out.
   Each level is made by tapping a dark grid at random, so it always has a solution,
   and that solution powers the Hint button. */
{
  const sizeFor = lv => lv <= 3 ? 3 : lv <= 8 ? 4 : 5;
  const flip = (lit, n, i) => {
    const x = i % n, y = (i / n) | 0;
    [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
      const X = x + dx, Y = y + dy;
      if (X >= 0 && Y >= 0 && X < n && Y < n) lit[Y * n + X] ^= 1;
    });
  };
  const make = level => {
    const n = sizeFor(level), r = Hub.rng(level * 104729 + 3);
    const k = Math.min(2 + Math.ceil(level * 0.8), Math.floor(n * n * 0.6));
    let lit, sol;
    do {
      lit = Array(n * n).fill(0); sol = Array(n * n).fill(0);
      const cells = [...Array(n * n).keys()];
      for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
      cells.slice(0, k).forEach(i => { sol[i] = 1; flip(lit, n, i); });
    } while (!lit.some(Boolean));
    return { level, n, lit, sol, taps: Array(n * n).fill(0), par: k, moves: 0, hist: [], hint: -1, won: false };
  };

  function mount(el, api) {
    let st = api.load();
    if (!st || !Array.isArray(st.lit)) st = make(1);

    el.innerHTML = `<div class="game">
      <div class="bar">${Hub.back}
        <div class="score lv"><b id="la-level">Level 1</b><span id="la-moves"></span></div>
        <div class="acts"><button class="btn" data-a="undo" id="la-undo">Undo</button></div>
      </div>
      <p class="hint">Tap a lantern to flip it and its neighbours. Put them all out.</p>
      <div class="lboard" id="la-board"></div>
      <div class="row"><button class="btn" data-a="restart">Restart</button><button class="btn" data-a="hint">Hint</button></div>
      <div class="over" id="la-over" hidden><div class="card" role="dialog" aria-labelledby="la-oh">
        <h2 id="la-oh">All dark</h2><p id="la-note"></p>
        <button class="btn pri" data-a="next">Next level</button><button class="btn" data-a="back">Back to games</button>
      </div></div>
    </div>`;
    const $ = id => el.querySelector('#' + id);
    const board = $('la-board');

    const render = () => {
      $('la-level').textContent = 'Level ' + st.level;
      $('la-moves').textContent = `${st.moves} taps, par ${st.par}`;
      $('la-undo').disabled = !st.hist.length;
      board.style.setProperty('--n', st.n);
      board.innerHTML = st.lit.map((v, i) => `<button class="lan${v ? ' on' : ''}${i === st.hint ? ' tip' : ''}" data-i="${i}" aria-label="Lantern ${i + 1} ${v ? 'lit' : 'out'}"><i></i></button>`).join('');
    };
    const save = () => api.save(st);
    const win = () => {
      st.won = true; api.score(st.level); save();
      $('la-note').textContent = `Level ${st.level} in ${st.moves} taps` + (st.moves <= st.par ? ', at or under par.' : `. Par was ${st.par}.`);
      $('la-over').hidden = false;
    };
    const tap = i => {
      if (st.won) return;
      st.hist.push(i); st.moves++; st.taps[i] ^= 1; st.hint = -1;
      flip(st.lit, st.n, i);
      render();
      if (!st.lit.some(Boolean)) setTimeout(win, 400); else save();
    };

    board.addEventListener('click', e => { const b = e.target.closest('.lan'); if (b) tap(+b.dataset.i); });
    el.addEventListener('click', e => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      const act = a.dataset.a;
      if (act === 'back') api.exit();
      else if (act === 'undo' && st.hist.length) { const i = st.hist.pop(); flip(st.lit, st.n, i); st.taps[i] ^= 1; st.hint = -1; render(); save(); }
      else if (act === 'restart') { st = make(st.level); render(); save(); }
      else if (act === 'next') { st = make(st.level + 1); $('la-over').hidden = true; render(); save(); }
      else if (act === 'hint') {
        // Tapping twice cancels out, so what is left to tap is the original solution XOR your taps.
        const left = st.sol.map((s, i) => s ^ st.taps[i]).flatMap((v, i) => v ? [i] : []);
        if (left.length) { st.hint = left[0]; render(); }
      }
    });

    render();
    if (st.won) win();
    return { state: () => st, unmount() {} };
  }

  const icon = `<svg class="ic" viewBox="0 0 64 64" fill="none" stroke="#fff" stroke-width="3" aria-hidden="true">${[[14, 14, 1], [32, 14, 0], [50, 14, 1], [14, 32, 0], [32, 32, 1], [50, 32, 0], [14, 50, 1], [32, 50, 0], [50, 50, 0]].map(([x, y, on]) => `<circle cx="${x}" cy="${y}" r="7" ${on ? 'fill="#fff"' : ''}/>`).join('')}</svg>`;

  Hub.register({
    id: 'lanterns', name: 'Lanterns', glaze: '#26315e', icon,
    blurb: 'Each tap flips a lantern and its neighbours. Find the taps that put them all out.',
    bestLabel: n => 'Level ' + n, mount
  });
}
