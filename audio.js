// Every sound is synthesised here; there are no audio files.
let ac, out, wet, noiseBuf, droneGain;
const rnd = (a, b) => a + Math.random() * (b - a);
export const vol = { v: 0.8 };
export function startAudio() {
  if (ac) { ac.resume(); return; }
  ac = new (window.AudioContext || window.webkitAudioContext)();
  const comp = ac.createDynamicsCompressor(); comp.connect(ac.destination);
  out = ac.createGain(); out.gain.value = vol.v; out.connect(comp);
  const ir = ac.createBuffer(2, ac.sampleRate * 3.2, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2.6); }
  const cv = ac.createConvolver(); cv.buffer = ir; wet = ac.createGain(); wet.gain.value = 0.5; wet.connect(cv); cv.connect(out);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const n = noiseBuf.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
  droneGain = ac.createGain(); droneGain.gain.value = 0.16; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 170; lp.connect(droneGain); droneGain.connect(out); droneGain.connect(wet);
  for (const f of [36.7, 37.1, 55.2, 77.9]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const g = ac.createGain(); g.gain.value = 0.22; const l = ac.createOscillator(); l.frequency.value = rnd(0.03, 0.11); const lg = ac.createGain(); lg.gain.value = 0.16; l.connect(lg); lg.connect(g.gain); o.connect(g); g.connect(lp); o.start(); l.start(); }
  const w = ac.createBufferSource(); w.buffer = noiseBuf; w.loop = true; const wf = ac.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 320; wf.Q.value = 3; const wg = ac.createGain(); wg.gain.value = 0.05; const wl = ac.createOscillator(); wl.frequency.value = 0.07; const wlg = ac.createGain(); wlg.gain.value = 190; wl.connect(wlg); wlg.connect(wf.frequency); wl.start(); w.connect(wf); wf.connect(wg); wg.connect(out); w.start();
}
export function setVolume(v) { vol.v = v; if (out) out.gain.value = v; }
export function listener(p, f) { if (!ac) return; const L = ac.listener; if (L.positionX) { L.positionX.value = p.x; L.positionY.value = p.y; L.positionZ.value = p.z; L.forwardX.value = f.x; L.forwardY.value = f.y; L.forwardZ.value = f.z; } else { L.setPosition(p.x, p.y, p.z); L.setOrientation(f.x, f.y, f.z, 0, 1, 0); } }
function dest(pos, send = 0.6) {
  const g = ac.createGain(), s = ac.createGain(); s.gain.value = send; s.connect(wet);
  if (pos) { const p = ac.createPanner(); p.panningModel = 'HRTF'; p.refDistance = 2; p.rolloffFactor = 1.3; if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y, pos.z); g.connect(p); p.connect(out); p.connect(s); } else { g.connect(out); g.connect(s); }
  return g;
}
function noise(d, t, len, freq, q, gain, type = 'bandpass', to) { const s = ac.createBufferSource(); s.buffer = noiseBuf; const f = ac.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + len); f.Q.value = q; const g = ac.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0005, t + len); s.connect(f); f.connect(g); g.connect(d); s.start(t, rnd(0, 1)); s.stop(t + len); }
function tone(d, t, len, f0, f1, gain, type = 'sine', att = 0.003) { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + len); const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + att); g.gain.exponentialRampToValueAtTime(0.0004, t + len); o.connect(g); g.connect(d); o.start(t); o.stop(t + len + 0.02); }
let grit; function rough(d, t, len, f0, f1, gain, rate, form = 520) { // throaty voice: a saw through a clipper, fluttered at growl speed
  if (!grit) { grit = new Float32Array(257); for (let i = 0; i < 257; i++) grit[i] = Math.tanh((i / 128 - 1) * 5); } const o = ac.createOscillator(), o2 = ac.createOscillator(), w = ac.createWaveShaper(), am = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain(), g = ac.createGain(), b1 = ac.createBiquadFilter(), b2 = ac.createBiquadFilter(), n = ac.createBufferSource(), ng = ac.createGain();
  o.type = o2.type = 'sawtooth'; for (const [q, k] of [[o, 1], [o2, 1.513]]) { q.frequency.setValueAtTime(f0 * k, t); q.frequency.linearRampToValueAtTime(f1 * k, t + len); q.connect(w); } n.buffer = noiseBuf; n.loop = true; ng.gain.value = 0.55; n.connect(ng); ng.connect(w); w.curve = grit; w.connect(am); am.gain.value = 0.55; l.type = 'triangle'; l.frequency.setValueAtTime(rate, t); l.frequency.linearRampToValueAtTime(rate * 0.7, t + len); lg.gain.value = 0.45; l.connect(lg); lg.connect(am.gain);
  b1.type = 'lowpass'; b1.frequency.setValueAtTime(form * 1.6, t); b1.frequency.linearRampToValueAtTime(form, t + len); b2.type = 'peaking'; b2.frequency.value = form * 0.8; b2.gain.value = 9; am.connect(b1); b1.connect(b2); b2.connect(g); g.connect(d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + len * 0.18); g.gain.setValueAtTime(gain, t + len * 0.6); g.gain.exponentialRampToValueAtTime(0.0004, t + len); for (const q of [o, o2, l, n]) { q.start(t); q.stop(t + len + 0.03); } }
