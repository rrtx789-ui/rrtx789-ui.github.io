// Fully procedural audio: no sample files. Music + horror drones + distortion + glitch stutters.
// Signal flow:  layers -> bus -> [dry | soft-clip distortion | bit-crush] -> lowpass -> master -> compressor -> out
// Music runs in the MENU ("deciding"), the LOADING screen ("creating"), and every map.
const NOTE = (m) => 440 * Math.pow(2, (m - 69) / 12);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

const PRESETS = {
  menu:    { root: 38, scale: [0, 1, 5, 7, 8], cutoff: 700,  wind: 0.25, bell: 'bell',     bellRate: 0.18, heart: false, glitch: 0.05 },
  loading: { root: 33, scale: [0, 6, 7],       cutoff: 1400, wind: 0.6,  bell: null,       bellRate: 0,    heart: true,  glitch: 0.5, bpm: 96 },
  field:   { root: 40, scale: [0, 2, 3, 7, 8, 10], cutoff: 900, wind: 0.5, bell: 'bell',   bellRate: 0.12, heart: false, glitch: 0.04 },
  rooms:   { root: 36, scale: [0, 1, 6],       cutoff: 520,  wind: 0.3,  bell: 'bell',     bellRate: 0.08, heart: true,  glitch: 0.08, bpm: 52 },
  red:     { root: 31, scale: [0, 1, 6, 7],    cutoff: 1100, wind: 0.7,  bell: 'metal',    bellRate: 0.1,  heart: true,  glitch: 0.1,  bpm: 64 },
  cliff:   { root: 43, scale: [0, 3, 5, 7, 10], cutoff: 1000, wind: 0.7, bell: 'bell',     bellRate: 0.1,  heart: false, glitch: 0.05 },
  mono:    { root: 35, scale: [0, 1, 3, 6],    cutoff: 650,  wind: 0.8,  bell: 'bell',     bellRate: 0.07, heart: true,  glitch: 0.1,  bpm: 58 },
  toys:    { root: 45, scale: [0, 2, 4, 7, 9], cutoff: 1800, wind: 0.1,  bell: 'musicbox', bellRate: 0.9,  heart: false, glitch: 0.2 },
  void:    { root: 29, scale: [0, 6, 11],      cutoff: 2000, wind: 0.2,  bell: 'metal',    bellRate: 0.25, heart: true,  glitch: 0.4,  bpm: 70 },
  library: { root: 34, scale: [0, 2, 3, 5, 8], cutoff: 600,  wind: 0.2,  bell: 'musicbox', bellRate: 0.35, heart: true,  glitch: 0.1,  bpm: 48 },
};

function softCurve(k) {
  const n = 1024, c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i * 2) / n - 1; c[i] = ((1 + k) * x) / (1 + k * Math.abs(x)); }
  return c;
}
function crushCurve(levels) {
  const n = 2048, c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i * 2) / n - 1; c[i] = Math.round(x * levels) / levels; }
  return c;
}

export class GameAudio {
  constructor() { this.ctx = null; this.preset = null; this.layer = null; this.fear = 0; this.distScale = 1; this.ready = false; this.glitchUntil = 0; this.stats = { notes: 0, pulses: 0, hits: 0 }; }

