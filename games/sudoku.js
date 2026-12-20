/* Sudoku: classic 9x9. Puzzles are generated on the device and always have exactly one answer. */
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
    return { diff, sol, puz, val: puz.slice(), notes: Array(81).fill(0), sel: -1, hist: [], secs: 0, won: false, mist: 0 };
  };
  const clock = s => `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`;

  function mount(el, api) {
    let st = api.load();
    let notesOn = false, tick = 0;

    el.innerHTML = `<div class="game">
      <div class="bar">${Hub.back}
        <div class="score lv"><b id="su-diff">Sudoku</b><span id="su-time">0:00</span></div>
        <div class="acts"><button class="btn" data-a="undo" id="su-undo">Undo</button></div>
      </div>
      <div class="sboard" id="su-board" role="grid" aria-label="Sudoku grid"></div>
      <div class="pad" id="su-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<button class="btn" data-d="${d}"><b>${d}</b><small></small></button>`).join('')}</div>
      <div class="row"><button class="btn" data-a="notes" id="su-notes" aria-pressed="false">Notes off</button><button class="btn" data-a="erase">Erase</button><button class="btn" data-a="new">New puzzle</button></div>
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

    const render = () => {
      if (!st) return;
      const s = st.sel, sv = s >= 0 ? st.val[s] : 0;
      cells.forEach((c, i) => {
        const v = st.val[i];
        const cls = ['sc'];
        if (st.puz[i]) cls.push('given');
        if (i === s) cls.push('sel'); else if (s >= 0 && PEERS[s].includes(i)) cls.push('peer');
        if (v && v === sv && i !== s) cls.push('same');
        if (v && !st.puz[i] && v !== st.sol[i]) cls.push('bad');
        if (col(i) % 3 === 2 && col(i) < 8) cls.push('br');
        if (row(i) % 3 === 2 && row(i) < 8) cls.push('bb');
        c.className = cls.join(' ');
        c.innerHTML = v ? v : st.notes[i] ? `<span class="nt">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<i>${st.notes[i] & (1 << d) ? d : ''}</i>`).join('')}</span>` : '';
        c.setAttribute('aria-label', `Row ${row(i) + 1}, column ${col(i) + 1}, ${v || 'empty'}`);
      });
      [...pad.children].forEach(b => {
        const d = +b.dataset.d, left = 9 - st.val.filter((v, i) => v === d && v === st.sol[i]).length;
        b.lastChild.textContent = left || '';
        b.disabled = left === 0;
      });
      $('su-diff').textContent = st.diff;
      $('su-time').textContent = clock(st.secs) + (st.mist ? `, ${st.mist} slip${st.mist > 1 ? 's' : ''}` : '');
      $('su-undo').disabled = !st.hist.length;
      $('su-notes').textContent = notesOn ? 'Notes on' : 'Notes off';
      $('su-notes').setAttribute('aria-pressed', notesOn);
      $('su-notes').classList.toggle('arm', notesOn);
    };
    const save = () => st && api.save(st);
    const snap = () => { st.hist.push(JSON.stringify([st.val, st.notes])); if (st.hist.length > 150) st.hist.shift(); };
    const won = () => {
      st.won = true; api.score(api.best() + 1); api.clear();
      $('su-note').textContent = `${st.diff} puzzle in ${clock(st.secs)}` + (st.mist ? ` with ${st.mist} slip${st.mist > 1 ? 's' : ''}.` : ', no slips.');
      $('su-over').hidden = false;
    };
    const enter = d => {
      const i = st.sel; if (i < 0 || st.puz[i] || st.won) return;
      snap();
      if (notesOn) { if (!st.val[i]) st.notes[i] ^= 1 << d; }
      else if (st.val[i] === d) st.val[i] = 0;
      else {
        st.val[i] = d; st.notes[i] = 0;
        if (d !== st.sol[i]) st.mist++;
        else PEERS[i].forEach(j => { st.notes[j] &= ~(1 << d); });
      }
      render(); save();
      if (st.val.every((v, k) => v === st.sol[k])) setTimeout(won, 300);
    };
    const start = diff => {
      $('su-pick').hidden = true; $('su-over').hidden = true;
      st = generate(diff); render(); save();
    };
    const pick = () => { $('su-cancel').hidden = !st || st.won; $('su-pick').hidden = false; };

    board.addEventListener('click', e => { const c = e.target.closest('.sc'); if (c && st) { st.sel = +c.dataset.i; render(); } });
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
      else if (x === 'erase' && st.sel >= 0 && !st.puz[st.sel]) { snap(); st.val[st.sel] = 0; st.notes[st.sel] = 0; render(); save(); }
      else if (x === 'undo' && st.hist.length) { [st.val, st.notes] = JSON.parse(st.hist.pop()); render(); save(); }
    });
    const onKey = e => {
      if (!st || st.won) return;
      if (/^[1-9]$/.test(e.key)) enter(+e.key);
      else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') { if (st.sel >= 0 && !st.puz[st.sel]) { snap(); st.val[st.sel] = 0; render(); save(); } }
      else if (e.key === 'n') { notesOn = !notesOn; render(); }
      else {
        const mv = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (mv) { e.preventDefault(); st.sel = st.sel < 0 ? 40 : (st.sel + mv + 81) % 81; render(); }
      }
    };
    document.addEventListener('keydown', onKey);
    tick = setInterval(() => {
      if (st && !st.won && !document.hidden) { st.secs++; $('su-time').textContent = clock(st.secs) + (st.mist ? `, ${st.mist} slip${st.mist > 1 ? 's' : ''}` : ''); if (st.secs % 10 === 0) save(); }
    }, 1000);

    if (st && Array.isArray(st.val) && !st.won) render(); else { st = null; pick(); }
    return { state: () => st, unmount() { clearInterval(tick); document.removeEventListener('keydown', onKey); save(); } };
  }

  const icon = `<svg class="ic" viewBox="0 0 64 64" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" aria-hidden="true"><rect x="6" y="6" width="52" height="52" rx="8"/><path d="M23.3 6v52M40.7 6v52M6 23.3h52M6 40.7h52" stroke-width="2" opacity=".55"/>${[[14.6, 20, 5], [32, 37, 3], [49.4, 54, 9], [49.4, 20, 1]].map(([x, y, d]) => `<text x="${x}" y="${y}" fill="#fff" stroke="none" font-family="Fredoka,Nunito,sans-serif" font-weight="600" font-size="14" text-anchor="middle">${d}</text>`).join('')}</svg>`;

  Hub.register({
    id: 'sudoku', name: 'Sudoku', glaze: '#0f8a80', icon,
    blurb: 'Fill the grid so every row, column and box holds 1 to 9. Easy, medium or hard.',
    bestLabel: n => n + ' solved', mount
  });
}
