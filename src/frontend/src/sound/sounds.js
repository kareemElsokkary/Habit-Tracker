// Sound effects, made with the Web Audio API (no audio files):
// a happy chime for Done, footsteps while the climber walks, a fanfare when he
// reaches the top, and a kick-off whistle when the mind coach opens. Each person can switch sound off; the choice is
// kept on this device. Every function is safe to call where audio isn't
// available (old browsers, tests): it simply does nothing.

const STORAGE_KEY = 'move:sound';
let ctx = null;
const listeners = new Set();

export function isSoundOn() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setSoundOn(on) {
  try {
    window.localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
  } catch {
    // storage blocked: the choice lasts for this visit only
  }
  listeners.forEach((fn) => fn(on));
}

/** Get told when sound is switched on or off. Returns an unsubscribe function. */
export function onSoundChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** The shared audio context, created on first use (after a click). */
function audio() {
  if (!isSoundOn()) return null;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return null;
  if (!ctx || !(ctx instanceof AudioContext)) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') ctx.resume?.();
  return ctx;
}

/** One soft note: a sine with a touch of triangle, quick attack, gentle fade. */
function note(ac, freq, start, length, volume = 0.18, type = 'sine') {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(gain).connect(ac.destination);
  osc.start(start);
  osc.stop(start + length + 0.05);
}

const C5 = 523.25;
const E5 = 659.25;
const G5 = 783.99;
const A5 = 880;
const C6 = 1046.5;
const E6 = 1318.51;
const G6 = 1567.98;

/** Done: a bright rising chime (C, E, G, then a sparkle on top). */
export function playDone() {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.01;
  note(ac, C5, t, 0.35, 0.16);
  note(ac, E5, t + 0.08, 0.35, 0.16);
  note(ac, G5, t + 0.16, 0.45, 0.16);
  note(ac, C6, t + 0.26, 0.6, 0.12, 'triangle');
}

let noiseBuffer = null;
let noiseFor = null;
function noise(ac) {
  if (!noiseBuffer || noiseFor !== ac) {
    noiseFor = ac;
    noiseBuffer = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.12), ac.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  }
  return noiseBuffer;
}

/** An award: two bells and a sparkle. */
export function playAward() {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.02;
  note(ac, G5, t, 0.3, 0.13, 'triangle');
  note(ac, C6, t + 0.12, 0.6, 0.13, 'triangle');
  note(ac, E6, t + 0.26, 0.5, 0.06);
  note(ac, G6, t + 0.36, 0.6, 0.05);
}

/** One footstep: a short, muffled thud. Alternate feet sound a little different. */
function step(ac, start, foot) {
  const src = ac.createBufferSource();
  src.buffer = noise(ac);
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(foot ? 520 : 640, start);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.35, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.09);
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start(start);
  src.stop(start + 0.12);
  // a low "body" to the step
  note(ac, foot ? 95 : 110, start, 0.08, 0.12);
}

/**
 * Footsteps every `every` ms for `durationMs`. Returns a function that stops
 * any steps not yet heard (when the walk is cut short).
 */
export function startFootsteps(durationMs, every = 360) {
  const ac = audio();
  if (!ac) return () => {};
  const count = Math.max(1, Math.floor(durationMs / every));
  const timers = Array.from({ length: count }, (_, i) =>
    setTimeout(() => step(ac, ac.currentTime + 0.01, i % 2 === 0), i * every),
  );
  return () => timers.forEach(clearTimeout);
}

/** Reached the top: a short fanfare and a sparkle of high bells. */
export function playSummit() {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.02;
  note(ac, G5, t, 0.22, 0.15, 'triangle');
  note(ac, G5, t + 0.16, 0.22, 0.15, 'triangle');
  note(ac, C6, t + 0.32, 0.9, 0.16, 'triangle');
  // the chord under the last note
  note(ac, C5, t + 0.32, 1.1, 0.1);
  note(ac, E5, t + 0.32, 1.1, 0.1);
  note(ac, G5, t + 0.32, 1.1, 0.1);
  // sparkles
  [E6, G6, C6 * 2, A5 * 2].forEach((f, i) => note(ac, f, t + 0.55 + i * 0.09, 0.35, 0.05));
}

/** One blast of a referee's whistle: two close, high tones with the pea's fast trill. */
function whistle(ac, start, length) {
  const trill = ac.createGain();
  for (let t = 0, loud = true; t < length; t += 0.016, loud = !loud) {
    trill.gain.setValueAtTime(loud ? 1 : 0.35, start + t);
  }
  trill.connect(ac.destination);
  for (const freq of [2850, 3040]) {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.07, start + 0.02);
    gain.gain.setValueAtTime(0.07, start + length - 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(gain).connect(trill);
    osc.start(start);
    osc.stop(start + length + 0.02);
  }
}

/** The crowd: soft filtered noise that swells up and fades away. */
function crowd(ac, start, length) {
  const buffer = ac.createBuffer(1, Math.floor(ac.sampleRate * length), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(900, start);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.35, start + length * 0.4);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start(start);
}

/** The mind coach opens: kick-off! A short and a long whistle, then the crowd. */
export function playKickOff() {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.02;
  whistle(ac, t, 0.18);
  whistle(ac, t + 0.28, 0.75);
  crowd(ac, t + 0.5, 2);
}
