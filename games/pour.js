/* Pour: sort coloured layers so each glass holds one colour.
   Tap a glass to pick it up, tap another to pour. Only matching colours stack. */
{
  const CAP = 4;
  const C = Hub.PALETTE;

  // ---- rules (pure) ----
  const top = t => t[t.length - 1];
  const run = t => { let k = 1; while (k < t.length && t[t.length - 1 - k] === top(t)) k++; return t.length ? k : 0; };
  const canPour = (a, b) => a.length > 0 && b.length < CAP && (!b.length || top(b) === top(a));
  const pour = (a, b) => { const n = Math.min(run(a), CAP - b.length); for (let i = 0; i < n; i++) b.push(a.pop()); return n; };
  const sorted = ts => ts.every(t => !t.length || (t.length === CAP && t.every(x => x === t[0])));

  // Depth-first search, capped, used to throw away deals that cannot be solved.
  const solvable = start => {
    const seen = new Set(), stack = [start]; let n = 0;
    while (stack.length && n++ < 30000) {
      const t = stack.pop();
      if (sorted(t)) return true;
      const k = t.map(x => x.join('')).sort().join('|');
      if (seen.has(k)) continue;
      seen.add(k);
      for (let i = 0; i < t.length; i++) for (let j = 0; j < t.length; j++) {
        if (i === j || !canPour(t[i], t[j])) continue;
        if (!t[j].length && run(t[i]) === t[i].length) continue; // pointless: moving a pure glass into an empty one
        const c = t.map(x => x.slice()); pour(c[i], c[j]); stack.push(c);
      }
    }
    return false;
  };
  const colours = level => Math.min(3 + Math.floor((level - 1) / 2), C.length);
  const deal = level => {
    const r = Hub.rng(level * 7919 + 1), n = colours(level);
    let tubes;
    for (let tries = 0; tries < 12; tries++) {
      const balls = [];
      for (let c = 0; c < n; c++) for (let k = 0; k < CAP; k++) balls.push(c);
      for (let i = balls.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [balls[i], balls[j]] = [balls[j], balls[i]]; }
      tubes = [];
      for (let i = 0; i < n; i++) tubes.push(balls.slice(i * CAP, i * CAP + CAP));
      tubes.push([], []);
      if (tubes.some(t => t.length === CAP && t.every(x => x === t[0]))) continue;
      if (solvable(tubes)) break;
    }
    return tubes;
  };
  const fresh = level => ({ level, tubes: deal(level), moves: 0, hist: [], spare: false, won: false });

  function mount(el, api) {
    let st = api.load();
    if (!st || !Array.isArray(st.tubes)) st = fresh(1);
    let sel = -1;

    el.innerHTML = `<div class="game">
      <div class="bar">${Hub.back}
        <div class="score lv"><b id="po-level">1</b><span id="po-moves">0 moves</span></div>
        <div class="acts"><button class="btn" data-a="undo" id="po-undo">Undo</button></div>
      </div>
      <p class="hint" id="po-hint">Tap a glass, then tap where to pour it.</p>
      <div class="rack" id="po-rack"></div>
      <div class="row"><button class="btn" data-a="restart">Restart</button><button class="btn" data-a="spare" id="po-spare">Add an empty glass</button></div>
      <div class="over" id="po-over" hidden><div class="card" role="dialog" aria-labelledby="po-oh">
        <h2 id="po-oh">Sorted!</h2><p id="po-note"></p>
        <button class="btn pri" data-a="next">Next level</button><button class="btn" data-a="back">Back to games</button>
      </div></div>
    </div>`;
    const $ = id => el.querySelector('#' + id);
    const rack = $('po-rack');

    const render = () => {
      $('po-level').textContent = 'Level ' + st.level;
      $('po-moves').textContent = st.moves + (st.moves === 1 ? ' move' : ' moves');
      $('po-undo').disabled = !st.hist.length;
      $('po-spare').disabled = st.spare;
      rack.innerHTML = st.tubes.map((t, i) => `<button class="glass${i === sel ? ' sel' : ''}" data-i="${i}" aria-label="Glass ${i + 1}, ${t.length} of ${CAP} full">${t.map(c => `<i style="--g:${C[c]}"></i>`).join('')}</button>`).join('');
    };
    const save = () => api.save(st);
    const win = () => {
      st.won = true; api.score(st.level); save();
      $('po-note').textContent = `Level ${st.level} done in ${st.moves} moves.`;
      $('po-over').hidden = false;
    };
    const tap = i => {
      if (st.won) return;
      const t = st.tubes;
      if (sel < 0) { if (t[i].length) sel = i; }
      else if (sel === i) sel = -1;
      else if (canPour(t[sel], t[i])) {
        st.hist.push(JSON.stringify(t)); if (st.hist.length > 200) st.hist.shift();
        pour(t[sel], t[i]); st.moves++; sel = -1;
        if (sorted(t)) { render(); setTimeout(win, 350); return; }
        save();
      } else if (t[i].length) sel = i;
      else sel = -1;
      render();
    };

    rack.addEventListener('click', e => { const g = e.target.closest('.glass'); if (g) tap(+g.dataset.i); });
    el.addEventListener('click', e => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      const act = a.dataset.a;
      if (act === 'back') api.exit();
      else if (act === 'undo' && st.hist.length) { st.tubes = JSON.parse(st.hist.pop()); sel = -1; render(); save(); }
      else if (act === 'restart') { st = fresh(st.level); sel = -1; render(); save(); }
      else if (act === 'spare' && !st.spare) { st.spare = true; st.tubes.push([]); render(); save(); }
      else if (act === 'next') { st = fresh(st.level + 1); sel = -1; $('po-over').hidden = true; render(); save(); }
    });

    render();
    if (st.won) win();
    return { state: () => st, unmount() {} };
  }

  const icon = `<svg class="ic" viewBox="0 0 64 64" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round" aria-hidden="true">${[10, 26, 42].map((x, k) => `<path d="M${x} 10v38a6 6 0 0 0 12 0V10"/>${[0, 1, 2].map(l => k === 2 && l === 2 ? '' : `<rect x="${x + 2}" y="${42 - l * 11}" width="8" height="9" rx="${l ? 1 : 3}" fill="#fff" fill-opacity="${[0.9, 0.55, 0.3][(k + l) % 3]}" stroke="none"/>`).join('')}`).join('')}</svg>`;

  Hub.register({
    id: 'pour', name: 'Pour', glaze: '#2a8fc4', icon,
    blurb: 'Pour coloured layers between glasses until each glass holds one colour.',
    bestLabel: n => 'Level ' + n, mount
  });
}
