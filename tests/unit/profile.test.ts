import { describe, expect, it } from 'vitest';
import { freshProfile, mergeProfiles, migrate } from '../../src/core/profile';
import { fmt, fmtRate, fmtTime } from '../../src/core/format';

describe('profile', () => {
  it('migrate fills gaps and never throws', () => {
    expect(migrate(null).v).toBe(1);
    const p = migrate({ name: 'Joe', stats: { wins: 3 } });
    expect(p.name).toBe('Joe');
    expect(p.stats.wins).toBe(3);
    expect(p.stats.botWins.hard).toBe(0);
    expect(p.settings.sound).toBeGreaterThan(0);
  });
  it('merging takes the larger counters and the fastest win', () => {
    const a = freshProfile();
    const b = freshProfile();
    a.stats.wins = 5;
    a.stats.fastestWin = 900_000;
    b.stats.wins = 2;
    b.stats.losses = 7;
    b.stats.fastestWin = 800_000;
    b.updated = 10;
    const m = mergeProfiles(a, b);
    expect(m.stats.wins).toBe(5);
    expect(m.stats.losses).toBe(7);
    expect(m.stats.fastestWin).toBe(800_000);
  });
  it('formats numbers and times', () => {
    expect(fmt(12, 'long')).toBe('12');
    expect(fmt(1234567, 'long')).toBe('1.235 million');
    expect(fmt(1e12, 'short')).toBe('1.00T');
    expect(fmtTime(61_000)).toBe('1:01');
    expect(fmtRate(0.081)).toBe('0.08');
    expect(fmtRate(0.135)).toBe('0.14');
    expect(fmtRate(0.004)).toBe('0.004');
    expect(fmtRate(4.25)).toBe('4.3');
    expect(fmtRate(0)).toBe('0');
  });
});
