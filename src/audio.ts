// All Glowcoil music and sound is synthesised here with Web Audio. No audio files.
// Music: an original slow minor groove — warm pad chords, a plucked arpeggio, a soft pulse kick.

let ctx: AudioContext | null = null;
let master: GainNode, musicBus: GainNode, sfxBus: GainNode, verb: ConvolverNode;
let musicOn = true, sfxOn = true;
let nextBar = 0, bar = 0, timer = 0;
let intensity = 0; // 0 calm .. 1 boosting/hunting

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
// A minor-ish journey: Am – F – C – G, then Am – F – Dm – E
const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62], [57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59]];
const ARP = [0, 1, 2, 1, 2, 0, 2, 1];
const BPM = 92, BEAT = 60 / BPM;

function impulse(c: AudioContext, secs: number) {
  const len = c.sampleRate * secs, buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
  }
  return buf;
}

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || (window as any).webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.8; master.connect(ctx.destination);
  verb = ctx.createConvolver(); verb.buffer = impulse(ctx, 3.2);
  const wet = ctx.createGain(); wet.gain.value = 0.35; verb.connect(wet); wet.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = musicOn ? 0.32 : 0; musicBus.connect(master); musicBus.connect(verb);
  sfxBus = ctx.createGain(); sfxBus.gain.value = sfxOn ? 0.5 : 0; sfxBus.connect(master);
  nextBar = ctx.currentTime + 0.1;
  timer = window.setInterval(schedule, 120);
}

function tone(t: number, f: number, dur: number, type: OscillatorType, vol: number, bus: AudioNode, attack = 0.01, cutoff = 4000) {
  const c = ctx!;
  const o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
  o.type = type; o.frequency.value = f;
  lp.type = 'lowpass'; lp.frequency.value = cutoff;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(lp); lp.connect(g); g.connect(bus);
  o.start(t); o.stop(t + dur + 0.05);
  return o;
}

function schedule() {
  if (!ctx) return;
  while (nextBar < ctx.currentTime + 0.6) {
    const t0 = nextBar, ch = CHORDS[bar % CHORDS.length];
    // pad: detuned saws through a soft filter
    for (const n of ch) for (const det of [-6, 6]) {
      const o = tone(t0, midi(n - 12), BEAT * 4.2, 'sawtooth', 0.035, musicBus, 0.6, 900 + intensity * 900);
      o.detune.value = det;
    }
    // bass
    tone(t0, midi(ch[0] - 24), BEAT * 1.8, 'triangle', 0.16, musicBus, 0.02, 500);
    tone(t0 + BEAT * 2, midi(ch[0] - 24), BEAT * 1.6, 'triangle', 0.12, musicBus, 0.02, 500);
    // plucked arpeggio, eighth notes
    for (let i = 0; i < 8; i++) {
      const n = ch[ARP[i]] + (i >= 4 && bar % 2 ? 12 : 0);
      tone(t0 + i * BEAT / 2, midi(n + 12), BEAT * 0.9, 'triangle', 0.05 + (i % 2 ? 0 : 0.02), musicBus, 0.005, 2600);
    }
    // soft pulse kick on beats, hats when intense
    for (let b = 0; b < 4; b++) {
      const t = t0 + b * BEAT;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.18);
      g.gain.setValueAtTime(0.22, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + 0.3);
      if (intensity > 0.3) noise(t + BEAT / 2, 0.05, 0.03 * intensity, 7000, musicBus);
    }
    nextBar += BEAT * 4; bar++;
  }
}

function noise(t: number, dur: number, vol: number, freq: number, bus: AudioNode, type: BiquadFilterType = 'highpass') {
  const c = ctx!;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = buf; f.type = type; f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(bus); s.start(t);
}

let lastEat = 0, eatChain = 0;
export const sfx = {
  eat(big: boolean) {
    if (!ctx || !sfxOn) return;
    const t = ctx.currentTime;
    if (t - lastEat < 0.045) return;
    eatChain = t - lastEat < 0.5 ? Math.min(eatChain + 1, 14) : 0;
    lastEat = t;
    const n = 76 + [0, 2, 4, 7, 9][eatChain % 5] + Math.floor(eatChain / 5) * 12;
    tone(t, midi(n), big ? 0.22 : 0.12, 'sine', big ? 0.12 : 0.06, sfxBus, 0.004);
  },
  boost() {
    if (!ctx || !sfxOn) return;
    noise(ctx.currentTime, 0.35, 0.08, 600, sfxBus, 'bandpass');
  },
  kill() {
    if (!ctx || !sfxOn) return;
    const t = ctx.currentTime;
    [72, 76, 79, 84].forEach((n, i) => tone(t + i * 0.06, midi(n), 0.3, 'triangle', 0.1, sfxBus, 0.005));
  },
  die() {
    if (!ctx || !sfxOn) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(320, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.9);
    g.gain.setValueAtTime(0.15, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1);
    const lp = ctx.createBiquadFilter(); lp.frequency.value = 1200;
    o.connect(lp); lp.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 1.1);
    noise(t, 0.6, 0.12, 300, sfxBus, 'lowpass');
  },
  power() {
    if (!ctx || !sfxOn) return;
    const t = ctx.currentTime;
    [67, 71, 74, 79, 83].forEach((n, i) => tone(t + i * 0.04, midi(n), 0.35, 'sine', 0.08, sfxBus, 0.004));
  },
  pop() {
    if (!ctx || !sfxOn) return;
    const t = ctx.currentTime;
    tone(t, midi(84), 0.25, 'square', 0.05, sfxBus, 0.003, 2400);
    noise(t, 0.25, 0.1, 2000, sfxBus, 'bandpass');
  },
  unlock() {
    if (!ctx || !sfxOn) return;
    const t = ctx.currentTime;
    [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => tone(t + i * 0.07, midi(n), 0.5, 'triangle', 0.09, sfxBus, 0.004));
    tone(t + 0.5, midi(88), 0.9, 'sine', 0.07, sfxBus, 0.01);
  },
  streak(n: number) {
    if (!ctx || !sfxOn) return;
    const t = ctx.currentTime, base = 72 + Math.min(n, 5) * 2;
    [0, 4, 7, 12].forEach((d, i) => tone(t + 0.25 + i * 0.05, midi(base + d), 0.35, 'square', 0.04, sfxBus, 0.003, 3000));
  },
  milestone() {
    if (!ctx || !sfxOn) return;
    const t = ctx.currentTime;
    [79, 84, 91].forEach((n, i) => tone(t + i * 0.09, midi(n), 0.45, 'sine', 0.08, sfxBus, 0.004));
  },
  click() {
    if (!ctx || !sfxOn) return;
    tone(ctx.currentTime, 880, 0.06, 'sine', 0.05, sfxBus, 0.003);
  },
};

export function setIntensity(v: number) { intensity += (v - intensity) * 0.05; }
export function setMusic(on: boolean) { musicOn = on; if (ctx) musicBus.gain.setTargetAtTime(on ? 0.32 : 0, ctx.currentTime, 0.2); }
export function setSfx(on: boolean) { sfxOn = on; if (ctx) sfxBus.gain.setTargetAtTime(on ? 0.5 : 0, ctx.currentTime, 0.05); }
export function stopAudio() { if (timer) clearInterval(timer); }