const S = {
  thunder() { const t = ac.currentTime, d = dest(null, 1.4); noise(d, t, 0.25, 2600, 0.6, 0.8, 'lowpass', 500); for (let i = 0; i < 6; i++) noise(d, t + 0.1 + i * rnd(0.2, 0.5), rnd(1, 2.6), rnd(90, 240), 0.7, 0.8 - i * 0.1, 'lowpass', 40); },
  flare(p) { const t = ac.currentTime, d = dest(p, 0.3); noise(d, t, 0.5, 3000, 0.8, 0.9, 'bandpass', 1200); for (let i = 0; i < 18; i++) noise(d, t + 0.3 + i * 0.5, 0.62, rnd(2200, 4200), 0.7, 0.16); },
  snap(p) { const t = ac.currentTime, d = dest(p, 0.9); noise(d, t, 0.06, 4200, 0.8, 1.6); tone(d, t, 0.5, 1900, 1700, 0.35, 'triangle'); tone(d, t, 0.3, 240, 90, 0.9, 'square'); },
  alarm(p) { const t = ac.currentTime, d = dest(p, 0.5); for (let i = 0; i < 14; i++) { tone(d, t + i * 0.055, 0.12, 2350, 2350, 0.34, 'triangle'); tone(d, t + i * 0.055, 0.1, 3560, 3560, 0.18); } },
  lift(p) { const t = ac.currentTime, d = dest(p, 0.7); rough(d, t, 2.6, 46, 38, 0.5, 13, 240); noise(d, t, 2.6, 420, 1.2, 0.35, 'bandpass', 160); for (let i = 0; i < 9; i++) noise(d, t + i * 0.28, 0.06, 1500, 3, 0.4); },
  hum(p) { const t = ac.currentTime, d = dest(p, 0.8); tone(d, t, 1.6, 110, 220, 0.16, 'sawtooth', 0.2); tone(d, t, 1.8, 330, 660, 0.09, 'triangle', 0.3); },
  choir() { const t = ac.currentTime, d = dest(null, 1.2); for (const f of [55, 82.4, 110, 130.8, 164.8, 220, 261.6]) { tone(d, t, 6.5, f, f * 1.006, 0.075, 'sawtooth', 2.4); tone(d, t, 6.5, f * 1.007, f, 0.06, 'triangle', 2.8); } },
  glitch() { const t = ac.currentTime, d = dest(null, 0.4); for (let i = 0; i < 16; i++) { const q = t + rnd(0, 1.1); tone(d, q, rnd(0.02, 0.08), rnd(300, 3200), rnd(200, 2600), 0.09, 'square'); noise(d, q, 0.03, rnd(900, 5000), 4, 0.3); } },
  gift() { const t = ac.currentTime, d = dest(null, 1.3); [220, 277.2, 329.6, 440, 554.4, 659.3, 880].forEach((f, i) => { tone(d, t + i * 0.17, 3.6, f, f, 0.1, 'triangle', 0.04); tone(d, t + i * 0.17, 2.8, f * 2, f * 2, 0.035, 'sine', 0.03); }); },
  radio() { const t = ac.currentTime, d = dest(null, 0.05); noise(d, t, 0.09, 2200, 2, 0.25); tone(d, t + 0.07, 0.07, 980, 980, 0.07, 'square'); tone(d, t + 0.15, 0.05, 1310, 1310, 0.05, 'square'); },
  boot(p) { const t = ac.currentTime, d = dest(p, 0.8); tone(d, t, 2.4, 28, 118, 0.5, 'sawtooth', 1.2); tone(d, t + 0.3, 2, 210, 640, 0.07, 'triangle', 1); for (const q of [0, 0.42, 0.84, 1.9]) { noise(d, t + q, 0.12, 1500, 1, 0.6); tone(d, t + q, 0.25, 160, 60, 0.6, 'square'); } },
  powerdown(p) { const t = ac.currentTime, d = dest(p, 1); tone(d, t, 2.6, 130, 22, 0.7, 'sawtooth'); noise(d, t, 0.5, 900, 0.8, 0.9); tone(d, t + 1.1, 0.7, 60, 26, 1.6); },
  servo() { const t = ac.currentTime, d = dest(null, 0.2); tone(d, t, 0.35, 190, 420, 0.1, 'sawtooth', 0.05); noise(d, t + 0.3, 0.06, 1700, 1.5, 0.4); },
  stomp(p, o) { const t = ac.currentTime, d = dest(p, 0.6); tone(d, t, 0.22, 74, 30, 1.1 * o.k); noise(d, t, 0.07, 480, 0.8, 0.55 * o.k); for (const f of [310, 517]) tone(d, t + 0.01, 0.16, f, f * 0.96, 0.05); noise(d, t - 0.0 + 0.1, 0.14, 2600, 3, 0.05); },
  cannon(p) { const t = ac.currentTime, d = dest(p, 0.75); noise(d, t, 0.05, 3000, 0.4, 1.3, 'lowpass'); noise(d, t, 0.2, 900, 0.5, 1.1, 'lowpass', 160); tone(d, t, 0.2, 170, 38, 1.5); noise(d, t + 0.05, 0.03, 5200, 3, 0.25); },
  clang(p) { const t = ac.currentTime, d = dest(p, 0.8); for (const f of [186, 311, 523, 947, 1580]) tone(d, t, rnd(0.3, 0.9), f * rnd(0.97, 1.03), f, 0.26); noise(d, t, 0.08, 2400, 0.7, 1); tone(d, t, 0.2, 100, 36, 1.3); },
  ric(p) { const t = ac.currentTime, d = dest(p, 0.6); noise(d, t, 0.05, 2800, 1, 0.5); if (Math.random() < 0.35) tone(d, t, 0.32, rnd(2200, 3600), rnd(900, 1500), 0.07); },
  steam() { const t = ac.currentTime, d = dest(null, 0.3); noise(d, t, 1.6, 5200, 0.6, 0.35, 'highpass'); tone(d, t, 0.12, 880, 880, 0.12, 'square'); tone(d, t + 0.18, 0.12, 880, 880, 0.12, 'square'); },
  growl(p) { const t = ac.currentTime; rough(dest(p, 0.7), t, rnd(1.5, 2.2), 48, 39, 0.8, 21, 340); },
  snarl(p) { const t = ac.currentTime, d = dest(p, 0.6); rough(d, t, rnd(0.55, 0.8), 74, 58, 1, 34, 900); noise(d, t, 0.35, 1900, 1.5, 0.35); },
  yelp(p) { const t = ac.currentTime, d = dest(p, 0.7); rough(d, t, 0.45, 150, 82, 1, 40, 1300); tone(d, t, 0.2, 90, 45, 0.9); },
  breath(p) { const t = ac.currentTime, d = dest(p, 0.4); noise(d, t, 0.7, 620, 1.3, 0.5, 'bandpass', 380); noise(d, t + 0.85, 0.9, 330, 1.2, 0.6, 'bandpass', 210); rough(d, t + 0.85, 0.7, 44, 38, 0.18, 18, 260); },
  sniff(p) { const t = ac.currentTime, d = dest(p, 0.3); for (let i = 0; i < 3; i++) noise(d, t + i * 0.17, 0.12, 1500, 1.6, 0.6, 'bandpass', 2300); },
  snort(p) { const t = ac.currentTime, d = dest(p, 0.5); noise(d, t, 0.32, 700, 0.9, 1.1, 'bandpass', 260); rough(d, t, 0.3, 60, 44, 0.5, 26, 420); },
  paw(p, o) { const t = ac.currentTime, d = dest(p, 0.6); tone(d, t, 0.13, 72, 34, 0.9 * o.k); noise(d, t, 0.06, 260, 0.8, 0.6 * o.k); noise(d, t + 0.012, 0.025, 3600, 2, 0.22 * o.k); },
  punch() { const t = ac.currentTime, d = dest(null, 0.35); tone(d, t, 0.42, 96, 24, 2.4); noise(d, t, 0.09, 1100, 0.6, 1.9); noise(d, t, 0.26, 190, 0.8, 2.2, 'lowpass'); noise(d, t + 0.03, 0.05, 2900, 1.5, 0.7); },
  bite(p) { const t = ac.currentTime, d = dest(p, 0.3); noise(d, t, 0.035, 2500, 1.2, 2); for (let i = 0; i < 9; i++) noise(d, t + 0.02 + i * rnd(0.012, 0.03), 0.03, rnd(700, 2600), 3, 1.3); tone(d, t, 0.2, 130, 38, 1.8); noise(d, t + 0.08, 0.4, 420, 1.1, 0.9, 'lowpass'); },
  chew() { const t = ac.currentTime, d = dest(null, 0.25); for (let i = 0; i < 4; i++) { const q = t + i * rnd(0.42, 0.5); noise(d, q, 0.16, rnd(300, 520), 1.6, 0.8); for (let k = 0; k < 4; k++) noise(d, q + 0.03 + k * 0.022, 0.02, rnd(900, 2200), 4, 0.7); } },
  ring() { const t = ac.currentTime, d = dest(null, 0.1); tone(d, t, 2.6, 5200, 5100, 0.05, 'sine', 0.05); },
  pulse(p, o) { const t = ac.currentTime, d = dest(null, 0.3); tone(d, t, 0.22, 58, 41, 0.9 * o.k); tone(d, t + 0.13, 0.12, 87, 60, 0.35 * o.k, 'triangle'); if (o.hi) tone(d, t, 0.5, o.hi, o.hi * 0.985, 0.05 * o.k, 'sawtooth', 0.02); },
  step(p, o) { const t = ac.currentTime, d = dest(null, 0.35), k = o.loud, m = { carpet: 260, wood: 420, tile: 900, concrete: 650 }[o.floor] || 500; tone(d, t, 0.09, 95, 45, 0.3 * k); noise(d, t, 0.07, m, 1.2, 0.35 * k); if (o.floor === 'wood' && Math.random() < 0.18) tone(d, t + 0.02, 0.28, rnd(190, 260), rnd(280, 380), 0.02 * k, 'sawtooth', 0.08); },
  hit(p, o) { const t = ac.currentTime, d = dest(p, 0.7), k = Math.min(1, o.force); if (o.kind === 'metal') { for (const f of [523, 811, 1377, 2210]) tone(d, t, rnd(0.35, 0.9), f * rnd(0.97, 1.03), f, 0.18 * k); noise(d, t, 0.06, 3000, 0.8, 0.5 * k); } else if (o.kind === 'soft') noise(d, t, 0.12, 240, 0.8, 0.8 * k); else { tone(d, t, 0.13, o.kind === 'plastic' ? 340 : 170, 70, 0.7 * k, 'triangle'); noise(d, t, 0.08, 700, 1, 0.6 * k); } },
  grab() { const t = ac.currentTime; noise(dest(null, 0.1), t, 0.12, 900, 0.7, 0.16); },
  pick() { const t = ac.currentTime, d = dest(null, 0.4); tone(d, t, 0.12, 700, 720, 0.12, 'triangle'); tone(d, t + 0.09, 0.3, 1050, 1040, 0.1, 'triangle'); },
  click() { const t = ac.currentTime, d = dest(null, 0.1); noise(d, t, 0.02, 3200, 1, 0.5); noise(d, t + 0.03, 0.02, 2100, 1, 0.3); },
  creak(p) { const t = ac.currentTime, d = dest(p, 0.8); for (let i = 0; i < 9; i++) tone(d, t + i * rnd(0.09, 0.14), 0.16, rnd(150, 260), rnd(260, 430), 0.07, 'sawtooth', 0.04); },
  shutter(p) { const t = ac.currentTime, d = dest(p, 0.8); for (let i = 0; i < 34; i++) noise(d, t + i * 0.085, 0.07, rnd(900, 2200), 3, 0.5); tone(d, t, 3, 60, 85, 0.4, 'sawtooth', 0.2); },
  power(p) { const t = ac.currentTime, d = dest(p, 1); noise(d, t, 0.5, 2500, 0.6, 1, 'bandpass', 200); tone(d, t, 1.4, 52, 34, 0.9, 'square'); tone(dest(null, 0.3), t + 0.3, 3, 24, 100, 0.2, 'sawtooth', 1.6); },
  bang(p) { const t = ac.currentTime, d = dest(p, 1.3); tone(d, t, 0.7, 88, 28, 1.6); noise(d, t, 0.35, 300, 0.7, 1.4, 'lowpass'); },
  whisper(p) { const t = ac.currentTime, d = dest(p, 0.7); for (let i = 0; i < 9; i++) noise(d, t + i * rnd(0.14, 0.2), rnd(0.1, 0.24), rnd(1500, 4200), 6, 0.55); },
  groan(p) { const t = ac.currentTime, d = dest(p, 1.2); tone(d, t, 2.6, rnd(70, 95), rnd(48, 60), 0.3, 'sawtooth', 0.7); tone(d, t + 0.1, 2.4, rnd(142, 160), 97, 0.12, 'sawtooth', 0.9); },
  run(p) { const t = ac.currentTime; for (let i = 0; i < 11; i++) { const d = dest({ x: p.x + p.dx * i * 0.6, y: 0, z: p.z + p.dz * i * 0.6 }, 0.6); tone(d, t + i * 0.15, 0.08, 130, 60, 0.9); noise(d, t + i * 0.15, 0.05, 700, 1, 0.5); } },
  stinger() { const t = ac.currentTime, d = dest(null, 1); for (const f of [233, 247, 262, 349, 370, 494, 523]) tone(d, t, 2.4, f, f * 1.02, 0.085, 'sawtooth', 0.02); tone(d, t, 1.6, 60, 27, 1.2); noise(d, t, 0.6, 1800, 0.5, 0.35); },
  crack() { const t = ac.currentTime, d = dest(null, 0.8); noise(d, t, 0.12, 2600, 0.7, 1.2); for (const f of [640, 1190, 1870]) tone(d, t + 0.02, 0.8, f, f * 0.98, 0.16); },
  heart(p, o) { const t = ac.currentTime, d = dest(null, 0.05); tone(d, t, 0.14, 62, 40, 0.7 * o.k); tone(d, t + 0.2, 0.16, 54, 36, 0.5 * o.k); },
  crash(p) { const t = ac.currentTime, d = dest(p, 1.4); tone(d, t, 1, 70, 24, 2); for (let i = 0; i < 40; i++) { const q = t + Math.pow(Math.random(), 2) * 1.8, f = rnd(1800, 6500); tone(d, q, rnd(0.08, 0.5), f, f, 0.1); } noise(d, t, 0.9, 3500, 0.5, 1.2); },
};
export function play(name, pos, opt = {}) { if (ac && ac.state === 'running') S[name](pos, opt); }
// An original minor-key tune for the mechanical organ, slowly winding down.
const TUNE = [74, 69, 65, 69, 74, 77, 76, 0, 73, 69, 64, 69, 73, 76, 74, 0, 70, 65, 62, 65, 70, 74, 73, 0, 69, 68, 69, 0, 62, 0, 61, 62];
export function tune(pos) { if (!ac) return 0; const d = dest(pos, 1.1); let t = ac.currentTime + 0.1; TUNE.forEach((n, i) => { const f = 440 * 2 ** ((n - 69) / 12) * (1 - i * 0.0011); if (n) { tone(d, t, 1.4, f * 2, f * 2, 0.3); tone(d, t, 0.7, f * 5.4, f * 5.4, 0.07); tone(d, t, 1.1, f, f, 0.12, 'triangle'); } t += 0.27 + i * 0.006; }); return (t - ac.currentTime) * 1000; }
