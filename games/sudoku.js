/* Sudoku: classic 9x9. Puzzles are generated on the device and always have exactly one answer.
   A right number locks in, a wrong one is flagged at once, and Hint explains a square before filling it. */
{
  const LEVELS = { Easy: 40, Medium: 32, Hard: 25 };
  const row = i => (i / 9) | 0, col = i => i % 9, box = i => ((row(i) / 3) | 0) * 3 + ((col(i) / 3) | 0);
  const PEERS = [...Array(81).keys()].map(i => [...Array(81).keys()].filter(j => j !== i && (row(j) === row(i) || col(j) === col(i) || box(j) === box(i))));

  // ---- solver: bitmask candidates, most-constrained cell first ----
  const cands = (g, i) => { let m = 0x3fe; PEERS[i].forEach(j => { if (g[j]) m &= ~(1 << g[j]); }); return m; };
  const bits = m => { const o = []; for (let d = 1; d <= 9; d++) if (m & (1 << d)) o.push(d); return o; };
  const solve = (g, limit, shuffle) => {
    let count = 0, first = null;
    const rec = () => {
      let best = -1, bm = 0, bn = 10;
      for (let i = 0; i < 81; i++) if (!g[i]) {
        const m = cands(g, i), n = bits(m).length;
        if (n < bn) { bn = n; best = i; bm = m; if (n === 0) return false; }
      }
      if (best < 0) { count++; if (!first) first = g.slice(); return count >= limit; }
      const ds = bits(bm); if (shuffle) ds.sort(() => Math.random() - 0.5);
      for (const d of ds) { g[best] = d; if (rec()) { g[best] = 0; return true; } }
      g[best] = 0; return false;
    };
    rec();
    return { count, first };
  };
  const generate = diff => {
    const sol = solve(Array(81).fill(0), 1, true).first;
    const puz = sol.slice(), order = [...Array(81).keys()].sort(() => Math.random() - 0.5);
    let clues = 81;
    for (const i of order) {
      if (clues <= LEVELS[diff]) break;
      const v = puz[i]; puz[i] = 0;
      if (solve(puz.slice(), 2, false).count !== 1) puz[i] = v; else clues--;
    }
    return { diff, sol, puz, val: puz.slice(), notes: Array(81).fill(0), sel: -1, hist: [], secs: 0, won: false, mist: 0, hints: 0 };
  };
  // ---- hints: find a square that simple logic settles, and say why ----
  const UNITS = [['box', box], ['row', row], ['column', col]].flatMap(([name, of]) =>
    [...Array(9).keys()].map(n => ({ name, cells: [...Array(81).keys()].filter(i => of(i) === n) })));
  const findHint = (g, sol, sel) => {
    const open = [...Array(81).keys()].filter(i => !g[i]);
    if (!open.length) return null;
    const cs = g.map((v, i) => v ? 0 : cands(g, i));
    const found = [];
    for (const u of UNITS) for (let d = 1; d <= 9; d++) {
      const spots = u.cells.filter(i => cs[i] & (1 << d));
      if (spots.length === 1) found.push({ i: spots[0], d, unit: u.cells, why: `The only spot for ${d} in this ${u.name}.` });
    }
    for (const i of open) if (bits(cs[i]).length === 1) found.push({ i, d: sol[i], unit: PEERS[i], why: `Only ${sol[i]} fits in this square.` });
    const easy = found.find(h => h.i === sel) || found[0];
    if (easy) return easy;
    const i = open.includes(sel) ? sel : open.reduce((a, b) => bits(cs[b]).length < bits(cs[a]).length ? b : a);
    return { i, d: sol[i], unit: [], why: `This one is tricky. It's a ${sol[i]}.` };
  };
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const clock = s => `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`;

  function mount(el, api) {
    let st = api.load();
    let notesOn = false, tick = 0;
    let hint = null, msg = '', fresh = -1; // shown hint, line under the board, square to animate

    el.innerHTML = `<div class="game">
      <div class="bar">${Hub.back}
        <div class="score lv"><b id="su-diff">Sudoku</b><span id="su-time">0:00</span></div>
        <div class="acts"><button class="btn" data-a="undo" id="su-undo">Undo</button></div>
      </div>
      <div class="sboard" id="su-board" role="grid" aria-label="Sudoku grid"></div>
      <p class="hint" id="su-msg" aria-live="polite"></p>
      <div class="pad" id="su-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<button class="btn" data-d="${d}"><b>${d}</b><small></small></button>`).join('')}</div>
      <div class="sutools"><button class="btn" data-a="notes" id="su-notes" aria-pressed="false">Notes off</button><button class="btn" data-a="erase">Erase</button><button class="btn" data-a="hint" id="su-hint">Hint</button><button class="btn" data-a="new" aria-label="New puzzle">New</button></div>
      <div class="over" id="su-pick" hidden><div class="card" role="dialog" aria-labelledby="su-ph">
        <h2 id="su-ph">New puzzle</h2><p>Pick a difficulty.</p>
        ${Object.keys(LEVELS).map(k => `<button class="btn${k === 'Medium' ? ' pri' : ''}" data-new="${k}">${k}</button>`).join('')}
        <button class="btn" data-a="cancel" id="su-cancel">Cancel</button>
      </div></div>
      <div class="over" id="su-over" hidden><div class="card" role="dialog" aria-labelledby="su-oh">
        <h2 id="su-oh">Solved</h2><p id="su-note"></p>
        <button class="btn pri" data-a="new">New puzzle</button><button class="btn" data-a="back">Back to games</button>
      </div></div>
    </div>`;
    const $ = id => el.querySelector('#' + id);
    const board = $('su-board'), pad = $('su-pad');
    board.innerHTML = [...Array(81).keys()].map(i => `<button class="sc" data-i="${i}" role="gridcell"></button>`).join('');
    const cells = [...board.children];

    const locked = i => st.val[i] === st.sol[i]; // givens and right answers can't be changed
    const status = () => clock(st.secs) + (st.mist ? `, ${plural(st.mist, 'slip')}` : '');

    const render = () => {
      if (!st) return;
      const s = st.sel, sv = hint ? hint.d : s >= 0 ? st.val[s] : 0;
      const wrongSel = s >= 0 && st.val[s] && !locked(s);
      cells.forEach((c, i) => {
        const v = st.val[i];
        const cls = ['sc'];
        if (st.puz[i]) cls.push('given');
        if (i === s) cls.push('sel'); else if (hint ? hint.unit.includes(i) : s >= 0 && PEERS[s].includes(i)) cls.push('peer');
        if (v && v === sv && i !== s) cls.push('same');
        if (v && !locked(i)) cls.push('bad');
        else if (wrongSel && !hint && v === sv && PEERS[s].includes(i)) cls.push('clash');
        if (hint && i === hint.i) cls.push('tip');
        if (i === fresh) cls.push(locked(i) ? 'lock' : 'shake');
        if (col(i) % 3 === 2 && col(i) < 8) cls.push('br');
        if (row(i) % 3 === 2 && row(i) < 8) cls.push('bb');
        c.className = cls.join(' ');
        c.innerHTML = v ? v : st.notes[i] ? `<span class="nt">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<i>${st.notes[i] & (1 << d) ? d : ''}</i>`).join('')}</span>` : '';
        c.setAttribute('aria-label', `Row ${row(i) + 1}, column ${col(i) + 1}, ${v || 'empty'}${v && !locked(i) ? ', wrong' : ''}`);
      });
      fresh = -1;
      [...pad.children].forEach(b => {
        const d = +b.dataset.d, left = 9 - st.val.filter((v, i) => v === d && v === st.sol[i]).length;
        b.lastChild.textContent = left || '';
        b.disabled = left === 0;
      });
      $('su-diff').textContent = st.diff;
      $('su-time').textContent = status();
      $('su-msg').textContent = hint ? hint.why : msg;
      $('su-hint').textContent = hint ? `Place ${hint.d}` : 'Hint';
      $('su-hint').classList.toggle('arm', !!hint);
      $('su-undo').disabled = !st.hist.length;
      $('su-notes').textContent = notesOn ? 'Notes on' : 'Notes off';
      $('su-notes').setAttribute('aria-pressed', notesOn);
      $('su-notes').classList.toggle('arm', notesOn);
    };
    const save = () => st && api.save(st);
    const snap = () => { st.hist.push(JSON.stringify([st.val, st.notes])); if (st.hist.length > 150) st.hist.shift(); };
    const won = () => {
      st.won = true; api.score(api.best() + 1); api.clear();
      $('su-note').textContent = `${st.diff} puzzle in ${clock(st.secs)}` + `, ${st.mist ? plural(st.mist, 'slip') : 'no slips'} and ${st.hints ? plural(st.hints, 'hint') : 'no hints'}.`;
      $('su-over').hidden = false;
    };
    const say = t => { hint = null; msg = t; };
    const done = () => { render(); save(); if (st.val.every((v, k) => v === st.sol[k])) setTimeout(won, 300); };
    // Right answer: lock it and clear that number from the notes it rules out.
    const lock = (i, d) => { st.val[i] = d; st.notes[i] = 0; PEERS[i].forEach(j => { st.notes[j] &= ~(1 << d); }); fresh = i; };
    const clashOf = (i, d) => {
      const j = PEERS[i].find(k => st.val[k] === d && locked(k));
      if (j === undefined) return `${d} doesn't go there.`;
      return `There's already a ${d} in this ${row(j) === row(i) ? 'row' : col(j) === col(i) ? 'column' : 'box'}.`;
    };
    const enter = d => {
      if (st.won) return;
      const i = st.sel;
      if (i < 0) say('Tap an empty square first.');
      else if (locked(i)) say(st.puz[i] ? '' : 'That one is locked in.');
      else if (notesOn) { say(''); if (!st.val[i]) { snap(); st.notes[i] ^= 1 << d; } }
      else if (d === st.sol[i]) { say(''); lock(i, d); }
      else if (st.val[i] === d) { say(''); snap(); st.val[i] = 0; }
      else { snap(); st.val[i] = d; st.notes[i] = 0; st.mist++; fresh = i; say(clashOf(i, d)); }
      done();
    };
    const erase = () => {
      const i = st.sel; if (i < 0 || st.puz[i] || st.won) return;
      if (locked(i)) say('That one is locked in.');
      else { say(''); if (st.val[i] || st.notes[i]) { snap(); st.val[i] = 0; st.notes[i] = 0; } }
      render(); save();
    };
    // Undo steps back through notes and wrong numbers. Locked squares stay as they are.
    const undo = () => {
      const now = JSON.stringify([st.val, st.notes]);
      while (st.hist.length) {
        const [val, notes] = JSON.parse(st.hist.pop());
        st.val.forEach((v, i) => {
          if (!locked(i)) return;
          val[i] = v; notes[i] = 0;
          if (!st.puz[i]) PEERS[i].forEach(j => { notes[j] &= ~(1 << v); });
        });
        if (JSON.stringify([val, notes]) !== now) { st.val = val; st.notes = notes; break; }
      }
      say(''); render(); save();
    };
    // First tap shows the square and the reason, second tap fills it in.
    const giveHint = () => {
      if (st.won) return;
      if (hint) { const { i, d } = hint; say(''); lock(i, d); done(); return; }
      hint = findHint(st.val.map((v, i) => locked(i) ? v : 0), st.sol, st.sel);
      if (!hint) return;
      st.hints = (st.hints || 0) + 1; st.sel = hint.i; render(); save();
    };
    const start = diff => {
      $('su-pick').hidden = true; $('su-over').hidden = true;
      st = generate(diff); say(''); render(); save();
    };
    const pick = () => { $('su-cancel').hidden = !st || st.won; $('su-pick').hidden = false; };

    board.addEventListener('click', e => { const c = e.target.closest('.sc'); if (c && st) { st.sel = +c.dataset.i; say(''); render(); } });
    pad.addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (b && st) enter(+b.dataset.d); });
    el.addEventListener('click', e => {
      const n = e.target.closest('[data-new]'); if (n) { start(n.dataset.new); return; }
      const a = e.target.closest('[data-a]'); if (!a) return;
      const x = a.dataset.a;
      if (x === 'back') api.exit();
      else if (x === 'new') pick();
      else if (x === 'cancel') $('su-pick').hidden = true;
      else if (!st) return;
      else if (x === 'notes') { notesOn = !notesOn; render(); }
      else if (x === 'erase') erase();
      else if (x === 'hint') giveHint();
      else if (x === 'undo') undo();
    });
    const onKey = e => {
      if (!st || st.won) return;
      if (/^[1-9]$/.test(e.key)) enter(+e.key);
      else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') erase();
      else if (e.key === 'n') { notesOn = !notesOn; render(); }
      else if (e.key === 'h') giveHint();
      else {
        const mv = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (mv) { e.preventDefault(); st.sel = st.sel < 0 ? 40 : (st.sel + mv + 81) % 81; say(''); render(); }
      }
    };
    document.addEventListener('keydown', onKey);
    tick = setInterval(() => {
      if (st && !st.won && !document.hidden) { st.secs++; $('su-time').textContent = status(); if (st.secs % 10 === 0) save(); }
    }, 1000);

    if (st && Array.isArray(st.val) && !st.won) render(); else { st = null; pick(); }
    return { state: () => st, unmount() { clearInterval(tick); document.removeEventListener('keydown', onKey); save(); } };
  }

  const icon = `<svg class="ic" viewBox="0 0 64 64" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" aria-hidden="true"><rect x="6" y="6" width="52" height="52" rx="8"/><path d="M23.3 6v52M40.7 6v52M6 23.3h52M6 40.7h52" stroke-width="2" opacity=".55"/>${[[14.6, 20, 5], [32, 37, 3], [49.4, 54, 9], [49.4, 20, 1]].map(([x, y, d]) => `<text x="${x}" y="${y}" fill="#fff" stroke="none" font-family="Fredoka,Nunito,sans-serif" font-weight="600" font-size="14" text-anchor="middle">${d}</text>`).join('')}</svg>`;

  Hub.register({
    id: 'sudoku', name: 'Sudoku', glaze: '#0f8a80', icon,
    blurb: 'Fill the grid so every row, column and box holds 1 to 9. Easy, medium or hard, with hints.',
    bestLabel: n => n + ' solved', mount
  });
}
