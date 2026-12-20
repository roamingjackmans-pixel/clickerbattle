// A running match, whoever runs the rules:
//   LocalSession  - this browser runs the match against a bot (or two bots in tests)
//   HostSession   - this browser runs the match and sends the state to the guest through the relay
//   GuestSession  - this browser sends intents and shows the host's state (with a little prediction so clicks feel
//                   instant)
import { botStep, newBrain, type Brain } from '../core/bot';
import { rates } from '../core/econ';
import { apply, step, type Event, type Intent } from '../core/sim';
import type { MatchState } from '../core/state';
import { BAL } from '../data/balance';

/** the bit of the room relay a session needs (Link, or a fake one in tests) */
export interface Wire {
  sendAll(msg: unknown): void;
  sendHost(msg: unknown): void;
}

export type HostMsg = { k: 'state'; m: MatchState; ack: number; ev: Event[] } | { k: 'bye'; reason: string };
export type GuestMsg = { k: 'in'; seq: number; it: Intent };

export interface Session {
  readonly me: number;
  readonly kind: 'local' | 'host' | 'guest';
  /** the state to draw (for a guest: the last snapshot, moved forward a little) */
  view(): MatchState;
  intent(it: Intent): void;
  /** call every animation frame with the time in ms */
  frame(now: number): void;
  onEvents?: (ev: Event[]) => void;
  dispose(): void;
}

const MAX_CATCHUP = 50;

/** steps the match in fixed steps from real time; bots play their seats */
class Runner {
  private last = -1;
  private acc = 0;
  brains: (Brain | null)[];
  constructor(
    public m: MatchState,
    seedOffset = 0,
  ) {
    this.brains = m.players.map((p, i) => (p.bot ? newBrain(p.bot, m.seed + 101 * (i + 1) + seedOffset) : null));
  }
  advance(now: number, ev: Event[]): void {
    if (this.last < 0) this.last = now;
    this.acc += Math.min(5000, now - this.last);
    this.last = now;
    let n = 0;
    while (this.acc >= BAL.stepMs && n++ < MAX_CATCHUP) {
      this.acc -= BAL.stepMs;
      this.brains.forEach((b, i) => b && botStep(this.m, i, b, BAL.stepMs, ev));
      step(this.m, BAL.stepMs, ev);
    }
    if (n >= MAX_CATCHUP) this.acc = 0;
  }
  /** a seat changes hands (a guest left: a bot takes over) */
  setBot(i: number, b: Brain | null): void {
    this.brains[i] = b;
  }
}

export class LocalSession implements Session {
  readonly kind = 'local';
  onEvents?: (ev: Event[]) => void;
  private run: Runner;
  constructor(
    public m: MatchState,
    public readonly me = 0,
  ) {
    this.run = new Runner(m);
  }
  view(): MatchState {
    return this.m;
  }
  intent(it: Intent): void {
    const ev: Event[] = [];
    apply(this.m, this.me, it, ev);
    if (ev.length) this.onEvents?.(ev);
  }
  frame(now: number): void {
    const ev: Event[] = [];
    this.run.advance(now, ev);
    if (ev.length) this.onEvents?.(ev);
  }
  dispose(): void {}
}