  async start() {
    if (this.ctx) { await this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.bus = c.createGain(); this.bus.gain.value = 0.9;
    this.dry = c.createGain(); this.dry.gain.value = 1;
    this.soft = c.createWaveShaper(); this.soft.curve = softCurve(30); this.soft.oversample = '2x';
    this.softG = c.createGain(); this.softG.gain.value = 0.12;
    this.crush = c.createWaveShaper(); this.crush.curve = crushCurve(6);
    this.crushG = c.createGain(); this.crushG.gain.value = 0;
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 14000;
    this.master = c.createGain(); this.master.gain.value = 0.55;
    this.comp = c.createDynamicsCompressor();
    this.bus.connect(this.dry).connect(this.lp);
    this.bus.connect(this.soft).connect(this.softG).connect(this.lp);
    this.bus.connect(this.crush).connect(this.crushG).connect(this.lp);
    this.lp.connect(this.master).connect(this.comp).connect(c.destination);
    // shared noise buffer
    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    this.nextBell = 0; this.nextBeat = 0; this.nextGlitch = 0;
    await c.resume();
    this.ready = true;
  }

  setDistortionScale(v) { this.distScale = v; }

  _noise(loop = true) { const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = loop; return s; }

  setScene(name) {
    if (!this.ctx) { this.pending = name; return; }
    if (this.preset === PRESETS[name]) return;
    const c = this.ctx, p = PRESETS[name] || PRESETS.menu, t = c.currentTime;
    this.preset = p; this.presetName = name;
    if (this.layer) this._stopLayer(this.layer, t);
    // ---- continuous drone + wind layer
    const out = c.createGain(); out.gain.value = 0; out.gain.setTargetAtTime(0.5, t, 1.2); out.connect(this.bus);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = p.cutoff; f.Q.value = 5; f.connect(out);
    const lfo = c.createOscillator(); lfo.frequency.value = rnd(0.05, 0.2);
    const lfoG = c.createGain(); lfoG.gain.value = p.cutoff * 0.6; lfo.connect(lfoG).connect(f.frequency); lfo.start(t);
    const oscs = [lfo];
    const f0 = NOTE(p.root);
    [['sawtooth', 1, 0, 0.22], ['sawtooth', 1.003, 9, 0.2], ['square', 0.5, -7, 0.28], ['sawtooth', 1.4983 + (Math.random() < 0.5 ? 0.047 : 0), 4, 0.07], ['sine', 0.25, 0, 0.4]].forEach(([type, mult, det, g]) => {
      const o = c.createOscillator(); o.type = type; o.frequency.value = f0 * mult; o.detune.value = det;
      const og = c.createGain(); og.gain.value = g; o.connect(og).connect(f); o.start(t); oscs.push(o);
    });
    const droneOscs = oscs.slice(1);
    // wind: filtered noise
    const wn = this._noise(); const wf = c.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 500; wf.Q.value = 0.8;
    const wg = c.createGain(); wg.gain.value = 0.18 * p.wind; wn.connect(wf).connect(wg).connect(out); wn.start(t);
    const wl = c.createOscillator(); wl.frequency.value = 0.07; const wlg = c.createGain(); wlg.gain.value = 300; wl.connect(wlg).connect(wf.frequency); wl.start(t); oscs.push(wl);
    this.layer = { out, oscs, droneOscs, srcs: [wn], filter: f };
    this.nextBell = t + 1; this.nextBeat = t + 0.5; this.nextGlitch = t + 2;
  }

  _stopLayer(l, t) {
    l.out.gain.cancelScheduledValues(t); l.out.gain.setTargetAtTime(0, t, 0.5);
    setTimeout(() => { l.oscs.forEach((o) => { try { o.stop(); } catch (e) {} }); l.srcs.forEach((s) => { try { s.stop(); } catch (e) {} }); l.out.disconnect(); }, 3500);
  }

  setFear(f) { this.fear = f; }

  /** Heavy-distortion burst: bit-crush swell + random drone detune. */
  glitchBurst(dur = 0.25, amt = 1) {
    if (!this.ready) return;
    const t = this.ctx.currentTime, a = Math.min(1, amt * this.distScale);
    this.crushG.gain.cancelScheduledValues(t); this.crushG.gain.setValueAtTime(0.9 * a, t); this.crushG.gain.setTargetAtTime(0, t + dur, 0.08);
    if (this.layer) this.layer.droneOscs.forEach((o) => { o.detune.setValueAtTime(rnd(-500, 500) * a, t); o.detune.setTargetAtTime(0, t + dur, 0.2); });
    this.lp.frequency.setValueAtTime(rnd(300, 2500), t); this.lp.frequency.setTargetAtTime(14000, t + dur, 0.15);
    this._burst(0.05 * a, dur * 0.8, rnd(800, 5000));
  }

  _burst(vol, dur, freq) {
    const c = this.ctx, t = c.currentTime, s = this._noise(false), g = c.createGain(), f = c.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.2;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.bus); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  /** Hand slap on a surface. strength 0..1 */
  hit(strength = 0.5) {
    if (!this.ready) return;
    this.stats.hits++;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(rnd(90, 150), t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    g.gain.setValueAtTime(0.25 + 0.5 * strength, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(g).connect(this.bus); o.start(t); o.stop(t + 0.2);
    this._burst(0.08 * strength, 0.06, rnd(300, 900));
    if (Math.random() < 0.55) this.squelch(0.12 + 0.3 * strength); // hands are wet
  }

  /** Wet slap: bubble-pop sines + low-passed noise. */
  squelch(vol = 0.3) {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime;
    for (let i = 0; i < 3; i++) {
      const o = c.createOscillator(), g = c.createGain(), s = t + i * rnd(0.02, 0.06);
      o.type = 'sine'; o.frequency.setValueAtTime(rnd(120, 260), s); o.frequency.exponentialRampToValueAtTime(rnd(500, 1100), s + 0.07);
      g.gain.setValueAtTime(vol * 0.5, s); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.09);
      o.connect(g).connect(this.bus); o.start(s); o.stop(s + 0.1);
    }
    this._burst(vol * 0.35, 0.12, rnd(250, 700));
  }
  /** Rasping breath next to your ear. */
  breath(vol = 0.2) {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime, s = this._noise(false), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'bandpass'; f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(2400, t + 0.5); f.Q.value = 3;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.25); g.gain.linearRampToValueAtTime(0.0001, t + 0.8);
    s.connect(f).connect(g).connect(this.bus); s.start(t, Math.random()); s.stop(t + 0.85);
  }
  /** Throat growl: AM-wobbled low saw. */
  growl(vol = 0.25) {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain(), am = c.createOscillator(), amg = c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(rnd(48, 80), t); o.frequency.linearRampToValueAtTime(rnd(30, 50), t + 1.1);
    lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 8; am.frequency.value = rnd(18, 32); amg.gain.value = vol * 0.6; am.connect(amg).connect(g.gain);
    g.gain.setValueAtTime(vol * 0.6, t); g.gain.linearRampToValueAtTime(0.0001, t + 1.2);
    o.connect(lp).connect(g).connect(this.bus); o.start(t); am.start(t); o.stop(t + 1.25); am.stop(t + 1.25);
  }

  /** Jump-scare / caught screech. */
  stinger() {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime, g = c.createGain(), mod = c.createOscillator(), mg = c.createGain();
    g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    for (const base of [880, 1318, 233]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(base * rnd(0.9, 1.1), t); o.frequency.exponentialRampToValueAtTime(base * 0.12, t + 1.1);
      mod.connect(mg); mg.connect(o.frequency); o.connect(g); o.start(t); o.stop(t + 1.25);
    }
    mod.frequency.value = 57; mg.gain.value = 400; mod.start(t); mod.stop(t + 1.25);
    g.connect(this.bus);
    this.glitchBurst(0.9, 1);
    // tape-stop on the drone
    if (this.layer) this.layer.droneOscs.forEach((o) => { o.detune.cancelScheduledValues(t); o.detune.setValueAtTime(0, t); o.detune.linearRampToValueAtTime(-2400, t + 0.6); o.detune.linearRampToValueAtTime(0, t + 2.2); });
  }

  /** Portal / transition whoosh-glitch. */
  whoosh() { if (!this.ready) return; this._burst(0.2, 0.9, 400); this.glitchBurst(0.7, 1); }

  update(dt) {
    if (!this.ready || !this.preset) return;
    const c = this.ctx, now = c.currentTime, p = this.preset, f = this.fear, ds = this.distScale;
    // fear -> soft-clip distortion + darker filter + louder
    this.softG.gain.setTargetAtTime(0.12 + 0.8 * f * ds, now, 0.2);
    if (this.layer) this.layer.filter.frequency.setTargetAtTime(p.cutoff * (1 + f * 1.5), now, 0.3);
    // sparse bell / music-box notes (slightly out of tune = wrong)
    while (p.bell && now + 0.2 > this.nextBell) {
      this._bell(this.nextBell, p);
      this.nextBell += (1 / Math.max(0.02, p.bellRate)) * rnd(0.5, 1.8);
    }
    // heartbeat (speeds up with fear)
    if (p.heart || f > 0.35) {
      const bpm = (p.bpm || 60) + f * 80;
      while (now + 0.2 > this.nextBeat) { this._thump(this.nextBeat, 0.3 + 0.5 * f); this._thump(this.nextBeat + 0.22, 0.2 + 0.4 * f); this.nextBeat += 60 / bpm; this.stats.pulses++; }
    }
    // creature sounds scale with fear
    if (f > 0.25 && now > (this.nextVoice || 0)) { this.nextVoice = now + rnd(1.2, 3.5) / (0.4 + f); Math.random() < 0.5 ? this.breath(0.12 + 0.25 * f) : (Math.random() < 0.6 ? this.growl(0.1 + 0.25 * f) : this.squelch(0.2 * f)); }
    // random glitch stutter
    if (now > this.nextGlitch) {
      if (Math.random() < 0.6) this.glitchBurst(rnd(0.06, 0.3), rnd(0.3, 1));
      this.nextGlitch = now + rnd(1.5, 6) / Math.max(0.1, p.glitch * 4 + f * 3);
    }
  }

  _thump(t, vol) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(34, t + 0.14);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g).connect(this.bus); o.start(t); o.stop(t + 0.25);
  }

  _bell(t, p) {
    const c = this.ctx, deg = pick(p.scale), oct = pick([12, 24, 24, 36]);
    const fr = NOTE(p.root + deg + oct) * Math.pow(2, rnd(-25, 25) / 1200);
    const g = c.createGain(); g.connect(this.bus);
    const mk = (type, mult, vol, dec) => { const o = c.createOscillator(); o.type = type; o.frequency.value = fr * mult; const og = c.createGain(); og.gain.setValueAtTime(vol, t); og.gain.exponentialRampToValueAtTime(0.0001, t + dec); o.connect(og).connect(g); o.start(t); o.stop(t + dec + 0.05); };
    if (p.bell === 'musicbox') { mk('triangle', 1, 0.16, 1.1); mk('sine', 2.01, 0.07, 0.5); }
    else if (p.bell === 'metal') { mk('square', 1, 0.05, 1.6); mk('sine', 2.76, 0.09, 1.2); mk('sine', 5.4, 0.04, 0.6); }
    else { mk('sine', 1, 0.16, 2.2); mk('sine', 2.4, 0.06, 1.2); }
    this.stats.notes++;
  }
}
