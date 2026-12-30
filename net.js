// Talks to other players. Three ways with one shape: Claude artifact rooms, direct browser links (PeerJS), or tabs on one computer.
// on.state(id, data): the newest state of a player. on.msg(id, data): something that happened once. on.leave(id).
const rid = () => Math.random().toString(36).slice(2, 8), CAP = 20;
export const place = () => (new URLSearchParams(location.search).get('net') === 'tabs' ? 'tabs' : window.claude?.use ? 'claude' : 'peer');
export async function connect(code, on) { return { tabs, claude: rooms, peer }[place()](code.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20) || 'lobby', on); }

async function tabs(code, on) {
  const id = rid(), ch = new BroadcastChannel('molotov-' + code), seen = new Map(), gone = (q) => { if (seen.delete(q)) on.leave(q); };
  ch.onmessage = ({ data: [f, k, d] }) => { if (k === 'b') return gone(f); seen.set(f, Date.now()); k === 's' ? on.state(f, d) : on.msg(f, d); };
  setInterval(() => { for (const [q, t] of seen) if (Date.now() - t > 6000) gone(q); }, 1000); addEventListener('pagehide', () => ch.postMessage([id, 'b']));
  return { id, state: (d) => ch.postMessage([id, 's', d]), send: (d) => ch.postMessage([id, 'm', d]) };
}

async function rooms(code, on) { // presence carries both: anyone who can open the page may set it
  const room = await window.claude.use('room'); if (!room) throw Error('This page cannot connect players here.'); const r = await room.join(code), ring = [], last = new Map(); let n = 0, st = {}, me;
  for (let i = 0; i < 60 && !(me = r.peers().find((p) => p.sameTab)); i++) await new Promise((q) => setTimeout(q, 100)); if (!me) throw Error('Could not reach the other players.');
  const push = () => r.presence({ s: st, e: ring }).catch(() => 0);
  r.onPeers((c) => { for (const p of c.left) { last.delete(p.peer); on.leave(p.peer); } for (const p of [...c.joined, ...c.updated]) { if (p.sameTab || p.kind !== 'viewer') continue; const { s, e } = p.presence, list = Array.isArray(e) ? e : []; if (!last.has(p.peer)) last.set(p.peer, list.reduce((m, q) => Math.max(m, +q[0] || 0), 0)); if (s) on.state(p.peer, s); for (const [k, d] of list) if (k > last.get(p.peer)) { last.set(p.peer, k); on.msg(p.peer, d); } } });
  return { id: me.peer, state: (d) => { st = d; push(); }, send: (d) => { ring.push([++n, d]); while (ring.length > 10 || (ring.length > 1 && JSON.stringify(ring).length > 1900)) ring.shift(); push(); } };
}

// One browser is the hub and passes messages along. If it leaves, the next one to claim the name takes over.
async function peer(code, on) {
  if (!window.Peer) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'lib/peerjs.min.js'; s.onload = ok; s.onerror = () => no(Error('The online part did not load.')); document.head.append(s); });
  const id = rid(), known = new Map(), q = (new URLSearchParams(location.search).get('broker') || '').match(/^(localhost|127\.0\.0\.1):\d+$/)?.[0], opt = q ? { host: q.split(':')[0], port: +q.split(':')[1], path: '/', secure: false, config: { iceServers: [] } } : {}, net = { id, state: (d) => out([id, 's', d]), send: (d) => out([id, 'm', d]) };
  let hub = null, conns = new Map(), up = null, room = 1, P, dead = false; const gone = (x) => { if (known.delete(x)) on.leave(x); };
  const take = ([f, k, d]) => { if (f === id) return; if (k === 'b') return gone(f); known.set(f, Date.now()); k === 's' ? on.state(f, d) : on.msg(f, d); };
  const out = (p, not) => { if (hub) { for (const [x, c] of conns) if (x !== not && c.open && !(p[1] === 's' && c.dataChannel?.bufferedAmount > 60000)) c.send(p); } else if (up?.open) up.send(p); };
  const claim = () => new Promise((ok, no) => { P = new Peer(`molotov-v1-${code}-${room}`, opt); const t = setTimeout(() => no(Error('The meeting point did not answer.')), 12000); P.on('open', () => { clearTimeout(t); hub = P; conns = new Map(); P.on('connection', (c) => { let who; c.on('data', (p) => { if (!Array.isArray(p) || typeof p[0] !== 'string' || p[0].length > 12) return; if (!who) { if (p[1] !== 'hi') return; if (conns.size >= CAP) { c.send([id, 'full']); setTimeout(() => c.close(), 500); return; } who = p[0]; conns.set(who, c); return; } if (p[0] !== who) return; take(p); out(p, who); }); c.on('close', () => { if (who && conns.get(who) === c) { conns.delete(who); gone(who); out([who, 'b']); } }); }); P.on('disconnected', () => { if (!P.destroyed) setTimeout(() => P.destroyed || P.reconnect(), 1500); }); ok(true); }); P.on('error', (e) => { if (e.type === 'unavailable-id') { clearTimeout(t); P.destroy(); ok(false); } else if (!hub) { clearTimeout(t); P.destroy(); no(Error('Could not reach the other players.')); } }); });
  const link = () => new Promise((ok) => { hub = null; P = new Peer(opt); const fail = (v) => { clearTimeout(t); ok(v); }, t = setTimeout(() => { P.destroy(); fail(false); }, 9000); P.on('error', () => { P.destroy(); fail(false); }); P.on('open', () => { const c = P.connect(`molotov-v1-${code}-${room}`, { reliable: true }); c.on('open', () => { up = c; c.send([id, 'hi']); setTimeout(() => fail(true), 350); }); c.on('data', (p) => { if (p[1] === 'full') { room++; P.destroy(); fail('full'); } else take(p); }); c.on('close', () => { if (up !== c || dead) return; up = null; P.destroy(); again(); }); }); });
  const meet = async () => { for (let i = 0; i < 8; i++) { if (await claim()) return; const r = await link(); if (r === true) return; if (r !== 'full') await new Promise((w) => setTimeout(w, 400 + Math.random() * 1400)); } throw Error('Could not reach the other players.'); };
  const again = async () => { for (let i = 0; i < 6; i++) { try { await new Promise((w) => setTimeout(w, Math.random() * 1500)); await meet(); return; } catch { /* try again */ } } for (const x of [...known.keys()]) gone(x); on.down?.(); };
  addEventListener('pagehide', () => { dead = true; out([id, 'b']); P?.destroy(); }); setInterval(() => { for (const [x, t] of known) if (Date.now() - t > 9000) gone(x); }, 1500); await meet(); return net;
}
