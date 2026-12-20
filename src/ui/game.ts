// The match screen: your egg and powers (left), the race, your rival and your platypuses (middle), the store
// (right). DOM is built once; each frame only changes text and classes that actually changed.
import { Sfx } from '../audio/sfx';
import { availableUpgrades, buildingCost, buildingVisible, maxAffordable, powerCost, rates, totalOwned, upgradeCost, type Rates } from '../core/econ';
import { fmt, fmtRate, fmtTime } from '../core/format';
import { powerBlock, powersOpenAt, type Event, type Intent } from '../core/sim';
import type { MatchState, PlayerState } from '../core/state';
import { BAL } from '../data/balance';
import { BUILDINGS, NB } from '../data/buildings';
import { describe } from '../data/effects';
import { LAW_INDEX, SHIFT_INDEX } from '../data/modifiers';
import { POWER_INDEX, POWERS } from '../data/powers';
import { PATH_NAMES, UPGRADES } from '../data/upgrades';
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
  private bldKey = '';
  private logKey = '';
  private modsKey = '';
  private tipFor: { kind: 'b' | 'u' | 'p'; i: number | string } | null = null;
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
      el('button', { class: 'btn alt', onclick: () => this.o.onMenu(), title: 'Give up or leave' }, 'Menu'),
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
        el('div', { class: 'hint' }, 'Bar is on a log scale: each tenth is ten times more eggs.'),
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
      steps.append(el('button', { class: this.o.buyStep === n ? 'on' : '', 'data-step': String(n), title: n ? `Buy ${n} at a time` : 'Buy as many as you can afford (Shift+click does this too)', onclick: () => this.setStep(n) }, n ? `×${n}` : 'Max'));
    }
    const blds = el('div', { class: 'blds' });
    for (let b = 0; b < NB; b++) {
      const bd = BUILDINGS[b]!;
      const btn = el('button', { class: 'bld', 'data-b': String(b), onclick: (e: MouseEvent) => this.buy(b, e.shiftKey), onmouseenter: () => (this.tipFor = { kind: 'b', i: b }), onmouseleave: () => (this.tipFor = null) }, [
        el('img', { src: buildingIconUrl(b, 96), alt: '' }),
        el('div', {}, [el('div', { class: 'nm' }, bd.name), el('div', { class: 'pr' }, '')]),
        el('div', { class: 'ow' }, '0'),
      ]) as HTMLButtonElement;
      this.bldButtons.push(btn);
      blds.append(btn);
    }
    const right = el('div', { class: 'panel right' }, [
      el('div', { class: 'store-head' }, [el('h3', {}, 'Upgrades'), el('span', { class: 'small' }, '')]),
      this.ref('ups', el('div', { class: 'ups' })),
      el('div', { class: 'store-head' }, [el('h3', {}, 'Buildings'), steps]),
      blds,
    ]);
    this.root.append(top, el('div', { class: 'cols' }, [left, mid, right]));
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
          case 'denied':
            Sfx.denied();
            if (e.text) this.toast(e.text);
            break;
        }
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
    this.set(this.q.get('myEps')!, `per second: ${fmtRate(p.eps)}${r.interest > 0 ? ` (interest ${fmtRate(r.interest)})` : ''} · per click: ${fmtRate(r.perClick)}`);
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
        if (l) mods.append(el('span', { class: 'chip law', title: `Law (whole match): ${l.flavor}\n${describe(l.fx)}` }, `⚖ ${l.name}`));
      }
      const sh = m.shift ? SHIFT_INDEX[m.shift] : null;
      if (sh) mods.append(el('span', { class: 'chip shift', title: `Shift (until the next one): ${sh.flavor}\n${describe(sh.fx)}` }, `⟳ ${sh.name}`));
      const nx = m.shiftQueue[0] ? SHIFT_INDEX[m.shiftQueue[0]] : null;
      if (nx && m.nextShiftAt - m.t < BAL.shiftWarnMs) mods.append(el('span', { class: 'chip next', title: `Coming next: ${nx.flavor}\n${describe(nx.fx)}` }, `Next: ${nx.name}`));
    }
    // a heads-up 30 s before each Shift
    const nx2 = m.shiftQueue[0];
    if (nx2 && m.phase === 'play' && m.nextShiftAt - m.t < BAL.shiftWarnMs && this.warned !== m.nextShiftAt) {
      this.warned = m.nextShiftAt;
      const sh = SHIFT_INDEX[nx2];
      if (sh) {
        Sfx.goldAppear();
        this.toast(`Next Shift in 30 s: ${sh.name}: ${sh.flavor}`);
      }
    }
    const play = Math.max(0, m.t - BAL.countdownMs);
    this.set(this.q.get('clock')!, `⏱ ${fmtTime(play)} · next Shift ${fmtTime(m.nextShiftAt - m.t)}`);
  }

  private updateStatus(m: MatchState, p: PlayerState, r: Rates): void {
    const pills: string[] = [];
    for (const h of p.hits) {
      const d = POWER_INDEX[h.power];
      if (d) pills.push(`bad|${d.name}: ${Math.ceil((h.until - m.t) / 1000)}s`);
    }
    for (const b of p.buffs) {
      const s = Math.ceil((b.until - m.t) / 1000);
      if (b.kind === 'rush') pills.push(`good|Egg Rush ×${Math.round(b.x * 10) / 10}: ${s}s`);
      else if (b.kind === 'frenzy') pills.push(`good|Bill Frenzy ×${Math.round(b.x)}: ${s}s`);
      else pills.push(`good|${BUILDINGS[b.b ?? 0]?.plural} Boom ×${Math.round(b.x * 10) / 10}: ${s}s`);
    }
    if (p.shieldUntil > m.t) pills.push(`shield|Burrowed down: ${Math.ceil((p.shieldUntil - m.t) / 1000)}s`);
    if (r.noGold) pills.push('|No golden eggs this Law/Shift');
    const key = pills.join('#');
    const st = this.q.get('status')!;
    if (this.txt.get(st) !== key) {
      this.txt.set(st, key);
      st.replaceChildren(...pills.map((x) => {
        const [c, t] = x.split('|');
        return el('div', { class: `pill ${c}` }, t ?? '');
      }));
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
  }

  private updateRival(m: MatchState, o: PlayerState): void {
    this.set(this.q.get('rNums')!, `${fmt(o.made, 'short')} laid · ${fmtRate(o.eps)}/s · ${fmtRate(o.perClick)}/click`);
    const top = o.owned.map((n, b) => ({ n, b })).filter((x) => x.n > 0).sort((a, b) => b.b - a.b).slice(0, 6);
    const key = top.map((x) => `${x.b}:${x.n}`).join(',');
    const rb = this.q.get('rBuild')!;
    if (this.txt.get(rb) !== key) {
      this.txt.set(rb, key);
      rb.replaceChildren(...(top.length ? top.map((x) => el('span', { title: BUILDINGS[x.b]!.name }, [el('img', { src: buildingIconUrl(x.b, 52), alt: '' }), String(x.n)])) : [el('span', {}, 'No buildings yet')]));
    }
    const pills: string[] = [];
    for (const h of o.hits) pills.push(`bad|${POWER_INDEX[h.power]?.name}: ${Math.ceil((h.until - m.t) / 1000)}s`);
    for (const b of o.buffs) pills.push(`good|${b.kind === 'rush' ? 'Egg Rush' : b.kind === 'frenzy' ? 'Bill Frenzy' : 'Boom'} ${Math.ceil((b.until - m.t) / 1000)}s`);
    if (o.shieldUntil > m.t) pills.push('shield|Burrowed down');
    pills.push(`|${o.ups.length} upgrades · ${o.golds} golden`);
    const k2 = pills.join('#');
    const rs = this.q.get('rStat')!;
    if (this.txt.get(rs) !== k2) {
      this.txt.set(rs, k2);
      rs.replaceChildren(...pills.map((x) => {
        const [c, t] = x.split('|');
        return el('span', { class: `pill ${c}` }, t ?? '');
      }));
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
      b.title = why ? `${d.name}: ${why}` : d.desc;
      this.set(b.querySelector('.cost') as HTMLElement, fmt(powerCost(m, p, r, d.id), 'short'));
      const cdEl = b.querySelector('.cd') as HTMLElement;
      const cdv = `${Math.round(Math.max(0, Math.min(100, cdPct)))}%`;
      if (this.txt.get(cdEl) !== cdv) {
        this.txt.set(cdEl, cdv);
        cdEl.style.setProperty('--cd', cdv);
      }
    }
  }

  private updateStore(m: MatchState, p: PlayerState, r: Rates): void {
    // upgrades: rebuilt only when the list changes
    const av = availableUpgrades(p);
    const key = av.join(',');
    const ups = this.q.get('ups')!;
    if (key !== this.upsKey) {
      this.upsKey = key;
      ups.replaceChildren(
        ...(av.length
          ? av.map((i) =>
              el('button', { class: `up p-${UPGRADES[i]!.path}`, 'data-up': String(i), 'aria-label': UPGRADES[i]!.name, onclick: () => this.send({ k: 'up', i }), onmouseenter: () => (this.tipFor = { kind: 'u', i }), onmouseleave: () => (this.tipFor = null) }, [
                el('img', { src: upIcon(i, 76), alt: '' }),
              ]),
            )
          : [el('div', { class: 'empty' }, 'Upgrades appear here as you build, click and catch golden eggs.')]),
      );
      if (this.tipFor?.kind === 'u' && !av.includes(this.tipFor.i as number)) this.tipFor = null;
    }
    for (const b of Array.from(ups.children) as HTMLElement[]) {
      const i = Number(b.dataset.up);
      if (Number.isNaN(i)) continue;
      b.classList.toggle('no', upgradeCost(r, i) > p.bank);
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
    if (t.kind === 'b') {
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
      html = [
        el('div', { class: 'path' }, `${PATH_NAMES[u.path]} path`),
        el('div', { class: 't1' }, [el('span', {}, u.name), el('span', { class: `c ${cost > p.bank ? 'no' : ''}` }, fmt(cost, 'short'))]),
        el('div', { class: 'fx' }, describe(u.fx)),
        el('div', { class: 'fl' }, u.flavor),
      ];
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

  private eggKey = '';
  private drawEgg(m: MatchState, p: PlayerState, r2: Rates, dtMs: number): void {
    // nothing moving: keep last frame
    const idle = this.squash <= 0 && !this.floaters.length && !this.bits.length && !p.gold;
    const key = `${this.eggCanvas.clientWidth}x${this.eggCanvas.clientHeight}:${r2.noClick}:${this.dpr}`;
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
        Sfx.goldAppear();
      }
      const left = p.gold.until - m.t;
      const pulse = this.o.reducedMotion ? 1 : 1 + 0.06 * Math.sin(m.t / 160);
      const gs = eggSprite(Math.round(gr), true);
      const gw = (gs.width / this.dprArt()) * pulse;
      const gh = (gs.height / this.dprArt()) * pulse;
      ctx.globalAlpha = left < 2000 ? 0.4 + 0.6 * (left / 2000) : 1;
      ctx.drawImage(gs, gx - gw / 2, gy - gh / 2, gw, gh);
      ctx.globalAlpha = 1;
      this.goldBox = { x: gx, y: gy, r: gr * 1.2, id: p.gold.id };
    } else this.goldBox = { x: 0, y: 0, r: 0, id: -1 };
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
