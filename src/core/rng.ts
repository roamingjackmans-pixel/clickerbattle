// Seeded randomness for rules and content (never Math.random() in src/core or src/data). The state is one plain
// number so it lives inside the match state and crosses the relay whole.

/** mulberry32 step: returns [value in [0,1), next state] */
export function next(s: number): [number, number] {
  let t = (s + 0x6d2b79f5) | 0;
  const ns = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, ns];
}

/** a stream over a holder object's `rng` field */
export function rand(h: { rng: number }): number {
  const [v, s] = next(h.rng);
  h.rng = s;
  return v;
}

export function pick<T>(h: { rng: number }, arr: readonly T[]): T {
  return arr[Math.floor(rand(h) * arr.length)]!;
}

/** a seed from any string (match code, date) */
export function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function shuffle<T>(h: { rng: number }, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand(h) * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}
