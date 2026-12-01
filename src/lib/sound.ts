// Tiny synthesized sound pack. No audio files, nothing plays until the user unmutes.

let ctx: AudioContext | null = null;
let enabled = false;

export function setSoundEnabled(on: boolean) {
  enabled = on;
  if (on && !ctx && typeof window !== "undefined") {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = AC ? new AC() : null;
  }
  ctx?.resume?.();
}

function out() {
  return enabled && ctx ? ctx : null;
}

/** Soft mechanical click: a short filtered noise burst. */
export function playClick() {
  const ac = out();
  if (!ac) return;
  const len = Math.floor(ac.sampleRate * 0.025);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 6);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const bp = ac.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 2400;
  bp.Q.value = 1.2;
  const g = ac.createGain();
  g.gain.value = 0.35;
  src.connect(bp).connect(g).connect(ac.destination);
  src.start();
}

/** Gentle retro door creak: a wobbling sawtooth glide through a lowpass. */
export function playCreak() {
  const ac = out();
  if (!ac) return;
  const t = ac.currentTime;
  const osc = ac.createOscillator();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(180, t);
  osc.frequency.linearRampToValueAtTime(320, t + 0.35);
  osc.frequency.linearRampToValueAtTime(240, t + 0.6);
  const lfo = ac.createOscillator();
  lfo.frequency.value = 28;
  const lfoGain = ac.createGain();
  lfoGain.gain.value = 18;
  lfo.connect(lfoGain).connect(osc.frequency);
  const lp = ac.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 900;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.05, t + 0.08);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
  osc.connect(lp).connect(g).connect(ac.destination);
  osc.start(t);
  lfo.start(t);
  osc.stop(t + 0.7);
  lfo.stop(t + 0.7);
}

/** Soft two-note chime for sprint completion. */
export function playChime() {
  const ac = out();
  if (!ac) return;
  const t = ac.currentTime;
  [880, 1318.5].forEach((f, i) => {
    const osc = ac.createOscillator();
    osc.type = "sine";
    osc.frequency.value = f;
    const g = ac.createGain();
    const s = t + i * 0.18;
    g.gain.setValueAtTime(0.0001, s);
    g.gain.exponentialRampToValueAtTime(0.12, s + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, s + 1.2);
    osc.connect(g).connect(ac.destination);
    osc.start(s);
    osc.stop(s + 1.3);
  });
}
