/* Inlay: some pieces are already set in the tray. Fit the loose ones into the gaps
   until every square is filled. Pieces can be turned and flipped.
   Each level is made by cutting a full board into random pieces, so it always has
   a solution. A small exact-fit search powers Hint, and the cut itself is the Solution. */
{
  const DIFFS = [
    { id: 'easy', name: 'Easy', w: 5, h: 5, loose: 3 },
    { id: 'medium', name: 'Medium', w: 7, h: 5, loose: 5 },
    { id: 'hard', name: 'Hard', w: 9, h: 5, loose: 7 },
    { id: 'expert', name: 'Expert', w: 10, h: 6, loose: 9 }
  ];
  const COLORS = ['#2f5bd3', '#f0b429', '#16a394', '#e2557a', '#ec7a2d', '#8b5cf6', '#7cc242', '#45c4e8', '#c0392b', '#f27fb2', '#1f7a4a', '#b8860b', '#5b6ee1', '#d35fb7'];

  // ---- shapes: a shape is a list of [x, y] cells, shifted to 0,0 and sorted row by row ----
  const norm = cs => {
    const mx = Math.min(...cs.map(c => c[0])), my = Math.min(...cs.map(c => c[1]));
    return cs.map(([x, y]) => [x - mx, y - my]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  };
  const rot = cs => norm(cs.map(([x, y]) => [-y, x])); // clockwise on screen
  const flip = cs => norm(cs.map(([x, y]) => [-x, y]));
  const key = cs => cs.map(c => c.join(',')).join(' ');
  const dims = cs => [Math.max(...cs.map(c => c[0])) + 1, Math.max(...cs.map(c => c[1])) + 1];
  const orients = cs => {
    const out = new Map();
    let s = norm(cs);
    for (let f = 0; f < 2; f++) { for (let r = 0; r < 4; r++) { out.set(key(s), s); s = rot(s); } s = flip(s); }
    return [...out.values()];
  };
  const canon = cs => orients(cs).map(key).sort()[0];

  // ---- cut a w x h board into random pieces of 3 to 5 squares ----
  const cut = (w, h, r) => {
    const nb = i => { const x = i % w, y = (i / w) | 0, o = []; if (x > 0) o.push(i - 1); if (x < w - 1) o.push(i + 1); if (y > 0) o.push(i - w); if (y < h - 1) o.push(i + w); return o; };
    let fallback = null, fbDup = Infinity;
    for (let t = 0; t < 3000; t++) {
      const own = Array(w * h).fill(-1), pcs = [];
      let bad = false;
      for (;;) {
        const s = own.indexOf(-1);
        if (s < 0) break;
        const size = r() < 0.65 ? 5 : r() < 0.7 ? 4 : 3, cells = [s];
        own[s] = pcs.length;
        while (cells.length < size) {
          const fr = [];
          cells.forEach(c => nb(c).forEach(n => { if (own[n] < 0 && !fr.includes(n)) fr.push(n); }));
          if (!fr.length) break;
          const n = fr[Math.floor(r() * fr.length)];
          own[n] = pcs.length; cells.push(n);
        }
        if (cells.length < 3) { bad = true; break; }
        pcs.push(cells.map(i => [i % w, (i / w) | 0]));
      }
      if (bad) continue;
      // Prefer boards where no shape repeats, so every piece feels different.
      const keys = pcs.map(canon);
      const dup = keys.length - new Set(keys).size;
      if (!dup) return pcs;
      if (dup < fbDup) { fbDup = dup; fallback = pcs; }
    }
    return fallback;
  };

  // ---- exact-fit search: fill the first empty square, trying every loose piece in every orientation ----
  // grid: array of owner ids (-1 empty). loose: [{ id, ors }]. Stops after `limit` solutions or `budget` steps.
  const search = (w, h, grid, loose, limit = 1, budget = 400000) => {
    const g = grid.slice(), used = new Array(loose.length).fill(false), path = [];
    let count = 0, first = null, steps = 0;
    const canons = loose.map(p => canon(p.ors[0]));
    const rec = () => {
      if (++steps > budget) return true;
      const e = g.indexOf(-1);
      if (e < 0) { count++; if (!first) first = path.slice(); return count >= limit; }
      const ex = e % w, ey = (e / w) | 0, tried = new Set();
      for (let k = 0; k < loose.length; k++) {
        if (used[k] || tried.has(canons[k])) continue;
        tried.add(canons[k]); // identical shapes are interchangeable
        for (const o of loose[k].ors) {
          const dx = ex - o[0][0], dy = ey - o[0][1];
          let ok = true;
          for (const [x, y] of o) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h || g[Y * w + X] >= 0) { ok = false; break; } }
          if (!ok) continue;
          for (const [x, y] of o) g[(y + dy) * w + x + dx] = loose[k].id;
          used[k] = true; path.push({ id: loose[k].id, shape: o, at: [dx, dy] });
          const stop = rec();
          path.pop(); used[k] = false;
          for (const [x, y] of o) g[(y + dy) * w + x + dx] = -1;
          if (stop) return true;
        }
      }
      return false;
    };
    rec();
    return { count, first, done: steps <= budget };
  };

  const make = (d, level) => {
    const D = DIFFS[d], r = Hub.rng(level * 7919 + d * 104729 + 17);
    const pcs = cut(D.w, D.h, r);
    const order = [...pcs.keys()];
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const colors = COLORS.slice();
    for (let i = colors.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [colors[i], colors[j]] = [colors[j], colors[i]]; }
    // Try a few choices of which pieces start loose; keep the one with the fewest answers (a tighter puzzle).
    let bestSet = null, bestN = Infinity;
    for (let t = 0; t < 5 && bestN > 1; t++) {
      const loose = new Set(t === 0 ? order.slice(0, D.loose) : order.slice().sort(() => r() - 0.5).slice(0, D.loose));
      const grid = Array(D.w * D.h).fill(-1);
      pcs.forEach((cs, id) => { if (!loose.has(id)) cs.forEach(([x, y]) => { grid[y * D.w + x] = id; }); });
      const res = search(D.w, D.h, grid, [...loose].map(id => ({ id, ors: orients(pcs[id]) })), 30, 60000);
      const n = res.done ? res.count : 30;
      if (n < bestN) { bestN = n; bestSet = loose; }
    }
    const pieces = pcs.map((cs, id) => {
      const s = norm(cs), at = [Math.min(...cs.map(c => c[0])), Math.min(...cs.map(c => c[1]))];
      const pin = !bestSet.has(id);
      let shape = s;
      if (!pin) { const os = orients(s); shape = os[Math.floor(r() * os.length)]; } // loose pieces start turned
      return { id, color: colors[id % colors.length], pin, shape, at: pin ? at : null, sol: { shape: s, at } };
    });
    // Tray order: shuffle the loose pieces.
    const tray = pieces.filter(p => !p.pin).map(p => p.id).sort(() => r() - 0.5);
    return { d, level, w: D.w, h: D.h, pieces, tray, hints: 0, shown: false, won: false };
  };

  // ---- drawing: a piece is drawn as joined rounded squares ----
  const G = 0.06, R = 0.18;
  const drawCells = (cs, color, ox = 0, oy = 0, o = {}) => {
    const set = new Set(cs.map(c => c.join(',')));
    let h = `<g fill="${color}"${o.op ? ` opacity="${o.op}"` : ''}>`;
    cs.forEach(([x, y]) => {
      const X = x + ox, Y = y + oy;
      h += `<rect x="${X + G}" y="${Y + G}" width="${1 - 2 * G}" height="${1 - 2 * G}" rx="${R}"/>`;
      if (set.has(`${x + 1},${y}`)) h += `<rect x="${X + 0.5}" y="${Y + G}" width="1" height="${1 - 2 * G}"/>`;
      if (set.has(`${x},${y + 1}`)) h += `<rect x="${X + G}" y="${Y + 0.5}" width="${1 - 2 * G}" height="1"/>`;
      if (set.has(`${x + 1},${y}`) && set.has(`${x},${y + 1}`) && set.has(`${x + 1},${y + 1}`)) h += `<rect x="${X + 0.5}" y="${Y + 0.5}" width="1" height="1"/>`;
    });
    h += '</g>';
    if (!o.flat) h += cs.map(([x, y]) => `<circle cx="${x + ox + 0.36}" cy="${y + oy + 0.36}" r=".13" fill="#fff" fill-opacity=".35"/>`).join('');
    if (o.ring) {
      h += `<g fill="none" stroke="${o.ring}" stroke-width=".08">` + cs.map(([x, y]) => {
        const X = x + ox, Y = y + oy, e = [];
        if (!set.has(`${x},${y - 1}`)) e.push(`M${X} ${Y}h1`);
        if (!set.has(`${x},${y + 1}`)) e.push(`M${X} ${Y + 1}h1`);
        if (!set.has(`${x - 1},${y}`)) e.push(`M${X} ${Y}v1`);
        if (!set.has(`${x + 1},${y}`)) e.push(`M${X + 1} ${Y}v1`);
        return `<path d="${e.join('')}"/>`;
      }).join('') + '</g>';
    }
    return h;
  };
  const muted = c => `color-mix(in srgb,${c} 45%,#7d6b5f)`;

  function mount(el, api) {
    let st = api.load();
    const ok = s => s && Array.isArray(s.pieces) && DIFFS[s.d] && s.pieces.every(p => Array.isArray(p.shape));
    const prog = Hub.Store.get('inlay:levels', [1, 1, 1, 1]);
    if (!ok(st)) st = make(0, prog[0]);
    let sel = -1, drag = null, flash = -1, msgTimer = 0;

    el.innerHTML = `<div class="game ingame">
      <div class="bar">${Hub.back}
        <div class="score lv"><b id="in-level">Level 1</b><span id="in-stat"></span></div>
        <div class="acts"><button class="btn" data-a="restart">Reset</button></div>
      </div>
      <div class="indiff" role="group" aria-label="Difficulty">${DIFFS.map((D, i) => `<button class="btn" data-a="diff" data-d="${i}">${D.name}</button>`).join('')}</div>
      <div class="inboard" id="in-wrap"><svg id="in-svg" role="img" aria-label="Inlay board"></svg></div>
      <p class="hint" id="in-msg" aria-live="polite"></p>
      <div class="row intools">
        <button class="btn" data-a="rot" aria-label="Turn selected piece"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/></svg>Turn</button>
        <button class="btn" data-a="flip" aria-label="Flip selected piece"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><path d="M8 7 3 12l5 5z"/><path d="M16 7l5 5-5 5z"/></svg>Flip</button>
        <button class="btn" data-a="hint">Hint</button>
        <button class="btn" data-a="solve">Solution</button>
      </div>
      <div class="intray" id="in-tray"></div>
      <div class="over" id="in-over" hidden><div class="card" role="dialog" aria-labelledby="in-oh">
        <h2 id="in-oh">Snug fit</h2><p id="in-note"></p>
        <button class="btn pri" data-a="next">Next puzzle</button><button class="btn" data-a="back">Back to games</button>
      </div></div>
      <div class="over" id="in-ask" hidden><div class="card" role="dialog" aria-labelledby="in-ah">
        <h2 id="in-ah">Show the answer?</h2><p>This puzzle won't count as solved.</p>
        <button class="btn pri" data-a="reveal">Show it</button><button class="btn" data-a="keep">Keep trying</button>
      </div></div>
    </div>`;
    const $ = id => el.querySelector('#' + id);
    const svg = $('in-svg'), trayEl = $('in-tray'), wrap = $('in-wrap');
    const P = id => st.pieces[id];
    const say = (t, ms) => { clearTimeout(msgTimer); $('in-msg').textContent = t; if (ms) msgTimer = setTimeout(() => { $('in-msg').textContent = defaultMsg(); }, ms); };
    const defaultMsg = () => st.won ? (st.shown ? 'Here is one way it all fits.' : 'Solved!') : sel >= 0 ? 'Tap to turn. Drag off the board to take it out.' : 'Drag a piece onto the board. Tap it to turn it.';

    const gridOf = skip => {
      const g = Array(st.w * st.h).fill(-1);
      st.pieces.forEach(p => { if (p.at && p.id !== skip) p.shape.forEach(([x, y]) => { g[(y + p.at[1]) * st.w + x + p.at[0]] = p.id; }); });
      return g;
    };
    const fits = (shape, ax, ay, skip) => {
      const g = gridOf(skip);
      return shape.every(([x, y]) => { const X = x + ax, Y = y + ay; return X >= 0 && Y >= 0 && X < st.w && Y < st.h && g[Y * st.w + X] < 0; });
    };

    // ---- render ----
    const renderBoard = () => {
      const { w, h } = st;
      svg.setAttribute('viewBox', `-.1 -.1 ${w + 0.2} ${h + 0.2}`);
      wrap.style.setProperty('--ar', w / h);
      let s = '';
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) s += `<rect class="well" x="${x + G}" y="${y + G}" width="${1 - 2 * G}" height="${1 - 2 * G}" rx="${R}"/>`;
      st.pieces.forEach(p => {
        if (!p.at || (drag && drag.lifted && drag.id === p.id)) return;
        s += `<g class="${flash === p.id ? 'inflash' : ''}">${drawCells(p.shape, p.pin && !st.won ? muted(p.color) : p.color, p.at[0], p.at[1], { flat: p.pin && !st.won, ring: sel === p.id && !p.pin ? 'var(--ink)' : '' })}</g>`;
      });
      if (drag && drag.snap) s += drawCells(P(drag.id).shape, P(drag.id).color, drag.snap[0], drag.snap[1], { op: 0.45, flat: true });
      svg.innerHTML = s;
    };
    const trayCell = () => Math.max(11, Math.min(17, (trayEl.clientWidth || 340) / 22));
    const renderTray = () => {
      const c = trayCell();
      trayEl.innerHTML = st.tray.map(id => {
        const p = P(id), m = Math.max(...dims(p.sol.shape)), size = m * c + 12;
        const [pw, ph] = dims(p.shape), out = p.at || (drag && drag.lifted && drag.id === id);
        return `<button class="inslot${sel === id ? ' sel' : ''}" data-id="${id}" style="width:${size}px;height:${size}px" aria-label="Piece of ${p.shape.length} squares">${out ? '' : `<svg viewBox="-.1 -.1 ${pw + 0.2} ${ph + 0.2}" style="width:${pw * c}px">${drawCells(p.shape, p.color)}</svg>`}</button>`;
      }).join('');
    };
    const renderInfo = () => {
      const left = st.pieces.filter(p => !p.at).length;
      $('in-level').textContent = 'Level ' + st.level;
      $('in-stat').textContent = st.won ? DIFFS[st.d].name + ', done' : `${DIFFS[st.d].name}, ${left} to place`;
      el.querySelectorAll('[data-a=diff]').forEach(b => b.classList.toggle('arm', +b.dataset.d === st.d));
      const sb = el.querySelector('[data-a=solve]'); sb.textContent = st.won ? 'Next puzzle' : 'Solution'; sb.classList.toggle('pri', st.won);
      el.querySelector('[data-a=hint]').disabled = st.won;
      el.querySelector('[data-a=rot]').disabled = el.querySelector('[data-a=flip]').disabled = sel < 0 || st.won;
    };
    const render = () => { renderBoard(); renderTray(); renderInfo(); };

    const check = () => {
      render();
      if (!st.won && gridOf(-1).every(v => v >= 0)) {
        st.won = true; sel = -1;
        let note;
        if (st.shown) note = 'Here is one way it fits. Try the next one.';
        else {
          const solved = Hub.Store.get('inlay:solved', 0) + 1;
          Hub.Store.set('inlay:solved', solved); api.score(solved);
          note = `${DIFFS[st.d].name} level ${st.level} solved${st.hints ? ` with ${st.hints} hint${st.hints > 1 ? 's' : ''}` : ' with no hints'}.`;
        }
        prog[st.d] = Math.max(prog[st.d], st.level + 1); Hub.Store.set('inlay:levels', prog);
        $('in-oh').textContent = st.shown ? 'Solution' : 'Snug fit';
        $('in-note').textContent = note;
        render();
        if (!st.shown) setTimeout(() => { if (st.won) $('in-over').hidden = false; }, 450);
      }
      say(defaultMsg());
      api.save(st);
    };

    // ---- turning and flipping ----
    const centre = (s, at) => { const [w, h] = dims(s); return [at[0] + w / 2, at[1] + h / 2]; };
    const transform = (id, fn) => {
      const p = P(id);
      if (p.pin || st.won) return;
      const ns = fn(p.shape);
      if (!p.at) { p.shape = ns; check(); return; }
      const [cx, cy] = centre(p.shape, p.at), [w, h] = dims(ns);
      const bx = Math.round(cx - w / 2), by = Math.round(cy - h / 2);
      const tries = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
      const t = tries.find(([dx, dy]) => fits(ns, bx + dx, by + dy, id));
      p.shape = ns;
      if (t) p.at = [bx + t[0], by + t[1]];
      else { p.at = null; say('No room to turn it there, so it went back to the tray.', 2600); }
      check();
    };

    // ---- hint: search from the current board; if a placed piece blocks every answer, take it out ----
    const looseList = () => st.pieces.filter(p => !p.at).map(p => ({ id: p.id, ors: orients(p.shape) }));
    const hint = () => {
      if (st.won) return;
      let res = search(st.w, st.h, gridOf(-1), looseList());
      if (!res.first) {
        const placed = st.pieces.filter(p => p.at && !p.pin);
        const bad = res.done && placed.find(p => {
          const keep = p.at; p.at = null;
          const r2 = search(st.w, st.h, gridOf(-1), looseList());
          p.at = keep;
          return !!r2.first;
        });
        if (bad) {
          bad.at = null; st.hints++; sel = bad.id; flash = -1;
          check(); say('That piece was in the way, so it went back to the tray.', 3200);
          return;
        }
        // Fall back to the stored answer: clear the loose pieces, then place one.
        placed.forEach(p => { p.at = null; });
        res = { first: st.pieces.filter(p => !p.pin).map(p => ({ id: p.id, shape: p.sol.shape, at: p.sol.at })) };
        say('Those pieces could not all fit, so they went back to the tray.', 3200);
      }
      const step = res.first[0], p = P(step.id);
      p.shape = step.shape; p.at = step.at; st.hints++; flash = p.id; sel = p.id;
      check();
      setTimeout(() => { flash = -1; renderBoard(); }, 1300);
    };
    const reveal = () => {
      st.shown = true; sel = -1;
      st.pieces.forEach(p => { if (!p.pin) { p.shape = p.sol.shape; p.at = p.sol.at; } });
      check();
    };

    // ---- dragging: from the tray or from the board ----
    const cellPx = () => svg.getBoundingClientRect().width / (st.w + 0.2);
    const boardOrigin = () => { const r = svg.getBoundingClientRect(), c = r.width / (st.w + 0.2); return [r.left + 0.1 * c, r.top + 0.1 * c, c]; };
    const cellAt = e => {
      const [l, t, c] = boardOrigin(), x = Math.floor((e.clientX - l) / c), y = Math.floor((e.clientY - t) / c);
      return x >= 0 && y >= 0 && x < st.w && y < st.h ? [x, y] : null;
    };
    let ghost = null;
    const ghostDraw = () => {
      const p = P(drag.id), c = cellPx(), [pw, ph] = dims(p.shape);
      if (!ghost) { ghost = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); ghost.setAttribute('class', 'inghost'); document.body.appendChild(ghost); }
      ghost.setAttribute('viewBox', `-.1 -.1 ${pw + 0.2} ${ph + 0.2}`);
      ghost.style.width = (pw + 0.2) * c + 'px'; ghost.style.height = (ph + 0.2) * c + 'px';
      ghost.innerHTML = drawCells(p.shape, p.color);
    };
    const ghostMove = e => {
      const c = cellPx(), lift = drag.touch ? c * 1.1 : 0;
      const gx = e.clientX - drag.gx * c, gy = e.clientY - drag.gy * c - lift; // top-left of the piece's first column/row
      ghost.style.transform = `translate(${gx - 0.1 * c}px,${gy - 0.1 * c}px)`;
      const [l, t] = boardOrigin(), sx = Math.round((gx - l) / c), sy = Math.round((gy - t) / c);
      drag.snap = fits(P(drag.id).shape, sx, sy, drag.id) ? [sx, sy] : null;
      renderBoard();
    };
    const endDrag = () => { if (ghost) { ghost.remove(); ghost = null; } drag = null; };

    const onDown = e => {
      if (drag || st.won || (e.button && e.button !== 0)) return;
      let id = -1, from = '';
      const slot = e.target.closest('.inslot');
      if (slot) { id = +slot.dataset.id; if (P(id).at) return; from = 'tray'; }
      else if (e.target.closest('#in-svg')) {
        const c = cellAt(e); if (!c) return;
        id = gridOf(-1)[c[1] * st.w + c[0]];
        if (id < 0 || P(id).pin) return;
        from = 'board';
      } else return;
      e.preventDefault();
      drag = { id, from, sx: e.clientX, sy: e.clientY, touch: e.pointerType !== 'mouse', lifted: false, snap: null, pid: e.pointerId };
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
    };
    const onMove = e => {
      if (!drag || e.pointerId !== drag.pid) return;
      if (!drag.lifted) {
        if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 8) return;
        const p = P(drag.id), [pw, ph] = dims(p.shape);
        if (drag.from === 'board') {
          // keep the grabbed square under the finger
          const [l, t, c] = boardOrigin();
          drag.gx = (drag.sx - l) / c - p.at[0]; drag.gy = (drag.sy - t) / c - p.at[1];
        } else { drag.gx = pw / 2; drag.gy = ph / 2; }
        drag.lifted = true; sel = drag.id;
        ghostDraw(); renderTray(); renderInfo();
      }
      ghostMove(e);
    };
    const onUp = e => {
      if (!drag || e.pointerId !== drag.pid) return;
      const d = drag;
      if (!d.lifted) {
        endDrag();
        if (e.type === 'pointercancel') return;
        sel = d.id; transform(d.id, rot);
        return;
      }
      const p = P(d.id);
      if (d.snap && e.type !== 'pointercancel') p.at = d.snap;
      else { p.at = null; if (d.from === 'tray' && e.type !== 'pointercancel') say("It doesn't fit there.", 1800); }
      endDrag(); check();
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);

    const go = (d, level) => { st = make(d, level); sel = -1; flash = -1; $('in-over').hidden = true; check(); };
    el.addEventListener('click', e => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      const x = a.dataset.a;
      if (x === 'back') api.exit();
      else if (x === 'restart') { st.pieces.forEach(p => { if (!p.pin) p.at = null; }); st.won = false; sel = -1; $('in-over').hidden = true; check(); }
      else if (x === 'diff') { const d = +a.dataset.d; if (d !== st.d || st.won) go(d, prog[d]); }
      else if (x === 'next') go(st.d, prog[st.d]);
      else if (x === 'rot' && sel >= 0) transform(sel, rot);
      else if (x === 'flip' && sel >= 0) transform(sel, flip);
      else if (x === 'hint') hint();
      else if (x === 'solve') { if (st.won) go(st.d, prog[st.d]); else $('in-ask').hidden = false; }
      else if (x === 'reveal') { $('in-ask').hidden = true; reveal(); }
      else if (x === 'keep') $('in-ask').hidden = true;
    });
    const onResize = () => renderTray();
    window.addEventListener('resize', onResize);

    check();
    if (st.won && !st.shown) $('in-over').hidden = false;
    return { state: () => st, unmount() { endDrag(); clearTimeout(msgTimer); window.removeEventListener('resize', onResize); } };
  }

  const icon = `<svg class="ic" viewBox="0 0 64 64" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="6" width="52" height="52" rx="8" stroke-opacity=".6"/><path d="M12 12h26v13H25v13H12z" fill="#fff" fill-opacity=".9" stroke="none"/><path d="M42 12h10v40H38V38h4z" fill="#fff" fill-opacity=".45" stroke="none"/><path d="M29 29h9v9h-9z" fill="#fff" fill-opacity=".25" stroke="#fff" stroke-dasharray="3 3"/></svg>`;

  Hub.register({
    id: 'inlay', name: 'Inlay', glaze: '#7a5236', icon,
    blurb: 'Turn and flip the loose pieces to fill every gap in the tray.',
    bestLabel: n => n + ' solved', mount
  });
}
