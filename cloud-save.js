/* Keeps saves in the artifact's own database when Passtime runs on claude.ai,
   because browser storage inside that viewer can be missing or wiped.
   On the normal website there is no window.claude and this file does nothing.
   Each Hub.Store key is one document: { v: JSON text or null when deleted, t: time saved }. */
{
  const WAIT = 15000, RETRY = 3000, TIMES = 'cloud:times';
  const { get, set, del } = Hub.Store;
  const foot = t => { document.getElementById('foot').textContent = t; };
  const SAVED = 'Scores and games in progress are saved to your Claude account.';

  let saves = null;          // this player's collection
  const times = get(TIMES, {});
  const waiting = new Map(); // key -> newest document not sent yet
  const known = new Map();   // key -> v last stored, so unchanged saves are not resent
  const busy = new Set();    // one write at a time per key

  const send = async k => {
    if (busy.has(k)) return;
    busy.add(k);
    while (waiting.has(k)) {
      const d = waiting.get(k);
      waiting.delete(k);
      try { await saves.doc(k).set(d); known.set(k, d.v); foot(SAVED); }
      catch (e) {
        if (!waiting.has(k)) waiting.set(k, d);
        foot("Your latest move hasn't been saved yet. Trying again.");
        await new Promise(r => setTimeout(r, RETRY));
      }
    }
    busy.delete(k);
  };
  const push = (k, v) => {
    if (!waiting.has(k) && !busy.has(k) && known.get(k) === v) return;
    const t = Date.now();
    times[k] = t; set(TIMES, times);
    waiting.set(k, { v, t }); send(k);
  };

  // First answer that the server itself confirmed.
  const readAll = col => new Promise((ok, fail) => {
    const stop = col.onSnapshot(s => { if (!s.metadata.fromCache) { ok(s.docs); setTimeout(() => stop()); } }, fail);
  });
  const connect = async () => {
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    const id = db && user && await user.id();
    if (!id) throw new Error('no database in this view');
    const col = db.collection('data/users/' + id);
    return { col, docs: await readAll(col) };
  };

  window.CloudSave = {
    on: false,
    // Resolves once saves are in place, or after WAIT if they can't be reached.
    async restore() {
      if (!(window.claude && window.claude.use)) return;
      const shelf = document.getElementById('shelf');
      shelf.textContent = 'Loading your saved games…';
      try {
        const { col, docs } = await Promise.race([connect(), new Promise((_, no) => setTimeout(() => no(new Error('timed out')), WAIT))]);
        saves = col;
        docs.forEach(s => {
          const { v, t } = s.data();
          known.set(s.id, v);
          if (t <= (times[s.id] || 0)) return; // this browser has something newer
          times[s.id] = t;
          if (v == null) del(s.id); else set(s.id, JSON.parse(v));
        });
        set(TIMES, times);
        Hub.Store.set = (k, v) => { set(k, v); push(k, JSON.stringify(v)); };
        Hub.Store.del = k => { del(k); push(k, null); };
        // Send anything this browser has that never reached the database.
        Object.keys(times).forEach(k => { const v = get(k, null); push(k, v == null ? null : JSON.stringify(v)); });
        window.CloudSave.on = true;
        foot(SAVED);
      } catch (e) {
        window.CloudSave.on = true; // the note below replaces the hub's own
        foot("Couldn't reach your saved games, so progress from this visit may not be kept. Close and reopen to try again.");
      }
    }
  };
}
