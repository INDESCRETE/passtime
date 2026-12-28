/* Passtime hub: game registry, hash router and per-device storage.
   A game registers itself with:
     Hub.register({ id, name, glaze, blurb, icon, preview?, mount? })
   mount(el, api) draws the game into el and returns { unmount(), state() }.
   Entries without mount() are listed as "coming soon". */
{
  const NS = 'passtime:';
  // Values the browser refused to store. Keeps a game going for this visit when storage is blocked or full.
  const unsaved = new Map();
  const Store = {
    get(k, f) {
      try { const v = unsaved.has(k) ? unsaved.get(k) : localStorage.getItem(NS + k); return v == null ? f : JSON.parse(v); } catch (e) { return f; }
    },
    set(k, v) {
      const s = JSON.stringify(v);
      try { localStorage.setItem(NS + k, s); unsaved.delete(k); } catch (e) { unsaved.set(k, s); }
    },
    del(k) { unsaved.delete(k); try { localStorage.removeItem(NS + k); } catch (e) {} },
    // Can this browser keep anything after the page closes?
    works() { try { localStorage.setItem(NS + 'probe', '1'); localStorage.removeItem(NS + 'probe'); return true; } catch (e) { return false; } }
  };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = n => Number(n || 0).toLocaleString();

  const games = [];
  let current = null;
  let hot = {};

  // The small, stable interface every game gets. Nothing else is shared.
  const apiFor = id => ({
    best: () => Store.get(id + ':best', 0),
    score(n) { const b = Store.get(id + ':best', 0); if (n > b) Store.set(id + ':best', n); return n > b; },
    load() { const h = hot.saves && hot.saves[id]; if (h) { delete hot.saves[id]; return h; } return Store.get(id + ':save', null); },
    save: s => Store.set(id + ':save', s),
    clear: () => Store.del(id + ':save'),
    exit() { location.hash = ''; }
  });

  const tile = (g, feat) => {
    const best = Store.get(g.id + ':best', 0);
    const style = `style="--g:${esc(g.glaze)}"`;
    if (!g.mount) return `<div class="tile soon" ${style}>${g.icon || ''}<h2>${esc(g.name)}</h2><p>${esc(g.blurb)}</p><span class="badge">Coming soon</span></div>`;
    if (feat) return `<a class="tile feat" href="#${esc(g.id)}" ${style}><div class="info"><h2>${esc(g.name)}</h2><p>${esc(g.blurb)}</p><p class="best">${best ? 'Your best ' + fmt(best) : 'No score yet'}</p><span class="play">Play</span></div>${g.preview ? g.preview() : ''}</a>`;
    return `<a class="tile" href="#${esc(g.id)}" ${style}>${g.icon || ''}<h2>${esc(g.name)}</h2><p>${esc(g.blurb)}</p><span class="badge">${best ? (g.bestLabel ? g.bestLabel(best) : 'Best ' + fmt(best)) : 'Play'}</span></a>`;
  };

  const renderHub = () => {
    let featured = false;
    const playable = games.filter(g => g.mount), soon = games.filter(g => !g.mount);
    document.getElementById('shelf').innerHTML = playable.concat(soon).map(g => {
      const f = g.mount && !featured; if (f) featured = true; return tile(g, f);
    }).join('');
  };

  const route = () => {
    const hub = document.getElementById('hub'), stage = document.getElementById('stage');
    const g = games.find(x => x.mount && x.id === location.hash.slice(1));
    if (current) { current.inst.unmount && current.inst.unmount(); current = null; stage.innerHTML = ''; }
    if (g) {
      hub.hidden = true; stage.hidden = false;
      current = { id: g.id, inst: g.mount(stage, apiFor(g.id)) || {} };
    } else {
      stage.hidden = true; hub.hidden = false; renderHub();
    }
    window.scrollTo(0, 0);
  };

  window.Hub = {
    Store, esc, fmt,
    // Seeded random (same level number always gives the same puzzle).
    rng(seed) { let x = (seed * 16807 + 12345) % 2147483647 || 1; return () => (x = x * 16807 % 2147483647) / 2147483647; },
    // Shared back button for a game's top bar.
    back: '<button class="btn back" data-a="back" aria-label="Back to games"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button>',
    // Colours that stay distinct from each other, for sorting and pairing games.
    PALETTE: ['#2f5bd3', '#f0b429', '#16a394', '#e2557a', '#ec7a2d', '#8b5cf6', '#7cc242', '#45c4e8', '#8a5a3c', '#e8e2d6'],
    register(g) { games.push(g); },
    start() {
      if (!Store.works() && !window.CloudSave.on) document.getElementById('foot').textContent = "This browser isn't letting Passtime save, so games will be lost when you close it. Turning off Private Browsing usually fixes this.";
      // Ask the browser not to clear saves when it tidies up old sites.
      try { navigator.storage.persist().catch(() => {}); } catch (e) {}
      const boot = d => {
        hot = d || {};
        window.addEventListener('hashchange', route);
        route();
        const h = window.claude && window.claude.hot;
        if (h && h.snapshot) h.snapshot(() => ({ saves: current && current.inst.state ? { [current.id]: current.inst.state() } : {} }));
      };
      const h = window.claude && window.claude.hot;
      h && h.ready ? h.ready(boot) : boot((h && h.data) || {});
    }
  };
}
