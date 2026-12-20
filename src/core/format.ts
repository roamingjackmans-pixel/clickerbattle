// Numbers as players read them: "1.234 million" (long) or "1.23M" (short).

const LONG = ['', 'thousand', 'million', 'billion', 'trillion', 'quadrillion', 'quintillion'];
const SHORT = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi'];

export type NumStyle = 'short' | 'long';
let style: NumStyle = 'long';
export function setNumStyle(s: NumStyle): void {
  style = s;
}

export function fmt(n: number, s: NumStyle = style): string {
  if (!Number.isFinite(n)) return '∞';
  const neg = n < 0;
  n = Math.abs(n);
  let out: string;
  if (n < 1000) out = n < 10 && n % 1 ? n.toFixed(1) : Math.floor(n).toString();
  else if (n < 1e6 && s === 'long') out = Math.floor(n).toLocaleString('en-US');
  else {
    const e = Math.min(Math.floor(Math.log10(n) / 3), LONG.length - 1);
    const v = n / 1000 ** e;
    out = s === 'long' ? `${v.toFixed(3)} ${LONG[e]}` : `${v.toFixed(v < 10 ? 2 : v < 100 ? 1 : 0)}${SHORT[e]}`;
  }
  return neg ? `-${out}` : out;
}

/** eggs per second with one decimal when small */
export function fmtRate(n: number): string {
  return n < 100 ? (Math.round(n * 10) / 10).toString() : fmt(n, 'short');
}

export function fmtTime(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
