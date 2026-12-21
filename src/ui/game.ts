// The match screen: your egg and powers (left), the race, your rival and your platypuses (middle), the store
// (right). DOM is built once; each frame only changes text and classes that actually changed.
import { Sfx } from '../audio/sfx';
import { availablePacts, availableUpgrades, buildingCost, buildingVisible, maxAffordable, openPacts, pactAllowed, pactCost, pactHolds, pactImpact, pactsKept, pactTierX, pactX, popcount, powerCost, rates, totalOwned, upgradeCost, usedMask, type Rates } from '../core/econ';
import { fmt, fmtRate, fmtTime } from '../core/format';
import { powerBlock, powersOpenAt, type Event, type Intent } from '../core/sim';
import type { MatchState, PlayerState } from '../core/state';
import { BAL } from '../data/balance';
import { BUILDINGS, NB } from '../data/buildings';
import { describe } from '../data/effects';
import { LAW_INDEX, SHIFT_INDEX } from '../data/modifiers';
import { POWER_INDEX, POWERS } from '../data/powers';
import { PACT_TIERS, pactCombo, pactTier } from '../data/pacts';
import { NS, STRATEGIES, stratNames } from '../data/strategies';
import { UPGRADES } from '../data/upgrades';
import { buildingIcon, buildingIconUrl, eggSprite, pathIconUrl } from '../render/art';
import type { Session } from '../game/session';
import { el } from './dom';

export interface GameOpts {
  reducedMotion: boolean;
  particles: boolean;
  buyStep: 0 | 1 | 10 | 100;
  onBuyStep: (n: 0 | 1 | 10 | 100) => void;
  onMenu: () => void;
}

interface Floater {
  x: number;
  y: number;
  t: number;
  text: string;
  big?: boolean;
}
interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
}

const upIcon = (i: number, size: number): string => {
  const u = UPGRADES[i]!;
  return u.icon >= 0 ? buildingIconUrl(u.icon, size) : pathIconUrl(u.path, size);
};
const stratIcon = (st: number, size: number): string => {
  const ic = STRATEGIES[st]!.icon;
  return typeof ic === 'number' ? buildingIconUrl(ic, size) : pathIconUrl(ic as Parameters<typeof pathIconUrl>[0], size);
};
/** the underdog line as players read it, e.g. "10%" */
const UD_PCT = `${Math.round(BAL.underdogPct * 100)}%`;
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
/** the four (or so) strategy colours of a Pact, as a striped tile background */
const pactBg = (combo: number): string => {
  const cs = STRATEGIES.filter((_, st) => combo & (1 << st)).map((d) => d.color);
  const step = 100 / Math.max(1, cs.length);
  return `linear-gradient(135deg, ${cs.map((c, i) => `${c} ${i * step}% ${(i + 1) * step}%`).join(', ')})`;
};

const fmtX = (x: number): string => String(Math.round(x * 100) / 100);

/** the game's own hover card for chips, pills and small things (never the browser's grey title tooltip).
 * Lines in `more` that start with ~ are flavour (italic). */
function tipData(id: string, kind: string, head: string, fx: string, more: string[] = []): Record<string, string> {
  return { 'data-tid': id, 'data-tk': kind, 'data-th': head, 'data-tf': fx, 'data-tm': more.filter(Boolean).join('\n') };
}
interface Pill {
  c: string;
  t: string;
  tip: Record<string, string>;
}
const pillKey = (ps: Pill[]): string => ps.map((x) => `${x.c}|${x.t}|${Object.values(x.tip).join('|')}`).join('#');
const ratio = (x: number): string => (x < 10 ? x.toFixed(1) : fmt(x, 'short'));

export class GameScreen {
  root: HTMLElement;
  private s: Session;
  private o: GameOpts;
  private q = new Map<string, HTMLElement>();
  private txt = new Map<HTMLElement, string>();
  private eggCanvas: HTMLCanvasElement;
  private fieldCanvas: HTMLCanvasElement;
  private floaters: Floater[] = [];
  private bits: Bit[] = [];
  private squash = 0;
  private eggBox = { x: 0, y: 0, rx: 0, ry: 0 };
  private goldBox = { x: 0, y: 0, r: 0, id: -1 };
  private fieldKey = '';
  private upsKey = '';
  /** upgrades (u<i>) and Pacts (k<k>) the player locked with Shift+click: this screen only, never sent to the host */
  private locked = new Set<string>();
  /** the Locked zone folded down to its header (a screen preference, kept on this device) */
  private lockedMin = localStorage.getItem('cb.lockedMin') === '1';
  private bldKey = '';
  private logKey = '';
  private modsKey = '';
  private tipFor: { kind: 'b' | 'u' | 'p' | 'k' | 's' | 'x'; i: number | string } | null = null;
  private stratEls: HTMLElement[] = [];
  private tip: HTMLElement;
  private lastPointer = { x: 0, y: 0 };
  private countdownEl: HTMLElement;
  private lastShake = 0;
  private bldButtons: HTMLButtonElement[] = [];
  private powerButtons = new Map<string, HTMLButtonElement>();
  private dpr = Math.min(2, window.devicePixelRatio || 1);
  private sizeKey = '';
  private lastGoldId = -1;
  private warned = 0;
  disposed = false;

  constructor(s: Session, o: GameOpts) {
    this.s = s;
    this.o = o;
    this.root = el('div', { id: 'match' });
    this.tip = el('div', { class: 'tip hidden' });
    this.countdownEl = el('div', { class: 'countdown hidden' });
    this.eggCanvas = el('canvas', { 'aria-label': 'The giant egg: click it to lay eggs' }) as HTMLCanvasElement;
    this.fieldCanvas = el('canvas') as HTMLCanvasElement;
    this.build();
    document.body.append(this.tip, this.countdownEl);
    s.onEvents = (ev) => this.events(ev);
  }

