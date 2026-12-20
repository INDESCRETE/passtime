/* Threads: join each pair of matching beads with a thread. Threads can't cross,
   and every square must be used. Levels are cut from one random path that covers
   the whole grid, so every level has at least one full solution. */
{
  const C = Hub.PALETTE;
  const sizeFor = lv => lv <= 2 ? 5 : lv <= 5 ? 6 : lv <= 9 ? 7 : 8;

  // Random path through every cell: start with a zigzag, then reshape it with "backbite" moves.
  const coverPath = (n, r) => {
    let p = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) p.push(y * n + (y % 2 ? n - 1 - x : x));
    const nb = i => { const x = i % n, y = (i / n) | 0, o = []; if (x > 0) o.push(i - 1); if (x < n - 1) o.push(i + 1); if (y > 0) o.push(i - n); if (y < n - 1) o.push(i + n); return o; };
    for (let k = 0; k < n * n * 30; k++) {
      if (r() < 0.5) p.reverse();
      const end = p[p.length - 1], prev = p[p.length - 2];
      const c = nb(end).filter(v => v !== prev), v = c[Math.floor(r() * c.length)];
      const j = p.indexOf(v);
      p = p.slice(0, j + 1).concat(p.slice(j + 1).reverse());
    }
    return p;
  };
  const make = level => {
    const n = sizeFor(level), r = Hub.rng(level * 15485863 + 11);
    const P = Math.min(n + 1, 9), path = coverPath(n, r);
    const len = Array(P).fill(3);
    for (let left = n * n - 3 * P; left > 0; left--) len[Math.floor(r() * P)]++;
    const ends = []; let at = 0;
    len.forEach(l => { ends.push([path[at], path[at + l - 1]]); at += l; });
    return { level, n, ends, paths: ends.map(() => []), won: false };
  };

  function mount(el, api) {
    let st = api.load();
    if (!st || !Array.isArray(st.ends)) st = make(1);
    let dot = new Map(), act = -1;
    const index = () => { dot = new Map(); st.ends.forEach(([a, b], k) => { dot.set(a, k); dot.set(b, k); }); };

    el.innerHTML = `<div class="game">
      <div class="bar">${Hub.back}
        <div class="score lv"><b id="th-level">Level 1</b><span id="th-stat"></span></div>
        <div class="acts"><button class="btn" data-a="restart">Clear</button></div>
      </div>
      <p class="hint" id="th-hint">Drag from a bead to its match. Fill every square.</p>
      <div class="tboard"><svg id="th-svg" role="img" aria-label="Threads board"></svg></div>
      <div class="over" id="th-over" hidden><div class="card" role="dialog" aria-labelledby="th-oh">
        <h2 id="th-oh">All joined</h2><p id="th-note"></p>
        <button class="btn pri" data-a="next">Next level</button><button class="btn" data-a="back">Back to games</button>
      </div></div>
    </div>`;
    const $ = id => el.querySelector('#' + id);
    const svg = $('th-svg');

    const joined = k => { const p = st.paths[k], [a, b] = st.ends[k]; return p.length > 1 && ((p[0] === a && p[p.length - 1] === b) || (p[0] === b && p[p.length - 1] === a)); };
    const xy = i => [i % st.n + 0.5, ((i / st.n) | 0) + 0.5];

    const render = () => {
      const n = st.n, owner = Array(n * n).fill(-1);
      st.paths.forEach((p, k) => p.forEach(i => { owner[i] = k; }));
      const filled = owner.filter(v => v >= 0).length, done = st.ends.filter((_, k) => joined(k)).length;
      $('th-level').textContent = 'Level ' + st.level;
      $('th-stat').textContent = `${done}/${st.ends.length} joined, ${Math.round(filled / (n * n) * 100)}% filled`;
      svg.setAttribute('viewBox', `0 0 ${n} ${n}`);
      let h = '';
      for (let i = 0; i < n * n; i++) {
        const [x, y] = xy(i);
        h += `<rect x="${x - 0.46}" y="${y - 0.46}" width=".92" height=".92" rx=".14" class="sq" ${owner[i] >= 0 ? `style="fill:${C[owner[i]]};fill-opacity:.22"` : ''}/>`;
      }
      st.paths.forEach((p, k) => {
        if (p.length > 1) h += `<polyline points="${p.map(i => xy(i).join(',')).join(' ')}" fill="none" stroke="${C[k]}" stroke-width=".34" stroke-linecap="round" stroke-linejoin="round"/>`;
      });
      st.ends.forEach(([a, b], k) => [a, b].forEach(i => {
        const [x, y] = xy(i);
        h += `<circle cx="${x}" cy="${y}" r=".32" fill="${C[k]}" class="bead${joined(k) ? ' ok' : ''}"/>`;
      }));
      svg.innerHTML = h;
      return { filled, done };
    };
    const check = () => {
      const { filled, done } = render();
      const all = done === st.ends.length, full = filled === st.n * st.n;
      $('th-hint').textContent = all && !full ? 'Every pair is joined. Now use every empty square too.' : 'Drag from a bead to its match. Fill every square.';
      if (all && full && !st.won) {
        st.won = true; api.score(st.level);
        $('th-note').textContent = `Level ${st.level} complete.`;
        setTimeout(() => { $('th-over').hidden = false; }, 350);
      }
      api.save(st);
    };

    // ---- drawing ----
    const cellAt = e => {
      const r = svg.getBoundingClientRect(), n = st.n;
      const x = Math.floor((e.clientX - r.left) / r.width * n), y = Math.floor((e.clientY - r.top) / r.height * n);
      return x < 0 || y < 0 || x >= n || y >= n ? -1 : y * n + x;
    };
    const adj = (a, b) => { const n = st.n; return (Math.abs(a - b) === 1 && ((a / n) | 0) === ((b / n) | 0)) || Math.abs(a - b) === n; };
    const extend = c => {
      const p = st.paths[act], last = p[p.length - 1];
      const j = p.indexOf(c);
      if (j >= 0) { p.length = j + 1; return true; }
      if (!adj(last, c)) return false;
      if (p.length > 1 && dot.get(last) === act) return false; // already reached its match
      if (dot.has(c) && dot.get(c) !== act) return false;
      st.paths.forEach((q, k) => { if (k !== act) { const m = q.indexOf(c); if (m >= 0) q.length = m; } });
      p.push(c);
      return true;
    };
    const stepToward = c => {
      // Walk one square at a time so a fast swipe still fills every square it passes.
      const n = st.n;
      for (let guard = 0; guard < 2 * n; guard++) {
        const p = st.paths[act], last = p[p.length - 1];
        if (last === c) return;
        if (p.includes(c)) { extend(c); return; }
        const dx = c % n - last % n, dy = ((c / n) | 0) - ((last / n) | 0);
        const next = Math.abs(dx) >= Math.abs(dy) ? last + Math.sign(dx) : last + Math.sign(dy) * n;
        if (!extend(next)) return;
      }
    };
    svg.addEventListener('pointerdown', e => {
      if (st.won) return;
      const c = cellAt(e); if (c < 0) return;
      e.preventDefault();
      if (dot.has(c)) { act = dot.get(c); st.paths[act] = [c]; }
      else {
        act = st.paths.findIndex(p => p.includes(c));
        if (act < 0) return;
        const p = st.paths[act]; p.length = p.indexOf(c) + 1;
      }
      st.paths.forEach((q, k) => { if (k !== act && q.includes(c)) q.length = q.indexOf(c); });
      svg.setPointerCapture(e.pointerId);
      render();
    });
    svg.addEventListener('pointermove', e => { if (act < 0) return; const c = cellAt(e); if (c >= 0) { stepToward(c); render(); } });
    const end = () => { if (act < 0) return; act = -1; check(); };
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', end);

    el.addEventListener('click', e => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      const x = a.dataset.a;
      if (x === 'back') api.exit();
      else if (x === 'restart') { st.paths = st.ends.map(() => []); st.won = false; check(); }
      else if (x === 'next') { st = make(st.level + 1); index(); $('th-over').hidden = true; check(); }
    });

    index(); check();
    if (st.won) $('th-over').hidden = false;
    return { state: () => st, unmount() {} };
  }

  const icon = `<svg class="ic" viewBox="0 0 64 64" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 12v20h20" opacity=".6"/><path d="M52 12H40v40h12"/><circle cx="12" cy="12" r="5" fill="#fff" stroke="none"/><circle cx="32" cy="32" r="5" fill="#fff" stroke="none"/><circle cx="52" cy="12" r="5" fill="#fff" stroke="none"/><circle cx="52" cy="52" r="5" fill="#fff" stroke="none"/></svg>`;

  Hub.register({
    id: 'threads', name: 'Threads', glaze: '#7a4cc2', icon,
    blurb: 'Join matching beads with threads that never cross, using every square.',
    bestLabel: n => 'Level ' + n, mount
  });
}
