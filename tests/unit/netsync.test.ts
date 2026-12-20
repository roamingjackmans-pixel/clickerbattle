import { describe, expect, it } from 'vitest';
import { newMatch } from '../../src/core/state';
import { BAL } from '../../src/data/balance';
import { GuestSession, HostSession, type GuestMsg, type HostMsg } from '../../src/game/session';

/** a fake relay with lag: messages arrive after `lag` ms of simulated time, in order */
function relay(lag: number) {
  const q: { at: number; to: 'host' | 'guest'; msg: unknown }[] = [];
  let now = 0;
  return {
    q,
    setNow: (t: number) => (now = t),
    wire: {
      sendAll: (msg: unknown) => q.push({ at: now + lag, to: 'guest', msg: JSON.parse(JSON.stringify(msg)) }),
      sendHost: (msg: unknown) => q.push({ at: now + lag, to: 'host', msg: JSON.parse(JSON.stringify(msg)) }),
    },
  };
}

describe('online sync under lag', () => {
  it('guest clicks, buys and powers reach the host and the guest sees the host state', () => {
    const r = relay(120);
    const m = newMatch({ seed: 5, names: ['Host', 'Guest'], bots: [null, null], laws: ['peace-accord'] });
    const host = new HostSession(m, r.wire, 100);
    let guest: GuestSession | null = null;
    let t = 0;
    const tick = (ms: number, each?: (t: number) => void) => {
      for (let end = t + ms; t < end; t += 16) {
        r.setNow(t);
        host.frame(t);
        for (let i = 0; i < r.q.length; ) {
          const e = r.q[i]!;
          if (e.at > t) {
            i++;
            continue;
          }
          r.q.splice(i, 1);
          if (e.to === 'host') host.guest(e.msg as GuestMsg);
          else {
            guest ??= new GuestSession((e.msg as { m: typeof m }).m, r.wire, t);
            guest.host(e.msg as HostMsg, t);
          }
        }
        guest?.frame(t);
        each?.(t);
      }
    };
    tick(BAL.countdownMs + 500);
    expect(guest).toBeTruthy();
    expect(guest!.view().phase).toBe('play');
    // the guest clicks 5 times a second for 4 seconds
    let next = t;
    tick(4000, (now) => {
      if (now >= next) {
        guest!.intent({ k: 'click', n: 1 });
        next += 200;
      }
    });
    tick(600);
    expect(m.players[1].clicks).toBeGreaterThanOrEqual(19);
    // and buys a flipper
    guest!.intent({ k: 'buy', b: 0, n: 1 });
    tick(600);
    expect(m.players[1].owned[0]).toBe(1);
    // the guest's view matches the host's (within the lag)
    expect(Math.abs(guest!.view().players[1].made - m.players[1].made)).toBeLessThan(5);
    expect(guest!.view().players[1].owned[0]).toBe(1);
  });
});

describe('host safety', () => {
  it('drops malformed or stale guest messages and sends the final state once', async () => {
    const { cleanIntent } = await import('../../src/game/session');
    expect(cleanIntent(undefined)).toBe(null);
    expect(cleanIntent({ k: 'nope' })).toBe(null);
    expect(cleanIntent({ k: 'click', n: 1e9 })).toEqual({ k: 'click', n: BAL.maxCps });
    expect(cleanIntent({ k: 'power', id: 5 })).toBe(null);
    const sent: unknown[] = [];
    const m = newMatch({ seed: 77, names: ['H', 'G'], bots: [null, null], laws: ['peace-accord'] });
    const host = new HostSession(m, { sendAll: (x) => sent.push(x), sendHost: () => undefined }, 200);
    host.frame(0);
    host.frame(BAL.countdownMs + 100);
    expect(() => host.guest({ k: 'in', seq: 1, it: undefined as never })).not.toThrow();
    host.guest({ k: 'in', seq: 2, it: { k: 'click', n: 3 }, s: 12345 });
    expect(m.players[1].clicks).toBe(0);
    host.guest({ k: 'in', seq: 3, it: { k: 'click', n: 3 }, s: 77 });
    expect(m.players[1].clicks).toBe(3);
    host.intent({ k: 'forfeit' });
    const before = sent.length;
    for (let t = 0; t < 10; t++) host.frame(BAL.countdownMs + 200 + t * 16);
    expect(sent.length - before).toBe(1);
  });
});