  private build(): void {
    const m = this.s.view();
    const me = this.s.me;
    const top = el('div', { class: 'top' }, [
      el('div', { class: 'title' }, 'Clicker Battle'),
      this.ref('mods', el('div', { class: 'mods' })),
      this.ref('clock', el('div', { class: 'clock' })),
      el('button', { class: 'btn alt', onclick: () => this.o.onMenu(), ...tipData('menu', 'Menu', 'Menu', 'Settings, give up or leave the match.') }, 'Menu'),
    ]);
    const powers = el('div', { class: 'powers' });
    for (const d of POWERS) {
      const b = el('button', { class: 'power', 'data-power': d.id, onclick: () => this.send({ k: 'power', id: d.id }), onmouseenter: () => (this.tipFor = { kind: 'p', i: d.id }), onmouseleave: () => (this.tipFor = null) }, [
        el('span', { class: 'key' }, d.key),
        el('img', { src: pathIconUrl(`power:${d.id}`, 60), alt: '' }),
        el('span', {}, d.name),
        el('span', { class: 'cost' }, ''),
        el('span', { class: 'cd' }),
      ]) as HTMLButtonElement;
      this.powerButtons.set(d.id, b);
      powers.append(b);
    }
    const left = el('div', { class: 'panel left' }, [
      el('div', { class: 'score' }, [this.ref('myName', el('div', { class: 'who' })), this.ref('myEggs', el('div', { class: 'eggs' })), this.ref('myEps', el('div', { class: 'eps' }))]),
      el('div', { class: 'eggwrap' }, [this.eggCanvas, this.ref('status', el('div', { class: 'status' }))]),
      el('div', { class: 'powers-head' }, [el('span', {}, 'Powers'), this.ref('powNote', el('span', {}))]),
      powers,
    ]);
    const mid = el('div', { class: 'panel mid' }, [
      el('div', { class: 'race' }, [
        el('div', { class: 'legend' }, [this.ref('raceMe', el('span', { class: 'me' })), this.ref('raceGoal', el('span', {}, 'Goal: 1 trillion eggs')), this.ref('raceRival', el('span', { class: 'rival' }))]),
        el('div', { class: 'bar' }, [this.ref('fillMe', el('div', { class: 'fill me' })), this.ref('fillRival', el('div', { class: 'fill rival' }))]),
        this.ref('vs', el('div', { class: 'vs', 'aria-label': 'You and your rival' })),
        this.ref('lead', el('div', { class: 'lead' })),
      ]),
      el('div', { class: 'rival' }, [
        this.ref('rName', el('div', { class: 'rname' })),
        this.ref('rNums', el('div', { class: 'rnums' })),
        this.ref('rBuild', el('div', { class: 'rbuild' })),
        this.ref('rStat', el('div', { class: 'rstat' })),
      ]),
      el('div', { class: 'field' }, [this.fieldCanvas]),
      this.ref('log', el('div', { class: 'log' })),
    ]);
    const steps = el('div', { class: 'seg small' });
    for (const n of [1, 10, 100, 0] as const) {
      steps.append(el('button', { class: this.o.buyStep === n ? 'on' : '', 'data-step': String(n), ...tipData(`step:${n}`, 'Buildings', n ? `Buy ${n} at a time` : 'Buy as many as you can', n ? `Each click on a building buys ${n}.` : 'Each click on a building buys as many as you can afford.', ['Shift+click a building always buys as many as you can.']), onclick: () => this.setStep(n) }, n ? `×${n}` : 'Max'));
    }
    const blds = el('div', { class: 'blds' });
    for (let b = 0; b < NB; b++) {
      const bd = BUILDINGS[b]!;
      const btn = el('button', { class: 'bld', 'data-b': String(b), onclick: (e: MouseEvent) => this.buy(b, e.shiftKey), onmouseenter: () => (this.tipFor = { kind: 'b', i: b }), onmouseleave: () => (this.tipFor = null) }, [
        el('img', { src: buildingIconUrl(b, 96), alt: '' }),
        el('div', {}, [el('div', { class: 'nm' }, bd.name), el('div', { class: 'pr' }, ''), el('div', { class: 'ps' }, '')]),
        el('div', { class: 'ow' }, '0'),
      ]) as HTMLButtonElement;
      this.bldButtons.push(btn);
      blds.append(btn);
    }
    const right = el('div', { class: 'panel right' }, [
      el('div', { class: 'store-head' }, [el('h3', {}, 'Upgrades'), this.ref('pactNote', el('span', { class: 'small pactnote' }, ''))]),
      this.ref('strats', el('div', { class: 'strats', 'aria-label': 'Your strategies' })),
      this.ref('ups', el('div', { class: 'ups' })),
      this.ref('lockedUps', el('div', { class: 'ups lockedups hidden', 'aria-label': 'Locked upgrades' })),
      el('div', { class: 'store-head' }, [el('h3', {}, 'Buildings'), steps]),
      blds,
    ]);
    for (let st = 0; st < NS; st++) {
      const d = STRATEGIES[st]!;
      const c = el('div', { class: 'strat', 'data-s': String(st), tabindex: '0', 'aria-label': d.name, onmouseenter: () => (this.tipFor = { kind: 's', i: st }), onmouseleave: () => (this.tipFor = null), onfocus: () => (this.tipFor = { kind: 's', i: st }), onblur: () => (this.tipFor = null) }, [
        el('img', { src: stratIcon(st, 52), alt: '' }),
        el('span', { class: 'n' }, '0'),
      ]);
      this.stratEls.push(c);
      this.q.get('strats')!.append(c);
    }
    this.root.append(top, el('div', { class: 'cols' }, [left, mid, right]));
    // you vs your rival, under the race bar
    const vs = this.q.get('vs')!;
    const cols = [
      ['', ''],
      ['Laid', 'Eggs laid this match (the race is to 1 trillion).'],
      ['Eggs/s', 'Eggs laid per second by buildings (and bank interest).'],
      ['Clicks', 'Times the giant egg was clicked this match.'],
      ['Upgrades', 'Upgrades bought (Pacts not counted).'],
      ['Golden', 'Golden eggs caught.'],
      ['Pacts', 'Pacts still holding (paying their bonus).'],
    ] as const;
    cols.forEach(([h, d], c) => vs.append(el('span', { class: 'vh', ...(h ? tipData(`vs:${c}`, 'You vs rival', h, d) : {}) }, h)));
    for (const who of ['me', 'rival']) cols.forEach((_, c) => vs.append(this.ref(`vs-${who}-${c}`, el('span', { class: `vc ${c ? '' : `nm ${who}`}` }))));
    // hover cards for anything carrying tipData (chips, pills, table heads)
    this.root.addEventListener('mouseover', (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-tid]');
      if (t) this.tipFor = { kind: 'x', i: t.dataset.tid ?? '' };
    });
    this.root.addEventListener('mouseout', (e) => {
      if (this.tipFor?.kind !== 'x') return;
      const to = (e.relatedTarget as HTMLElement | null)?.closest?.<HTMLElement>('[data-tid]');
      if (!to || to.dataset.tid !== this.tipFor.i) this.tipFor = null;
    });
    this.q.get('myName')!.textContent = m.players[me]!.name;
    this.q.get('rName')!.textContent = `Rival: ${m.players[1 - me]!.name}`;

