/* Tessera: drag tile shapes onto an 8x8 tray. Fill a row or column to clear it.
   Pure rules first (no DOM), then the view. */
{
  const N = 8;
  const GLAZE = ['#2f5bd3', '#f0b429', '#16a394', '#e2557a', '#ec7a2d', '#8b5cf6'];

  // ---- shapes: base forms, expanded to every rotation and mirror ----
  const BASE = [
    [[[0,0]], 2],
    [[[0,0],[0,1]], 3],
    [[[0,0],[0,1],[0,2]], 3],
    [[[0,0],[0,1],[0,2],[0,3]], 2],
    [[[0,0],[0,1],[0,2],[0,3],[0,4]], 1],
    [[[0,0],[0,1],[1,0],[1,1]], 3],
    [[[0,0],[0,1],[0,2],[1,0],[1,1],[1,2]], 1],
    [[[0,0],[0,1],[0,2],[1,0],[1,1],[1,2],[2,0],[2,1],[2,2]], 1],
    [[[0,0],[1,0],[1,1]], 3],
    [[[0,0],[1,0],[2,0],[2,1]], 2],
    [[[0,0],[1,0],[2,0],[2,1],[2,2]], 1],
    [[[0,0],[0,1],[0,2],[1,1]], 2],
    [[[0,1],[0,2],[1,0],[1,1]], 2]
  ];
  const norm = s => {
    const r0 = Math.min(...s.map(p => p[0])), c0 = Math.min(...s.map(p => p[1]));
    return s.map(([r, c]) => [r - r0, c - c0]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  };
  const rot = s => norm(s.map(([r, c]) => [c, -r]));
  const flip = s => norm(s.map(([r, c]) => [r, -c]));
  const SHAPES = [];
  BASE.forEach(([b, wt]) => {
    const seen = new Map();
    let s = norm(b);
    for (let f = 0; f < 2; f++) { for (let k = 0; k < 4; k++) { seen.set(JSON.stringify(s), s); s = rot(s); } s = flip(s); }
    const list = [...seen.values()];
    list.forEach(cells => SHAPES.push({
      cells, wt: wt / list.length,
      h: Math.max(...cells.map(p => p[0])) + 1,
      w: Math.max(...cells.map(p => p[1])) + 1
    }));
  });
  const TOTAL = SHAPES.reduce((a, s) => a + s.wt, 0);

  // ---- rules ----
  const pick = () => { let x = Math.random() * TOTAL; for (let i = 0; i < SHAPES.length; i++) { x -= SHAPES[i].wt; if (x <= 0) return i; } return 0; };
  const fits = (g, s, r, c) => SHAPES[s].cells.every(([dr, dc]) => {
    const R = r + dr, C = c + dc;
    return R >= 0 && C >= 0 && R < N && C < N && g[R * N + C] < 0;
  });
  const canFit = (g, s) => { for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (fits(g, s, r, c)) return true; return false; };
  const deal = g => {
    let t;
    for (let k = 0; k < 40; k++) {
      t = [0, 1, 2].map(() => ({ s: pick(), g: Math.floor(Math.random() * GLAZE.length) }));
      if (t.some(p => canFit(g, p.s))) break;
    }
    return t;
  };
  const fullLines = g => {
    const out = new Set(); let n = 0;
    for (let a = 0; a < N; a++) {
      let row = true, col = true;
      for (let b = 0; b < N; b++) { if (g[a * N + b] < 0) row = false; if (g[b * N + a] < 0) col = false; }
      if (row) { n++; for (let b = 0; b < N; b++) out.add(a * N + b); }
      if (col) { n++; for (let b = 0; b < N; b++) out.add(b * N + a); }
    }
    return { n, cells: out };
  };
  const fresh = () => {
    const grid = Array(N * N).fill(-1);
    return { grid, tray: deal(grid), score: 0, streak: 0, miss: 0, undo: 1, prev: null, over: false };
  };
  const valid = s => s && Array.isArray(s.grid) && s.grid.length === N * N && Array.isArray(s.tray) && !s.over;

  // ---- hub preview: a posed board mid-game ----
  const POSE = '..0...1.' + '..00.11.' + '2....3..' + '22.3333.' + '5555.444' + '1.5...04' + '11..2004' + '3.2222..';
  const preview = () => `<div class="mini" aria-hidden="true">${[...POSE].map(ch => ch === '.' ? '<i></i>' : `<i class="t" style="--g:${GLAZE[ch]}"></i>`).join('')}</div>`;

  const pieceHTML = (sh, g, size) => `<div class="piece" style="grid-template-columns:repeat(${sh.w},${size});grid-template-rows:repeat(${sh.h},${size});--g:${GLAZE[g]}">${sh.cells.map(([r, c]) => `<i class="t" style="grid-area:${r + 1}/${c + 1}"></i>`).join('')}</div>`;

  function mount(el, api) {
    let st = api.load();
    if (!valid(st)) st = fresh();
    let bestStart = api.best();
    let drag = null, pv = [], timers = [];

    el.innerHTML = `<div class="game">
      <div class="bar">
        <button class="btn back" data-a="back" aria-label="Back to games"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button>
        <div class="score"><b id="ts-score">0</b><span>Best <span id="ts-best">0</span></span></div>
        <div class="acts"><button class="btn" data-a="undo" id="ts-undo">Undo</button><button class="btn" data-a="new" id="ts-new">New</button></div>
      </div>
      <div class="toast" id="ts-toast" aria-live="polite"></div>
      <div class="board" id="ts-board" aria-label="Tessera board">${'<div class="cell"></div>'.repeat(N * N)}</div>
      <div class="tray" id="ts-tray">${'<div class="slot"></div>'.repeat(3)}</div>
      <div class="over" id="ts-over" hidden><div class="card" role="dialog" aria-labelledby="ts-oh">
        <h2 id="ts-oh">No room left</h2><p class="big" id="ts-final">0</p><p id="ts-note"></p>
        <button class="btn pri" data-a="again">Play again</button><button class="btn" data-a="back">Back to games</button>
      </div></div>
    </div>`;
    const $ = id => el.querySelector('#' + id);
    const board = $('ts-board'), tray = $('ts-tray'), toast = $('ts-toast'), overEl = $('ts-over'), newBtn = $('ts-new');
    const cells = [...board.children], slots = [...tray.children];
    const later = (f, ms) => timers.push(setTimeout(f, ms));

    const renderBoard = flash => st.grid.forEach((v, i) => {
      const f = flash && flash.has(i), col = f ? flash.get(i) : v;
      cells[i].className = 'cell' + (col >= 0 ? ' t' : '') + (f ? ' pop' : '');
      cells[i].style.setProperty('--g', col >= 0 ? GLAZE[col] : 'transparent');
    });
    const renderTray = () => {
      const m = Math.max(12, Math.min(26, tray.clientWidth / 3 / 5.6)) + 'px';
      slots.forEach((s, i) => {
        const p = st.tray[i];
        s.innerHTML = p ? pieceHTML(SHAPES[p.s], p.g, m) : '';
        if (p && !canFit(st.grid, p.s)) s.firstChild.classList.add('no');
      });
    };
    const renderInfo = () => {
      $('ts-score').textContent = Hub.fmt(st.score);
      $('ts-best').textContent = Hub.fmt(Math.max(api.best(), st.score));
      $('ts-undo').disabled = !(st.undo > 0 && st.prev);
    };
    const render = () => { renderBoard(); renderTray(); renderInfo(); };
    const say = txt => { toast.textContent = txt; toast.classList.remove('show'); void toast.offsetWidth; toast.classList.add('show'); };

    const showOver = () => {
      $('ts-final').textContent = Hub.fmt(st.score);
      const nb = st.score > bestStart && st.score > 0;
      $('ts-note').textContent = nb ? 'New best score!' : 'Best ' + Hub.fmt(api.best());
      $('ts-note').className = nb ? 'nb' : '';
      overEl.hidden = false;
      api.clear();
    };

    // ---- moves ----
    const place = (i, r, c) => {
      const p = st.tray[i], sh = SHAPES[p.s], g = st.grid;
      const { prev, ...snap } = st;
      const before = JSON.parse(JSON.stringify(snap));
      sh.cells.forEach(([dr, dc]) => { g[(r + dr) * N + c + dc] = p.g; });
      let gain = sh.cells.length;
      const { n, cells: cl } = fullLines(g), flash = new Map();
      if (n) {
        st.streak++; st.miss = 0;
        const bonus = 10 * n * n * Math.min(st.streak, 8);
        gain += bonus;
        cl.forEach(k => { flash.set(k, g[k]); g[k] = -1; });
        const clean = g.every(v => v < 0);
        if (clean) gain += 300;
        say(clean ? `Spotless! +${gain}` : (n > 1 ? `${n} lines` : 'Clear') + (st.streak > 1 ? `, combo ×${st.streak}` : '') + ` +${gain}`);
      } else if (++st.miss >= 3) st.streak = 0;
      st.score += gain;
      st.tray[i] = null;
      if (st.tray.every(x => !x)) st.tray = deal(g);
      st.over = !st.tray.some(x => x && canFit(g, x.s));
      st.prev = st.undo > 0 ? before : null;
      api.score(st.score);
      renderBoard(flash); renderTray(); renderInfo();
      if (flash.size) later(() => { if (!drag) renderBoard(); else flash.forEach((_, k) => cells[k].classList.remove('pop', 't')); }, 320);
      if (st.over) later(showOver, 650); else api.save(st);
    };
    const undo = () => {
      if (!(st.undo > 0 && st.prev)) return;
      st = { ...st.prev, undo: st.undo - 1, prev: null, over: false };
      overEl.hidden = true; render(); api.save(st); say('Move undone');
    };
    const reset = () => {
      bestStart = api.best(); st = fresh(); overEl.hidden = true; render(); api.save(st); toast.textContent = '';
    };

    // ---- drag and drop ----
    const clearPv = () => { pv.forEach(i => cells[i].classList.remove('pv', 'clr')); pv = []; };
    const showPv = (s, r, c, g) => {
      clearPv();
      if (!fits(st.grid, s, r, c)) return false;
      const tmp = st.grid.slice();
      SHAPES[s].cells.forEach(([dr, dc]) => {
        const i = (r + dr) * N + c + dc; tmp[i] = g;
        cells[i].classList.add('pv'); cells[i].style.setProperty('--g', GLAZE[g]); pv.push(i);
      });
      fullLines(tmp).cells.forEach(i => { cells[i].classList.add('clr'); pv.push(i); });
      return true;
    };
    const metrics = () => {
      const a = cells[0].getBoundingClientRect(), b = cells[1].getBoundingClientRect();
      return { ox: a.left, oy: a.top, cw: a.width, pitch: b.left - a.left, gap: b.left - a.right };
    };
    const move = e => {
      if (!drag || e.pointerId !== drag.id) return;
      const { m, sh, gh } = drag;
      const W = sh.w * m.pitch - m.gap, H = sh.h * m.pitch - m.gap;
      const x = e.clientX - W / 2, y = e.clientY - (drag.lift ? H + drag.lift : H / 2);
      gh.style.transform = `translate(${x}px,${y}px)`;
      const c = Math.round((x - m.ox) / m.pitch), r = Math.round((y - m.oy) / m.pitch);
      if (r !== drag.r || c !== drag.c) { drag.r = r; drag.c = c; drag.ok = showPv(drag.p.s, r, c, drag.p.g); }
    };
    const stopListening = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
    const up = e => {
      if (!drag || e.pointerId !== drag.id) return;
      stopListening();
      const d = drag; drag = null;
      d.gh.remove(); d.slot.classList.remove('lift'); clearPv();
      if (d.ok && e.type === 'pointerup') place(d.i, d.r, d.c); else renderBoard();
    };
    tray.addEventListener('pointerdown', e => {
      const slot = e.target.closest('.slot'), i = slots.indexOf(slot), p = slot && st.tray[i];
      if (!p || st.over || drag) return;
      e.preventDefault();
      const m = metrics(), sh = SHAPES[p.s];
      const gh = document.createElement('div');
      gh.className = 'ghost';
      gh.innerHTML = pieceHTML(sh, p.g, m.cw + 'px');
      gh.firstChild.style.gap = m.gap + 'px';
      document.body.appendChild(gh);
      slot.classList.add('lift');
      drag = { i, p, sh, m, gh, slot, id: e.pointerId, lift: e.pointerType === 'mouse' ? 0 : Math.max(44, m.pitch), r: null, c: null, ok: false };
      move(e);
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    });

    // ---- buttons ----
    let armT = 0;
    const disarm = () => { clearTimeout(armT); newBtn.classList.remove('arm'); newBtn.textContent = 'New'; };
    el.addEventListener('click', e => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      const act = a.dataset.a;
      if (act === 'back') api.exit();
      else if (act === 'undo') undo();
      else if (act === 'again') reset();
      else if (act === 'new') {
        if (st.score > 0 && !st.over && !newBtn.classList.contains('arm')) {
          newBtn.classList.add('arm'); newBtn.textContent = 'Sure?'; armT = setTimeout(disarm, 2500); return;
        }
        disarm(); reset();
      }
    });
    const onResize = () => { if (!drag) renderTray(); };
    window.addEventListener('resize', onResize);

    render();
    if (st.over) showOver();

    return {
      state: () => st,
      unmount() {
        stopListening(); if (drag) drag.gh.remove(); drag = null;
        timers.forEach(clearTimeout); clearTimeout(armT);
        window.removeEventListener('resize', onResize);
      }
    };
  }

  Hub.register({
    id: 'tessera', name: 'Tessera', glaze: '#2f5bd3',
    blurb: 'Drag tile shapes onto the tray. Fill a row or column to clear it, and keep going as long as there is room.',
    preview, mount
  });
}
