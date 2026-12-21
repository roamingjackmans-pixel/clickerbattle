// Little synthesised sounds (no files): click pops, buys, golden chimes, power hits, the Shift gong.
let ctx: AudioContext | null = null;
let vol = 0.6;
let lastClick = 0;

export function setVolume(v: number): void {
  vol = Math.max(0, Math.min(1, v));
}

function ac(): AudioContext | null {
  if (vol <= 0) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', gain = 0.2, slide = 0, delay = 0): void {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain * vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const Sfx = {
  click(): void {
    const now = performance.now();
    if (now - lastClick < 40) return;
    lastClick = now;
    tone(520 + Math.random() * 120, 0.06, 'triangle', 0.12, -200);
  },
  buy(): void {
    tone(660, 0.07, 'square', 0.06);
    tone(990, 0.08, 'square', 0.05, 0, 0.05);
  },
  upgrade(): void {
    [523, 659, 784].forEach((f, i) => tone(f, 0.12, 'triangle', 0.1, 0, i * 0.06));
  },
  gold(): void {
    [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.18, 'sine', 0.12, 0, i * 0.07));
  },
  goldAppear(): void {
    tone(1568, 0.25, 'sine', 0.06, 400);
  },
  power(): void {
    tone(220, 0.25, 'sawtooth', 0.08, 300);
  },
  hit(): void {
    tone(180, 0.35, 'sawtooth', 0.12, -120);
    tone(90, 0.4, 'square', 0.06, -40, 0.05);
  },
  blocked(): void {
    tone(880, 0.1, 'square', 0.08, -400);
  },
  /** the 30 s heads-up before a Shift: low and soft, unlike the golden-egg chime */
  shiftWarn(): void {
    tone(330, 0.3, 'triangle', 0.07, -60);
  },
  shift(): void {
    tone(196, 0.9, 'sine', 0.18, -20);
    tone(294, 0.9, 'sine', 0.1, -20, 0.02);
  },
  denied(): void {
    tone(140, 0.12, 'square', 0.06);
  },
  win(): void {
    [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.3, 'triangle', 0.12, 0, i * 0.12));
  },
  lose(): void {
    [392, 330, 262].forEach((f, i) => tone(f, 0.35, 'triangle', 0.1, 0, i * 0.18));
  },
};