    // the egg: pointer clicks only (no key repeat), golden egg first
    this.eggCanvas.addEventListener('pointerdown', (e) => this.eggPointer(e));
    document.addEventListener('mousemove', this.onMove);
    document.addEventListener('keydown', this.onKey);
  }

  private onMove = (e: MouseEvent): void => {
    this.lastPointer = { x: e.clientX, y: e.clientY };
  };

  private onKey = (e: KeyboardEvent): void => {
    if (this.disposed || e.repeat || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.shade')) return;
    const t = e.target as HTMLElement;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
    const d = POWERS.find((p) => p.key === e.key);
    if (d) {
      this.send({ k: 'power', id: d.id });
      e.preventDefault();
    } else if (e.key === ' ') {
      // one press, one click (holding does nothing)
      this.clickEgg(this.eggBox.x, this.eggBox.y);
      e.preventDefault();
    }
  };

  private ref<T extends HTMLElement>(k: string, e: T): T {
    this.q.set(k, e);
    return e;
  }

  private set(e: HTMLElement, s: string): void {
    if (this.txt.get(e) !== s) {
      this.txt.set(e, s);
      e.textContent = s;
    }
  }

  private send(it: Intent): void {
    this.s.intent(it);
  }

  private setStep(n: 0 | 1 | 10 | 100): void {
    this.o.buyStep = n;
    this.o.onBuyStep(n);
    this.root.querySelectorAll<HTMLElement>('.seg.small button[data-step]').forEach((b) => b.classList.toggle('on', b.dataset.step === String(n)));
    this.bldKey = '';
  }

  private toggleLockedMin(): void {
    this.lockedMin = !this.lockedMin;
    localStorage.setItem('cb.lockedMin', this.lockedMin ? '1' : '0');
    this.upsKey = '';
    Sfx.click();
  }

  /** an upgrade or Pact tile: Shift+click locks or unlocks it; a plain click buys it unless it is locked */
  private upClick(e: MouseEvent, key: string, it: Intent): void {
    if (e.shiftKey) {
      if (this.locked.has(key)) this.locked.delete(key);
      else this.locked.add(key);
      this.tipFor = null;
      Sfx.click();
      return;
    }
    if (this.locked.has(key)) {
      this.toast('Locked: Shift+click it to bring it back');
      return;
    }
    this.send(it);
  }

  private buy(b: number, max: boolean): void {
    this.send({ k: 'buy', b, n: max || !this.o.buyStep ? -1 : this.o.buyStep });
  }

  private eggPointer(e: PointerEvent): void {
    const r = this.eggCanvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const g = this.goldBox;
    if (g.id >= 0 && (x - g.x) ** 2 + (y - g.y) ** 2 <= (g.r * 1.25) ** 2) {
      this.send({ k: 'gold', id: g.id });
      return;
    }
    const b = this.eggBox;
    if (((x - b.x) / b.rx) ** 2 + ((y - b.y) / b.ry) ** 2 <= 1.1) this.clickEgg(x, y);
  }

  private clickEgg(x: number, y: number): void {
    this.lastPointer = { x, y };
    this.clickAt = { x, y };
    this.send({ k: 'click', n: 1 });
  }
  private clickAt = { x: 0, y: 0 };

  // ------------------------------------------------------------------ events from the rules

  private events(ev: Event[]): void {
    const me = this.s.me;
    const m = this.s.view();
    for (const e of ev) {
      if (e.p === me) {
        switch (e.kind) {
          case 'click':
            this.squash = 1;
            Sfx.click();
            this.floaters.push({ x: this.clickAt.x + (Math.random() - 0.5) * 30, y: this.clickAt.y - 10, t: 0, text: `+${fmt(e.n ?? 0, 'short')}` });
            if (this.o.particles && this.bits.length < 60) this.bits.push({ x: this.clickAt.x, y: this.clickAt.y, vx: (Math.random() - 0.5) * 240, vy: -120 - Math.random() * 160, t: 0 });
            if (this.floaters.length > 40) this.floaters.shift();
            break;
          case 'buy':
            Sfx.buy();
            break;
          case 'up':
            Sfx.upgrade();
            this.toast(`Upgrade: ${e.text}`);
            break;
          case 'pact':
            Sfx.gold();
            this.toast(`Pact sealed: ${e.text}`);
            break;
          case 'broke':
            Sfx.denied();
            this.banner(`You broke ${e.n} Pact${(e.n ?? 0) > 1 ? 's' : ''}`, `${e.text} is outside ${(e.n ?? 0) > 1 ? 'their' : 'its'} strategies`, 'bad');
            break;
          case 'gold':
            Sfx.gold();
            this.banner(e.text ?? 'Golden egg!', e.n ? `+${fmt(e.n)} eggs` : '', 'good');
            break;
          case 'hit': {
            Sfx.hit();
            const d = POWER_INDEX[e.id ?? ''];
            this.banner(d?.hit || 'Sabotage!', e.n ? `${fmt(e.n)} eggs stolen` : `${m.players[1 - me]!.name} used ${d?.name ?? 'a power'}`, 'bad');
            if (!this.o.reducedMotion && performance.now() - this.lastShake > 1000) {
              this.lastShake = performance.now();
              this.root.classList.remove('shake');
              void this.root.offsetWidth;
              this.root.classList.add('shake');
            }
            break;
          }
          case 'power':
            Sfx.power();
            this.toast(e.text ? `${POWER_INDEX[e.id ?? '']?.name}: ${e.text}` : `${POWER_INDEX[e.id ?? '']?.name} used${e.n ? `: stole ${fmt(e.n)} eggs` : ''}!`);
            break;
          case 'blocked':
            Sfx.blocked();
            this.toast(`Your burrow blocked their ${POWER_INDEX[e.id ?? '']?.name}!`);
            break;
          case 'underdog':
            if (e.n) {
              Sfx.gold();
              this.banner('Underdog bonus!', `Your eggs ×${BAL.underdogX} until you pass ${UD_PCT} of ${m.players[1 - me]!.name}'s`, 'good', 3500);
            } else this.toast(`Underdog bonus over: you passed ${UD_PCT} of your rival`);
            break;
          case 'denied':
            Sfx.denied();
            if (e.text) this.toast(e.text);
            break;
        }
      } else if (e.kind === 'underdog' && e.n) {
        this.toast(`${m.players[e.p]?.name} gets the underdog bonus: eggs ×${BAL.underdogX}`);
      } else if (e.kind === 'shift' && e.id) {
        const sh = SHIFT_INDEX[e.id];
        Sfx.shift();
        if (sh) this.banner(`New Shift: ${sh.name}`, describe(sh.fx), 'shift', 4500);
      }
    }
  }

  private bannerEl: HTMLElement | null = null;
  private bannerTimer: ReturnType<typeof setTimeout> | null = null;
  banner(a: string, b: string, cls: string, ms = 2200): void {
    this.bannerEl?.remove();
    if (this.bannerTimer) clearTimeout(this.bannerTimer);
    const e = el('div', { class: `banner ${cls}` }, [el('div', { class: 'b1' }, a), b ? el('div', { class: 'b2' }, b) : '']);
    document.body.append(e);
    this.bannerEl = e;
    this.bannerTimer = setTimeout(() => e.remove(), ms);
  }

  private toastBox: HTMLElement | null = null;
  toast(text: string): void {
    if (!this.toastBox || !this.toastBox.isConnected) {
      this.toastBox = el('div', { class: 'toasts' });
      document.body.append(this.toastBox);
    }
    const t = el('div', { class: 'toast' }, text);
    this.toastBox.append(t);
    while (this.toastBox.children.length > 4) this.toastBox.firstElementChild?.remove();
    setTimeout(() => t.remove(), 2600);
  }

  // ------------------------------------------------------------------ per frame

  update(dtMs: number): void {
    if (this.disposed) return;
    const m = this.s.view();
    const me = this.s.me;
    const p = m.players[me]!;
    const o = m.players[1 - me]!;
    const r = rates(m, p);
    this.updateTop(m);
    this.set(this.q.get('myEggs')!, `${fmt(p.bank)} eggs`);
    this.set(this.q.get('myEps')!, `per second: ${fmtRate(p.eps)}${r.interestRate > 0 ? ` (interest ${fmtRate(r.interest)} of ${fmtRate(r.eps * r.interestCap)} max)` : ''} · per click: ${fmtRate(r.perClick)}`);
    this.updateStatus(m, p, r);
    this.updateRace(m, p, o);
    this.updateRival(m, o);
    this.updatePowers(m, p, r);
    this.updateStore(m, p, r);
    this.updateLog(m);
    this.drawEgg(m, p, r, dtMs);
    this.adapt(dtMs);
    this.drawField(p);
    this.updateTip(m, p, r);
    // countdown
    if (m.phase === 'countdown') {
      this.countdownEl.classList.remove('hidden');
      this.set(this.countdownEl, String(Math.max(1, Math.ceil((BAL.countdownMs - m.t) / 1000))));
    } else this.countdownEl.classList.add('hidden');
  }

  private updateTop(m: MatchState): void {
    const key = `${m.laws.join()}|${m.shift}|${m.shiftQueue[0]}|${m.nextShiftAt - m.t < BAL.shiftWarnMs}`;
    const mods = this.q.get('mods')!;
    if (key !== this.modsKey) {
      this.modsKey = key;
      mods.replaceChildren();
      for (const id of m.laws) {
        const l = LAW_INDEX[id];
        if (l) {
          const helps = [l.favors?.length ? `Helps ${l.favors.map((st) => STRATEGIES[st]?.name).join(', ')}.` : '', l.avoid?.length ? `Hurts ${l.avoid.map((st) => STRATEGIES[st]?.name).join(', ')}.` : ''].filter(Boolean).join(' ');
          mods.append(el('span', { class: 'chip law', ...tipData(`law:${id}`, 'Law · the whole match', l.name, l.fx.length ? describe(l.fx) : l.flavor, [l.fx.length ? `~${l.flavor}` : '', helps]) }, `⚖ ${l.name}`));
        }
      }
      const sh = m.shift ? SHIFT_INDEX[m.shift] : null;
      if (sh) mods.append(el('span', { class: 'chip shift', ...tipData(`shift:${sh.id}`, 'Shift · until the next one', sh.name, describe(sh.fx), [`~${sh.flavor}`, 'A new Shift comes every 5 minutes.']) }, `⟳ ${sh.name}`));
      const nx = m.shiftQueue[0] ? SHIFT_INDEX[m.shiftQueue[0]] : null;
      if (nx && m.nextShiftAt - m.t < BAL.shiftWarnMs) mods.append(el('span', { class: 'chip next', ...tipData(`next:${nx.id}`, 'Next Shift · coming soon', nx.name, describe(nx.fx), [`~${nx.flavor}`]) }, `Next: ${nx.name}`));
    }
    // a heads-up 30 s before each Shift
    const nx2 = m.shiftQueue[0];
    if (nx2 && m.phase === 'play' && m.nextShiftAt - m.t < BAL.shiftWarnMs && this.warned !== m.nextShiftAt) {
      this.warned = m.nextShiftAt;
      const sh = SHIFT_INDEX[nx2];
      if (sh) {
        Sfx.shiftWarn();
        this.toast(`Next Shift in 30 s: ${sh.name}: ${sh.flavor}`);
      }
    }
    const play = Math.max(0, m.t - BAL.countdownMs);
    this.set(this.q.get('clock')!, `⏱ ${fmtTime(play)} · next Shift ${fmtTime(m.nextShiftAt - m.t)}`);
  }

  /** buffs, sabotage and bonuses on a player, as pills with hover cards (mine: on your egg; else: on your rival) */
  private effectPills(m: MatchState, p: PlayerState, o: PlayerState, r: Rates | null, mine: boolean): Pill[] {
    const ps: Pill[] = [];
    const tag = mine ? 'me' : 'r';
    const secs = (until: number): number => Math.max(0, Math.ceil((until - m.t) / 1000));
    for (const h of p.hits) {
      const d = POWER_INDEX[h.power];
      if (!d) continue;
      ps.push({ c: 'bad', t: `${d.name}: ${secs(h.until)}s`, tip: tipData(`${tag}:hit:${d.id}`, mine ? `Sabotage · from ${o.name}` : `Sabotage · on ${p.name}`, d.name, mine ? d.hit : d.desc, [`${secs(h.until)} s left.`, mine ? 'Burrow Down (key 8) blocks the next power used on you.' : '']) });
    }
    for (const b of p.buffs) {
      const x = Math.round(b.x * 10) / 10;
      const left = `${secs(b.until)} s left.`;
      if (b.kind === 'rush') ps.push({ c: 'good', t: `Egg Rush ×${x}: ${secs(b.until)}s`, tip: tipData(`${tag}:rush`, 'Golden egg', 'Egg Rush', `All ${mine ? 'your' : 'their'} buildings lay ×${x}.`, [left]) });
      else if (b.kind === 'frenzy') ps.push({ c: 'good', t: `Click Frenzy ×${Math.round(b.x)}: ${secs(b.until)}s`, tip: tipData(`${tag}:frenzy`, 'Golden egg', 'Click Frenzy', `Every click lays ×${Math.round(b.x)}.`, [left]) });
      else {
        const pl = BUILDINGS[b.b ?? 0]?.plural ?? 'Buildings';
        ps.push({ c: 'good', t: `${pl} Boom ×${x}: ${secs(b.until)}s`, tip: tipData(`${tag}:boom`, 'Golden egg', `${pl} Boom`, `${mine ? 'Your' : 'Their'} ${pl} lay ×${x} (+${Math.round(BAL.boomPctPer * 100)}% for each one owned).`, [left]) });
      }
    }
    if (p.shieldUntil > m.t) ps.push({ c: 'shield', t: `Burrowed down: ${secs(p.shieldUntil)}s`, tip: tipData(`${tag}:shield`, 'Power', 'Burrow Down', mine ? 'Blocks the next power your rival uses on you.' : 'Blocks the next power you use on them.', [`${secs(p.shieldUntil)} s left.`]) });
    if (p.underdog) {
      const need = o.made * BAL.underdogPct;
      ps.push({ c: 'under', t: `Underdog bonus ×${BAL.underdogX}`, tip: tipData(`${tag}:underdog`, 'Comeback', 'Underdog bonus', `Everything ${mine ? 'you lay' : 'they lay'} ×${BAL.underdogX}: buildings and clicks.`, [`${mine ? 'You have' : 'They have'} laid ${UD_PCT} or less of ${mine ? `${o.name}'s` : 'your'} eggs. It lasts until ${mine ? 'you pass' : 'they pass'} ${fmt(need, 'short')} eggs laid.`]) });
    }
    if (mine && r?.noGold) ps.push({ c: '', t: 'No golden eggs', tip: tipData('me:nogold', 'Law / Shift', 'No golden eggs', 'A Law or Shift in play stops golden eggs.') });
    return ps;
  }

  private updateStatus(m: MatchState, p: PlayerState, r: Rates): void {
    const pills = this.effectPills(m, p, m.players[1 - this.s.me]!, r, true);
    const key = pillKey(pills);
    const st = this.q.get('status')!;
    if (this.txt.get(st) !== key) {
      this.txt.set(st, key);
      st.replaceChildren(...pills.map((x) => el('div', { class: `pill ${x.c}`, ...x.tip }, x.t)));
    }
  }

  private updateRace(m: MatchState, p: PlayerState, o: PlayerState): void {
    const pos = (n: number): number => Math.max(0, Math.min(1, Math.log10(Math.max(1, n)) / Math.log10(m.target)));
    this.q.get('fillMe')!.style.width = `${(pos(p.made) * 100).toFixed(2)}%`;
    this.q.get('fillRival')!.style.width = `${(pos(o.made) * 100).toFixed(2)}%`;
    // time to the finish at today's eggs/s: only shown once it is under an hour (earlier it means nothing)
    const eta = (q: PlayerState): string => {
      const ms = q.eps > 0 && m.phase === 'play' ? ((m.target - q.made) / q.eps) * 1000 : Infinity;
      return ms < 3_600_000 ? ` · ~${fmtTime(ms)} to go` : '';
    };
    this.set(this.q.get('raceMe')!, `You: ${fmt(p.made, 'short')}${eta(p)}`);
    this.set(this.q.get('raceRival')!, `${o.name}: ${fmt(o.made, 'short')}${eta(o)}`);
    // you vs your rival
    const held = (q: PlayerState): number => {
      const u = usedMask(q.ups);
      const kept = pactsKept(m);
      return q.pacts.filter((k) => pactHolds(m, k, u, kept)).length;
    };
    const row = (q: PlayerState): number[] => [q.made, q.eps, q.clicks, q.ups.length, q.golds, held(q)];
    const a = row(p);
    const b = row(o);
    const show = [(n: number) => fmt(n, 'short'), (n: number) => fmtRate(n), (n: number) => fmt(n, 'short'), String, String, String];
    for (const [who, mine, other, name] of [['me', a, b, 'You'], ['rival', b, a, o.name]] as const) {
      this.set(this.q.get(`vs-${who}-0`)!, name);
      for (let c = 0; c < show.length; c++) {
        const cell = this.q.get(`vs-${who}-${c + 1}`)!;
        this.set(cell, show[c]!(mine[c]!));
        cell.classList.toggle('win', mine[c]! > other[c]!);
      }
    }
    let lead = 'Even so far';
    if (p.made > 0 || o.made > 0) {
      const x = Math.max(p.made, o.made) / Math.max(1, Math.min(p.made, o.made));
      lead = x < 1.1 ? 'Neck and neck' : p.made > o.made ? `You lead: ×${ratio(x)} their eggs laid` : `${o.name} leads: ×${ratio(x)} your eggs laid`;
    }
    if (p.underdog) lead += ` · your underdog bonus is on until ${fmt(o.made * BAL.underdogPct, 'short')}`;
    else if (o.underdog) lead += ' · their underdog bonus is on';
    this.set(this.q.get('lead')!, lead);
  }

  private updateRival(m: MatchState, o: PlayerState): void {
    const oUsed = usedMask(o.ups);
    const oHeld = o.pacts.filter((k) => pactHolds(m, k, oUsed)).length;
    this.set(this.q.get('rNums')!, `${oUsed ? stratNames(oUsed) : 'No strategy yet'}${oHeld ? ` · ${oHeld} Pact${oHeld > 1 ? 's' : ''}` : ''} · ${fmtRate(o.perClick)}/click`);
    const top = o.owned.map((n, b) => ({ n, b })).filter((x) => x.n > 0).sort((a, b) => b.b - a.b).slice(0, 6);
    const key = top.map((x) => `${x.b}:${x.n}`).join(',');
    const rb = this.q.get('rBuild')!;
    if (this.txt.get(rb) !== key) {
      this.txt.set(rb, key);
      rb.replaceChildren(...(top.length ? top.map((x) => el('span', tipData(`rb:${x.b}`, `${o.name}'s buildings`, BUILDINGS[x.b]!.name, `They own ${x.n}.`, [`~${BUILDINGS[x.b]!.desc}`]), [el('img', { src: buildingIconUrl(x.b, 52), alt: '' }), String(x.n)])) : [el('span', {}, 'No buildings yet')]));
    }
    const pills = this.effectPills(m, o, m.players[this.s.me]!, null, false);
    const k2 = pillKey(pills);
    const rs = this.q.get('rStat')!;
    if (this.txt.get(rs) !== k2) {
      this.txt.set(rs, k2);
      rs.replaceChildren(...pills.map((x) => el('span', { class: `pill ${x.c}`, ...x.tip }, x.t)));
    }
  }

  private updatePowers(m: MatchState, p: PlayerState, r: Rates): void {
    const me = this.s.me;
    const open = powersOpenAt();
    const note = m.t < open ? `unlock in ${Math.ceil((open - m.t) / 1000)}s` : r.noPowers ? 'Truce: none allowed' : r.jammed ? 'Jammed!' : m.t < p.powerReadyAt ? `ready in ${Math.ceil((p.powerReadyAt - m.t) / 1000)}s` : 'ready';
    this.set(this.q.get('powNote')!, note);
    const cdTotal = BAL.powerCooldownMs * r.powCd;
    const cdPct = m.t < p.powerReadyAt ? ((p.powerReadyAt - m.t) / cdTotal) * 100 : m.t < open ? ((open - m.t) / BAL.powersLockMs) * 100 : 0;
    for (const d of POWERS) {
      const b = this.powerButtons.get(d.id)!;
      const why = powerBlock(m, me, d.id, r);
      b.disabled = !!why;
      b.classList.toggle('ready', !why);
      this.set(b.querySelector('.cost') as HTMLElement, fmt(powerCost(m, p, r, d.id), 'short'));
      const cdEl = b.querySelector('.cd') as HTMLElement;
      const cdv = `${Math.round(Math.max(0, Math.min(100, cdPct)))}%`;
      if (this.txt.get(cdEl) !== cdv) {
        this.txt.set(cdEl, cdv);
        cdEl.style.setProperty('--cd', cdv);
      }
    }
  }

  private updateStrats(m: MatchState, p: PlayerState, used: number): void {
    const counts = new Array<number>(NS).fill(0);
    for (const i of p.ups) {
      const st = UPGRADES[i]?.strat ?? -1;
      if (st >= 0) counts[st]!++;
    }
    const open = openPacts(m, used);
    const kept = pactsKept(m);
    const held = p.pacts.filter((k) => pactHolds(m, k, used, kept)).length;
    const broken = p.pacts.length - held;
    this.set(this.q.get('pactNote')!, popcount(used) >= BAL.pactMinUsed || p.pacts.length ? `Pacts: ${held} holding${broken ? `, ${broken} broken` : ''} · ${open} open to you` : `Pacts open once you use ${BAL.pactMinUsed} strategies: pick 2-4`);
    const allowed = pactAllowed(m, p, used);
    for (let st = 0; st < NS; st++) {
      const c = this.stratEls[st]!;
      const on = !!(used & (1 << st));
      const closes = !on && used !== 0 && openPacts(m, used | (1 << st)) === 0 && open > 0;
      // holding Pacts: ring the strategies all of them span (buying anything else breaks one)
      const ok = allowed !== null && !!(allowed & (1 << st));
      const key = `${on}|${closes}|${ok}|${counts[st]}`;
      if (this.txt.get(c) === key) continue;
      this.txt.set(c, key);
      c.classList.toggle('on', on);
      c.classList.toggle('closes', closes);
      c.classList.toggle('allowed', ok);
      c.style.background = on ? STRATEGIES[st]!.color : '';
      (c.querySelector('.n') as HTMLElement).textContent = String(counts[st]);
    }
  }

  private updateStore(m: MatchState, p: PlayerState, r: Rates): void {
    const used = usedMask(p.ups);
    this.updateStrats(m, p, used);
    // Pacts first, then upgrades: rebuilt only when the list (or what it would break) changes
    const pk = availablePacts(m, p, used);
    const av = availableUpgrades(p);
    const key = `${pk.join(',')}|${av.join(',')}|${used}|${p.pacts.length}|${[...this.locked].join(',')}|${this.lockedMin}`;
    const ups = this.q.get('ups')!;
    const lockedBox = this.q.get('lockedUps')!;
    if (key !== this.upsKey) {
      this.upsKey = key;
      const pactTile = (k: number): HTMLElement => {
        const lk = `k${k}`;
        return el('button', { class: 'up pact', 'data-pact': String(k), 'aria-label': `Pact: ${PACT_TIERS[pactTier(k)]!.name}`, style: `background: ${pactBg(m.pacts[pactCombo(k)] ?? 0)}`, onclick: (e: MouseEvent) => this.upClick(e, lk, { k: 'pact', i: k }), onmouseenter: () => (this.tipFor = { kind: 'k', i: k }), onmouseleave: () => (this.tipFor = null) }, [
          el('span', { class: 'tier' }, ROMAN[pactTier(k)] ?? '?'),
        ]);
      };
      const upTile = (i: number): HTMLElement => {
        const u = UPGRADES[i]!;
        const hit = pactImpact(m, p, i);
        const kids: (HTMLElement | string)[] = [el('img', { src: upIcon(i, 76), alt: '' })];
        if (hit.breaks) kids.push(el('span', { class: 'warn' }, '!'));
        else if (hit.closes && popcount(used) >= BAL.pactMinUsed) kids.push(el('span', { class: 'warn soft' }, '−'));
        return el('button', { class: `up p-${u.path}`, 'data-up': String(i), 'aria-label': u.name, style: u.strat >= 0 ? `background: ${STRATEGIES[u.strat]!.color}` : '', onclick: (e: MouseEvent) => this.upClick(e, `u${i}`, { k: 'up', i }), onmouseenter: () => (this.tipFor = { kind: 'u', i }), onmouseleave: () => (this.tipFor = null) }, kids);
      };
      // Shift+click moves a tile to the Locked zone below, where it can't be bought until Shift+clicked back
      const open = [...pk.filter((k) => !this.locked.has(`k${k}`)).map(pactTile), ...av.filter((i) => !this.locked.has(`u${i}`)).map(upTile)];
      const shut = [...pk.filter((k) => this.locked.has(`k${k}`)).map(pactTile), ...av.filter((i) => this.locked.has(`u${i}`)).map(upTile)];
      const empty = shut.length ? 'Everything left is locked: Shift+click a locked tile to bring it back.' : 'Upgrades appear here as you build, click and catch golden eggs.';
      ups.replaceChildren(...(open.length ? open : [el('div', { class: 'empty' }, empty)]));
      const head = el('button', { class: 'lh', 'aria-expanded': String(!this.lockedMin), onclick: () => this.toggleLockedMin() }, [
        el('span', { class: 'chev' }, this.lockedMin ? '▸' : '▾'),
        el('span', {}, this.lockedMin ? `Locked (${shut.length}) · click to show` : `Locked (${shut.length}) · Shift+click a tile to bring it back`),
      ]);
      lockedBox.replaceChildren(...(shut.length ? [head, ...(this.lockedMin ? [] : shut)] : []));
      lockedBox.classList.toggle('hidden', !shut.length);
      lockedBox.classList.toggle('min', this.lockedMin);
      if (this.tipFor?.kind === 'u' && !av.includes(this.tipFor.i as number)) this.tipFor = null;
      if (this.tipFor?.kind === 'k' && !pk.includes(this.tipFor.i as number)) this.tipFor = null;
    }
    for (const b of [...Array.from(ups.children), ...Array.from(lockedBox.children)] as HTMLElement[]) {
      if (b.dataset.pact !== undefined) b.classList.toggle('no', pactCost(m, r, Number(b.dataset.pact), used) > p.bank);
      else if (b.dataset.up !== undefined) b.classList.toggle('no', upgradeCost(r, Number(b.dataset.up)) > p.bank);
    }
    // buildings
    for (let b = 0; b < NB; b++) {
      const btn = this.bldButtons[b]!;
      const vis = buildingVisible(p, b);
      btn.classList.toggle('hidden', !vis && !(b > 0 && buildingVisible(p, b - 1)));
      btn.classList.toggle('locked', !vis);
      const n = this.o.buyStep || Math.max(1, maxAffordable(r, b, p.owned[b]!, p.bank));
      const cost = buildingCost(r, b, p.owned[b]!, n);
      const can = vis && cost <= p.bank && !r.noBuy;
      btn.classList.toggle('no', !can);
      this.set(btn.querySelector('.nm') as HTMLElement, vis ? BUILDINGS[b]!.name : '???');
      this.set(btn.querySelector('.pr') as HTMLElement, vis ? `${n > 1 ? `${n} for ` : ''}${fmt(cost, 'short')} eggs` : `${fmt(BUILDINGS[b]!.cost * 0.5, 'short')} laid to reveal`);
      this.set(btn.querySelector('.ow') as HTMLElement, String(p.owned[b]));
      this.set(btn.querySelector('.ps') as HTMLElement, vis ? `makes ${fmtRate(r.each[b]!)}/s each` : '');
    }
  }

  private updateLog(m: MatchState): void {
    const last = m.log[m.log.length - 1];
    const key = `${m.log.length}:${last?.t}:${last?.msg}`;
    if (key === this.logKey) return;
    this.logKey = key;
    const me = this.s.me;
    const box = this.q.get('log')!;
    box.replaceChildren(
      ...m.log
        .slice(-8)
        .reverse()
        .map((l) => el('div', { class: l.p === -1 ? 'l-sys' : l.p === me ? 'l-me' : 'l-rival' }, `${fmtTime(Math.max(0, l.t - BAL.countdownMs))}  ${l.msg}`)),
    );
  }

  // ------------------------------------------------------------------ tooltips

  private updateTip(m: MatchState, p: PlayerState, r: Rates): void {
    const t = this.tipFor;
    if (!t) {
      this.tip.classList.add('hidden');
      return;
    }
    let html: (HTMLElement | string)[] = [];
    if (t.kind === 'x') {
      const e = this.root.querySelector<HTMLElement>(`[data-tid="${CSS.escape(String(t.i))}"]`);
      if (!e) {
        this.tipFor = null;
        this.tip.classList.add('hidden');
        return;
      }
      const d = e.dataset;
      html = [el('div', { class: 'path' }, d.tk ?? ''), el('div', { class: 't1' }, [el('span', {}, d.th ?? '')])];
      if (d.tf) html.push(el('div', { class: 'fx' }, d.tf));
      for (const line of (d.tm ?? '').split('\n').filter(Boolean)) html.push(line.startsWith('~') ? el('div', { class: 'fl' }, line.slice(1)) : el('div', { class: 'st' }, line));
    } else if (t.kind === 'b') {
      const b = t.i as number;
      const bd = BUILDINGS[b]!;
      if (!buildingVisible(p, b)) {
        html = [el('div', { class: 't1' }, '???'), el('div', { class: 'fx' }, `Lay ${fmt(bd.cost * 0.5)} eggs to reveal.`)];
      } else {
        const n = this.o.buyStep || Math.max(1, maxAffordable(r, b, p.owned[b]!, p.bank));
        const cost = buildingCost(r, b, p.owned[b]!, n);
        const each = r.each[b]!;
        const total = each * p.owned[b]!;
        const max = maxAffordable(r, b, p.owned[b]!, p.bank);
        html = [
          el('div', { class: 't1' }, [el('span', {}, bd.name), el('span', { class: `c ${cost > p.bank ? 'no' : ''}` }, `${fmt(cost, 'short')}`)]),
          el('div', { class: 'fl' }, bd.desc),
          el('div', { class: 'st' }, `Each lays ${fmtRate(each)}/s. Your ${p.owned[b]} lay ${fmtRate(total)}/s (${p.eps > 0 ? Math.round((total / p.eps) * 100) : 0}% of your eggs/s).`),
          el('div', { class: 'st small' }, `Buying ${n}: ${fmt(cost)} eggs. You can afford ${max}. Shift+click buys as many as you can.`),
        ];
      }
    } else if (t.kind === 'u') {
      const i = t.i as number;
      const u = UPGRADES[i]!;
      const cost = upgradeCost(r, i);
      const hit = pactImpact(m, p, i);
      html = [
        el('div', { class: 'path' }, u.strat >= 0 ? `${STRATEGIES[u.strat]!.name} strategy` : 'Building upgrade · shared by every strategy'),
        el('div', { class: 't1' }, [el('span', {}, u.name), el('span', { class: `c ${cost > p.bank ? 'no' : ''}` }, fmt(cost, 'short'))]),
        el('div', { class: 'fx' }, describe(u.fx)),
        el('div', { class: 'fl' }, u.flavor),
      ];
      if (hit.breaks) html.push(el('div', { class: 'st bad' }, `Breaks ${hit.breaks} of your Pacts: they stop working.`));
      if (hit.closes && popcount(usedMask(p.ups)) >= BAL.pactMinUsed) html.push(el('div', { class: 'st warn' }, `Closes ${hit.closes} of the ${openPacts(m, usedMask(p.ups))} Pacts open to you (the rest each pay more).`));
      html.push(el('div', { class: 'st small' }, this.locked.has(`u${i}`) ? 'Locked: Shift+click to bring it back.' : 'Shift+click to lock it away so it can\'t be bought.'));
    } else if (t.kind === 'k') {
      const k = t.i as number;
      const d = PACT_TIERS[pactTier(k)]!;
      const combo = m.pacts[pactCombo(k)] ?? 0;
      const used = usedMask(p.ups);
      const now = pactX(m, k, used);
      const cost = pactCost(m, r, k, used);
      const open = openPacts(m, used);
      html = [
        el('div', { class: 'path' }, `Pact · tier ${pactTier(k) + 1} of ${PACT_TIERS.length}`),
        el('div', { class: 't1' }, [el('span', {}, d.name), el('span', { class: `c ${cost > p.bank ? 'no' : ''}` }, fmt(cost, 'short'))]),
        el('div', { class: 'fx' }, `All buildings lay ×${fmtX(now)}.`),
        el('div', { class: 'st' }, open > 1 ? `${open} Pacts are open to you: each costs 1/${open}, and all ${open} of this tier together pay ×${fmtX(pactTierX(pactTier(k), open) ** open)}. With four strategies one Pact pays ×${fmtX(d.x)} alone, and the gap grows at the top tiers. Fixed once bought.` : `The only Pact open to you: full price, full bonus.`),
        el('div', { class: 'st' }, `Spans: ${stratNames(combo)}.`),
        el('div', { class: 'st small' }, pactsKept(m) ? 'Ironclad Contracts: Pacts never break this match.' : 'Breaks if you buy an upgrade from any other strategy.'),
        el('div', { class: 'fl' }, d.flavor),
        el('div', { class: 'st small' }, this.locked.has(`k${k}`) ? 'Locked: Shift+click to bring it back.' : 'Shift+click to lock it away so it can\'t be bought.'),
      ];
    } else if (t.kind === 's') {
      const st = t.i as number;
      const d = STRATEGIES[st]!;
      const used = usedMask(p.ups);
      const on = !!(used & (1 << st));
      const open = openPacts(m, used);
      const after = openPacts(m, used | (1 << st));
      html = [
        el('div', { class: 'path' }, on ? 'Strategy · yours' : 'Strategy'),
        el('div', { class: 't1' }, [el('span', {}, d.name)]),
        el('div', { class: 'fx' }, d.desc),
        el('div', { class: 'st' }, on ? `You use it. ${open} of the ${m.pacts.length} Pacts are open to you.` : used ? (after ? `With it, ${after} Pacts would be open to you (now ${open}).` : `No Pact spans it and everything you use: adding it shuts every Pact.`) : `${after} of the ${m.pacts.length} Pacts include it.`),
      ];
      const allowed = pactAllowed(m, p, used);
      if (allowed !== null) {
        const breaks = p.pacts.filter((k) => pactHolds(m, k, used, false) && !((m.pacts[pactCombo(k)] ?? 0) & (1 << st))).length;
        html.push(allowed & (1 << st) ? el('div', { class: 'st good' }, 'Green ring: every Pact you hold allows it.') : el('div', { class: 'st bad' }, `Buying from it breaks ${breaks} of your Pacts.`));
      }
    } else {
      const d = POWER_INDEX[t.i as string]!;
      const why = powerBlock(m, this.s.me, d.id);
      html = [
        el('div', { class: 'path' }, `Power · key ${d.key}`),
        el('div', { class: 't1' }, [el('span', {}, d.name), el('span', { class: `c ${why ? 'no' : ''}` }, fmt(powerCost(m, p, r, d.id), 'short'))]),
        el('div', { class: 'fx' }, d.desc),
        el('div', { class: 'st' }, `Costs ${Math.round(d.costPct * r.powCost * 1000) / 10}% of the eggs you have laid this match. Using any power starts a ${Math.round((BAL.powerCooldownMs * r.powCd) / 1000)} s cooldown.${why ? ` Now: ${why}.` : ''}`),
      ];
    }
    const key = `${t.kind}:${t.i}:${html.map((h) => (typeof h === 'string' ? h : h.textContent)).join('|')}`;
    if (this.txt.get(this.tip) !== key) {
      this.txt.set(this.tip, key);
      this.tip.replaceChildren(...html);
    }
    this.tip.classList.remove('hidden');
    const x = Math.min(window.innerWidth - 336, this.lastPointer.x + 16);
    const y = Math.min(window.innerHeight - this.tip.offsetHeight - 8, this.lastPointer.y + 12);
    this.tip.style.left = `${Math.max(8, x < this.lastPointer.x ? this.lastPointer.x - 336 : x)}px`;
    this.tip.style.top = `${Math.max(8, y)}px`;
  }

  // ------------------------------------------------------------------ canvases

  private fit(c: HTMLCanvasElement): { w: number; h: number; ctx: CanvasRenderingContext2D } {
    const w = c.clientWidth;
    const h = c.clientHeight;
    const W = Math.round(w * this.dpr);
    const H = Math.round(h * this.dpr);
    if (c.width !== W || c.height !== H) {
      c.width = W;
      c.height = H;
      this.fieldKey = '';
    }
    const ctx = c.getContext('2d')!;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    return { w, h, ctx };
  }

  private bg: HTMLCanvasElement | null = null;
  private bgKey = '';
  private background(w: number, h: number): HTMLCanvasElement {
    const key = `${w}x${h}`;
    if (this.bg && this.bgKey === key) return this.bg;
    const c = document.createElement('canvas');
    c.width = Math.round(w * this.dpr);
    c.height = Math.round(h * this.dpr);
    const g = c.getContext('2d')!;
    g.scale(this.dpr, this.dpr);
    g.fillStyle = '#3fb6c4';
    g.fillRect(0, 0, w, h);
    // creek and reeds
    g.fillStyle = '#2a8f9c';
    g.fillRect(0, h * 0.78, w, h * 0.22);
    g.fillStyle = '#5fd0dc';
    for (let i = 0; i < 6; i++) g.fillRect(((i * 97) % w) - 10, h * 0.82 + (i % 3) * 14, 60, 4);
    g.strokeStyle = '#2b1d14';
    g.lineWidth = 3;
    g.fillStyle = '#6fbf4a';
    for (let i = 0; i < 9; i++) {
      const x = (i / 8) * w + (i % 2 ? 10 : -6);
      g.beginPath();
      g.moveTo(x - 6, h * 0.8);
      g.quadraticCurveTo(x, h * (0.6 + (i % 3) * 0.04), x + 6, h * 0.8);
      g.closePath();
      g.fill();
      g.stroke();
    }
    // soft rays behind the egg (drawn once)
    g.fillStyle = '#ffffff22';
    const cx = w / 2;
    const cy = h * 0.47;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.beginPath();
      g.moveTo(cx, cy);
      g.arc(cx, cy, Math.max(w, h), a, a + 0.18);
      g.closePath();
      g.fill();
    }
    this.bg = c;
    this.bgKey = key;
    return c;
  }

  /** slow machine (frames over ~28 ms for a few seconds): draw at 1× resolution */
  private slowFrames = 0;
  private adapt(dtMs: number): void {
    if (this.dpr <= 1) return;
    this.slowFrames = dtMs > 28 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 2);
    if (this.slowFrames > 150 && document.visibilityState === 'visible') {
      this.dpr = 1;
      this.bg = null;
      this.eggKey = '';
      this.fieldKey = '';
    }
  }

  private fogCache: { key: string; c: HTMLCanvasElement } | null = null;
  /** Fog Bank: soft clouds over the egg, drawn once per size */
  private fogLayer(w: number, h: number): HTMLCanvasElement {
    const key = `${w}x${h}:${this.dpr}`;
    if (this.fogCache?.key === key) return this.fogCache.c;
    const c = document.createElement('canvas');
    c.width = Math.round(w * this.dpr);
    c.height = Math.round(h * this.dpr);
    const g = c.getContext('2d')!;
    g.scale(this.dpr, this.dpr);
    g.fillStyle = 'rgba(236, 242, 246, 0.38)';
    const s0 = Math.min(w, h);
    const blobs = [[0.12, 0.2, 0.26], [0.42, 0.14, 0.3], [0.78, 0.22, 0.28], [0.95, 0.45, 0.22], [0.22, 0.48, 0.3], [0.58, 0.44, 0.34], [0.86, 0.66, 0.28], [0.36, 0.74, 0.3], [0.68, 0.84, 0.26], [0.08, 0.78, 0.22]];
    for (const [x, y, rr] of blobs) {
      g.beginPath();
      g.arc(x! * w, y! * h, rr! * s0, 0, Math.PI * 2);
      g.fill();
    }
    this.fogCache = { key, c };
    return c;
  }

  private eggKey = '';
  private drawEgg(m: MatchState, p: PlayerState, r2: Rates, dtMs: number): void {
    // nothing moving: keep last frame
    const idle = this.squash <= 0 && !this.floaters.length && !this.bits.length && !p.gold;
    const key = `${this.eggCanvas.clientWidth}x${this.eggCanvas.clientHeight}:${r2.noClick}:${r2.fog}:${this.dpr}`;
    if (idle && key === this.eggKey) return;
    this.eggKey = idle ? key : '';
    const { w, h, ctx } = this.fit(this.eggCanvas);
    if (!w || !h) return;
    const dt = Math.min(0.1, dtMs / 1000);
    ctx.drawImage(this.background(w, h), 0, 0, w, h);
    const r = Math.max(30, Math.min(w * 0.26, h * 0.2));
    const cx = w / 2;
    const cy = h * 0.47;
    this.eggBox = { x: cx, y: cy, rx: r * 1.05, ry: r * 1.3 };
    this.squash = Math.max(0, this.squash - dt * 7);
    const sq = this.o.reducedMotion ? 0 : this.squash;
    const spr = eggSprite(Math.round(r), false);
    const sw = (spr.width / this.dprArt()) * (1 + 0.1 * sq);
    const sh = (spr.height / this.dprArt()) * (1 - 0.1 * sq);
    if (r2.noClick) ctx.globalAlpha = 0.5;
    ctx.drawImage(spr, cx - sw / 2, cy - sh / 2, sw, sh);
    ctx.globalAlpha = 1;
    // golden egg
    if (p.gold && m.phase === 'play') {
      const gr = Math.max(18, r * 0.32);
      const gx = p.gold.x * w;
      const gy = p.gold.y * h;
      if (p.gold.id !== this.lastGoldId) {
        this.lastGoldId = p.gold.id;
        // in a Fog Bank it comes silently
        if (!r2.fog) Sfx.goldAppear();
      }
      const left = p.gold.until - m.t;
      const pulse = this.o.reducedMotion ? 1 : 1 + 0.06 * Math.sin(m.t / 160);
      const gs = eggSprite(Math.round(gr), true);
      const gw = (gs.width / this.dprArt()) * pulse;
      const gh = (gs.height / this.dprArt()) * pulse;
      // in a Fog Bank it is not drawn at all: still there, but only a lucky click finds it
      if (!r2.fog) {
        ctx.globalAlpha = left < 2000 ? 0.4 + 0.6 * (left / 2000) : 1;
        ctx.drawImage(gs, gx - gw / 2, gy - gh / 2, gw, gh);
        ctx.globalAlpha = 1;
      }
      this.goldBox = { x: gx, y: gy, r: gr * 1.2, id: p.gold.id };
    } else this.goldBox = { x: 0, y: 0, r: 0, id: -1 };
    if (r2.fog) ctx.drawImage(this.fogLayer(w, h), 0, 0, w, h);
    // bits and floaters
    if (this.bits.length) {
      const small = eggSprite(7, false);
      for (const b of this.bits) {
        b.t += dt;
        b.vy += 600 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        ctx.drawImage(small, b.x - 6, b.y - 8, 12, 16);
      }
      this.bits = this.bits.filter((b) => b.t < 1.2 && b.y < h + 20);
    }
    ctx.font = '800 18px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#2b1d14';
    ctx.fillStyle = '#fff';
    for (const f of this.floaters) {
      f.t += dt;
      const y = f.y - f.t * 70;
      ctx.globalAlpha = Math.max(0, 1 - f.t);
      ctx.strokeText(f.text, f.x, y);
      ctx.fillText(f.text, f.x, y);
    }
    ctx.globalAlpha = 1;
    this.floaters = this.floaters.filter((f) => f.t < 1);
  }

  private dprArt(): number {
    // eggSprite is drawn at device pixel ratio 1 in its own design units
    return 1;
  }

  private drawField(p: PlayerState): void {
    const key = p.owned.join(',');
    const c = this.fieldCanvas;
    const w = c.clientWidth;
    const h = c.clientHeight;
    const sk = `${w}x${h}`;
    if (key === this.fieldKey && sk === this.sizeKey) return;
    this.fieldKey = key;
    this.sizeKey = sk;
    const { ctx } = this.fit(c);
    ctx.fillStyle = '#e8f6f2';
    ctx.fillRect(0, 0, w, h);
    const rows = p.owned.map((n, b) => ({ n, b })).filter((x) => x.n > 0);
    if (!rows.length) {
      ctx.fillStyle = '#2b1d14';
      ctx.font = '700 16px Trebuchet MS, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Your platypuses gather here.', w / 2, h / 2 - 10);
      ctx.fillText('Buy a building on the right!', w / 2, h / 2 + 14);
      return;
    }
    const rh = Math.max(26, Math.min(56, h / rows.length));
    const icon = Math.round(rh - 6);
    rows.forEach((row, i) => {
      const y = i * rh;
      ctx.fillStyle = i % 2 ? '#d6efe9' : '#c4e7df';
      ctx.fillRect(0, y, w, rh);
      ctx.fillStyle = BUILDINGS[row.b]!.accent;
      ctx.fillRect(0, y, 6, rh);
      const spr = buildingIcon(row.b, icon);
      const room = w - 70;
      const show = Math.min(row.n, Math.floor(room / (icon * 0.45)));
      const gap = show > 1 ? Math.min(icon * 0.9, (room - icon) / (show - 1)) : 0;
      for (let k = 0; k < show; k++) ctx.drawImage(spr, 12 + k * gap, y + 3, icon, icon);
      ctx.fillStyle = '#2b1d14';
      ctx.font = `900 ${Math.round(rh * 0.42)}px Trebuchet MS, sans-serif`;
      ctx.textAlign = 'right';
      ctx.fillText(String(row.n), w - 10, y + rh * 0.66);
    });
  }

  dispose(): void {
    this.disposed = true;
    document.removeEventListener('mousemove', this.onMove);
    document.removeEventListener('keydown', this.onKey);
    this.tip.remove();
    this.countdownEl.remove();
    this.bannerEl?.remove();
    this.toastBox?.remove();
    this.root.remove();
  }

  /** for stats at the end */
  static summary(p: PlayerState): string {
    let best = 0;
    for (let b = 0; b < NB; b++) if (p.owned[b]! > 0) best = b;
    return `${totalOwned(p)} buildings (best: ${BUILDINGS[best]!.name}), ${p.ups.length} upgrades, ${p.clicks} clicks, ${p.golds} golden eggs, ${p.powersUsed} powers`;
  }
}