export class HostSession implements Session {
  readonly kind = 'host';
  readonly me = 0;
  onEvents?: (ev: Event[]) => void;
  private run: Runner;
  private lastSend = 0;
  private guestAck = 0;
  private outbox: Event[] = [];
  constructor(
    public m: MatchState,
    private wire: Wire,
    private sendEveryMs = 200,
  ) {
    this.run = new Runner(m);
  }
  view(): MatchState {
    return this.m;
  }
  intent(it: Intent): void {
    const ev: Event[] = [];
    apply(this.m, 0, it, ev);
    this.route(ev);
  }
  /** an intent from the guest (seat 1) */
  guest(msg: GuestMsg): void {
    if (!msg || msg.k !== 'in') return;
    if (msg.seq > this.guestAck) this.guestAck = msg.seq;
    const ev: Event[] = [];
    apply(this.m, 1, msg.it, ev);
    this.route(ev);
  }
  /** the guest's seat goes to a bot (they dropped) or back to them */
  botSeat(on: boolean): void {
    this.m.players[1].bot = on ? 'normal' : null;
    this.run.setBot(1, on ? newBrain('normal', this.m.seed + 777) : null);
  }
  private route(ev: Event[]): void {
    if (!ev.length) return;
    this.onEvents?.(ev);
    for (const e of ev) if (e.p !== 0 && e.kind !== 'click') this.outbox.push(e);
  }
  frame(now: number): void {
    const ev: Event[] = [];
    this.run.advance(now, ev);
    this.route(ev);
    if (now - this.lastSend >= this.sendEveryMs || this.m.phase === 'over') this.send(now);
  }
  send(now = 0): void {
    this.lastSend = now;
    this.wire.sendAll({ k: 'state', m: this.m, ack: this.guestAck, ev: this.outbox } satisfies HostMsg);
    this.outbox = [];
  }
  dispose(): void {}
}

export class GuestSession implements Session {
  readonly kind = 'guest';
  readonly me = 1;
  onEvents?: (ev: Event[]) => void;
  m: MatchState;
  private at = 0;
  private seq = 0;
  /** clicks sent but not yet in a snapshot: seq -> count */
  private pending: { seq: number; n: number }[] = [];
  private clickBuf = 0;
  private lastFlush = 0;
  private shown: MatchState;
  hostAway = false;
  constructor(
    first: MatchState,
    private wire: Wire,
    now = 0,
  ) {
    this.m = first;
    this.shown = first;
    this.at = now;
  }
  /** a message from the host */
  host(msg: HostMsg, now: number): void {
    if (!msg || msg.k !== 'state') return;
    this.m = msg.m;
    this.at = now;
    this.pending = this.pending.filter((p) => p.seq > msg.ack);
    const mine = msg.ev.filter((e) => e.p === 1 || e.p === -1);
    if (mine.length) this.onEvents?.(mine);
  }
  view(): MatchState {
    return this.shown;
  }
  intent(it: Intent): void {
    if (it.k === 'click') {
      // feel: show the click straight away; the host confirms it in the next snapshot
      this.clickBuf += it.n;
      const p = this.m.players[1];
      if (this.m.phase === 'play' && !rates(this.m, p).noClick) this.onEvents?.([{ p: 1, kind: 'click', n: p.perClick * it.n }]);
      return;
    }
    this.wire.sendHost({ k: 'in', seq: ++this.seq, it } satisfies GuestMsg);
  }
  private flush(now: number): void {
    if (!this.clickBuf) return;
    const n = this.clickBuf;
    this.clickBuf = 0;
    this.lastFlush = now;
    const seq = ++this.seq;
    this.pending.push({ seq, n });
    this.wire.sendHost({ k: 'in', seq, it: { k: 'click', n } } satisfies GuestMsg);
  }
  frame(now: number): void {
    if (now - this.lastFlush >= 100) this.flush(now);
    // move the last snapshot forward by the time since it came (eggs/s keep flowing), plus our unconfirmed clicks
    const dt = this.m.phase === 'over' || this.hostAway ? 0 : Math.min(2000, now - this.at);
    const v: MatchState = { ...this.m, t: this.m.t + dt, players: [{ ...this.m.players[0] }, { ...this.m.players[1] }] };
    for (const p of v.players) {
      const g = (p.eps * dt) / 1000;
      p.bank += g;
      p.made += g;
    }
    const me = v.players[1];
    let clicks = this.clickBuf;
    for (const q of this.pending) clicks += q.n;
    const extra = Math.min(clicks, BAL.maxCps * 2) * me.perClick;
    me.bank += extra;
    me.made += extra;
    this.shown = v;
  }
  dispose(): void {}
}
