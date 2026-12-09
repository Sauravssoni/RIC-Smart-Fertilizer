/* Shared event-log store. The ONLY persisted truth is the append-only event log; state is always
 * recomputed by the engine. "Shared storage" here means browser localStorage + BroadcastChannel across
 * tabs of one browser profile. It is NOT a server, has no authentication and is not multi-user. */
(function (g) {
'use strict';
const nodeReq = typeof module !== 'undefined' && module.exports && typeof require !== 'undefined';
const E = nodeReq ? require('./engine.js') : g.URV.engine;
const S = nodeReq ? require('./seed.js') : g.URV.seed;
const KEY = 'urvara.slic.sim.v1', SCHEMA = 1, MAX_ARCHIVES = 3;

function create(opts = {}) {
  const storage = 'storage' in opts ? opts.storage : (function () { try { return g.localStorage; } catch (e) { return null; } })();
  const channel = 'channel' in opts ? opts.channel : (function () { try { return typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('urvara-slic-sim') : null; } catch (e) { return null; } })();
  const listeners = new Set();
  const store = { events: [], state: E.createState(), mode: 'memory', incompatible: null, writeError: null };

  const notify = why => listeners.forEach(fn => { try { fn(store.state, why); } catch (e) { if (g.console) console.error(e); } });
  function read() {
    if (!storage) return null; const raw = storage.getItem(KEY); if (raw == null) return { events: [] };
    try { const o = JSON.parse(raw); return o; } catch (e) { return { corrupt: true }; }
  }
  function write() {
    if (!storage) return false;
    try { storage.setItem(KEY, JSON.stringify({ schema: SCHEMA, seedId: S.SEED_ID, events: store.events })); store.writeError = null; return true; }
    catch (e) { store.writeError = String(e && e.name || e); store.mode = 'memory'; return false; }
  }
  function load() {
    const o = read();
    if (o === null) { store.mode = 'memory'; return; }
    if (o.corrupt || (o.events && o.events.length && (o.schema !== SCHEMA || o.seedId !== S.SEED_ID))) {
      store.incompatible = { schema: o.schema, seedId: o.seedId, corrupt: !!o.corrupt, count: o.events ? o.events.length : 0 }; store.mode = 'blocked'; return;   // never overwrite silently
    }
    store.mode = 'shared'; store.events = o.events || []; store.state = E.replay(store.events);
  }
  /** Re-read the shared log (another tab appended, or reset). Incremental when it is a pure extension. */
  function reload() {
    if (store.mode !== 'shared') return; const o = read(); if (!o || o.corrupt) return;
    const ev = o.events || [];
    if (ev.length === store.events.length && (ev.length === 0 || ev[ev.length - 1].seq === store.events[store.events.length - 1].seq)) return;
    const ext = ev.length > store.events.length && store.events.every((e, i) => ev[i] && ev[i].seq === e.seq);
    if (ext) { for (let i = store.events.length; i < ev.length; i++) store.state = E.reduce(store.state, ev[i]); store.events = ev; }
    else { store.events = ev; store.state = E.replay(ev); }
    notify('remote');
  }
  /** Append one event. Re-syncs with the shared log first so guards always run against the latest state. */
  function dispatch(event) {
    if (store.mode === 'blocked') throw new Error('STORE_BLOCKED_INCOMPATIBLE_DATA');
    if (store.mode === 'shared') reload();
    const ev = Object.assign({}, event, { seq: store.events.length, rules: E.RULES });   /* the rule set this event was made under: older events carry none and replay under the earlier rules */
    store.state = E.reduce(store.state, ev); store.events = store.events.concat([ev]);
    if (store.mode === 'shared' && !write()) { /* mode flipped to memory; keep working, banner shows it */ }
    if (channel) { try { channel.postMessage({ t: 'append', n: store.events.length }); } catch (e) { /* ignore */ } }
    notify('local'); return ev;
  }
  /** Explicit, user-confirmed archive-and-reset. The previous log is kept under an archive key. */
  function archiveAndReset() {
    if (storage && store.events.length) {
      const stamp = store.events.length + '-' + Date.now(); try { storage.setItem(KEY + '.archive.' + stamp, JSON.stringify({ schema: SCHEMA, seedId: S.SEED_ID, events: store.events })); } catch (e) { /* best effort */ }
      const ks = []; for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k && k.startsWith(KEY + '.archive.')) ks.push(k); }
      ks.sort().slice(0, Math.max(0, ks.length - MAX_ARCHIVES)).forEach(k => storage.removeItem(k));
    }
    store.events = []; store.state = E.createState(); store.incompatible = null; store.mode = storage ? 'shared' : 'memory'; write(); if (channel) { try { channel.postMessage({ t: 'reset' }); } catch (e) { /* ignore */ } } notify('reset');
  }
  /* Evaluator isolation. stash() moves the visitor's own simulation aside (persisted under a dedicated key, so a reload or a
   * closed tab never loses it) and starts from a clean seed; restore() puts it back. A stash that already exists is never
   * overwritten: the log then in use is an evaluator run and is archived like any reset. */
  const STASH = KEY + '.stash'; let memStash = null;
  function readStash() {
    if (!storage) return memStash; try { const o = JSON.parse(storage.getItem(STASH) || 'null'); return o && Array.isArray(o.events) && o.schema === SCHEMA && o.seedId === S.SEED_ID ? o : null; } catch (e) { return null; }
  }
  function stash() {
    if (store.mode === 'blocked') return { ok: false, reason: 'BLOCKED' };
    if (store.mode === 'shared') reload();
    const had = readStash(); let saved = 0;
    if (!had && store.events.length) {
      const rec = { schema: SCHEMA, seedId: S.SEED_ID, events: store.events, at: Date.now() };
      if (storage) { try { storage.setItem(STASH, JSON.stringify(rec)); } catch (e) { return { ok: false, reason: 'WRITE' }; } } else memStash = rec;
      saved = store.events.length;
    }
    archiveAndReset(); return { ok: true, saved, kept: had ? had.events.length : 0 };
  }
  function restore() {
    const rec = readStash(); if (!rec) return { ok: false, reason: 'NONE' };
    if (storage && store.events.length) {      // the evaluator run is archived, never silently discarded
      try { storage.setItem(KEY + '.archive.' + store.events.length + '-' + Date.now(), JSON.stringify({ schema: SCHEMA, seedId: S.SEED_ID, events: store.events })); } catch (e) { /* best effort */ }
    }
    store.events = rec.events.slice(); store.state = E.replay(store.events); store.incompatible = null; store.mode = storage ? 'shared' : 'memory';
    if (storage) { try { storage.removeItem(STASH); } catch (e) { /* ignore */ } } else memStash = null;
    write(); if (channel) { try { channel.postMessage({ t: 'reset' }); } catch (e) { /* ignore */ } } notify('restore'); return { ok: true, restored: store.events.length };
  }
  function stashInfo() { const r = readStash(); return r ? { count: r.events.length, at: r.at || 0 } : null; }
  load();
  if (storage && g.addEventListener) g.addEventListener('storage', e => { if (e.key === KEY) reload(); });
  if (channel) channel.onmessage = () => reload();
  return Object.assign(store, { getState: () => store.state, getEvents: () => store.events, dispatch, subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); }, reload, archiveAndReset, stash, restore, stashInfo });
}
const api = { create, KEY, SCHEMA };
g.URV = g.URV || {}; g.URV.store = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
