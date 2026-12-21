// The app: menus, accounts and friends, the online lobby, and the match loop. One GameScreen at a time.
import { setVolume, Sfx } from './audio/sfx';
import { setNumStyle, fmt, fmtTime } from './core/format';
import { freshProfile, loadProfile, saveProfile, type Profile } from './core/profile';
import { hashSeed } from './core/rng';
import { apply, type Intent } from './core/sim';
import { newMatch, type BotLevel, type MatchState } from './core/state';
import { BAL } from './data/balance';
import { BUILDINGS } from './data/buildings';
import { LAW_INDEX, LAWS, SHIFT_INDEX } from './data/modifiers';
import { GuestSession, HostSession, LocalSession, type GuestMsg, type HostMsg, type Session } from './game/session';
import { Api, getToken, type FriendsView } from './net/api';
import { Link, type Invite } from './net/room';
import { Sync } from './net/sync';
import { buildingIconUrl, pathIconUrl } from './render/art';
import { el } from './ui/dom';
import { GameScreen } from './ui/game';

const params = new URLSearchParams(location.search);
const DEBUG = params.has('debug');
const BOT_NAMES: Record<BotLevel, string[]> = {
  easy: ['Duckbill Dot', 'Puddles', 'Little Webster'],
  normal: ['Platypus Pete', 'Captain Spur', 'Bill Murray-Creek'],
  hard: ['General Venom', 'The Omnipotent One', 'Mecha-Mabel'],
};

export class App {
  profile: Profile;
  sync: Sync;
  link: Link | null = null;
  session: Session | null = null;
  game: GameScreen | null = null;
  private screen: HTMLElement | null = null;
  private shade: HTMLElement | null = null;
  private raf = 0;
  private last = 0;
  private recorded = false;
  private mode: { kind: 'local'; level: BotLevel } | { kind: 'host' } | { kind: 'guest' } | null = null;
  private resultShown = false;
  private hostAwayEl: HTMLElement | null = null;
  private acct: HTMLElement;

  constructor() {
    this.profile = loadProfile();
    this.sync = new Sync(
      () => this.profile,
      (p) => {
        this.profile = p;
        saveProfile(p);
        this.applySettings();
      },
    );
    this.sync.onChange = () => this.renderAcct();
    this.acct = el('div', { class: 'acct' });
    document.body.append(this.acct, el('div', { class: 'version' }, `v${__GAME_VERSION__}`));
    if (params.has('fast')) BAL.speed *= Number(params.get('fast')) || 10;
    this.applySettings();
    this.renderAcct();
    if (getToken()) void this.sync.pull().then(() => this.openLink());
    window.addEventListener('pagehide', () => void this.sync.push(true));
    const lv = params.get('bot');
    if (params.has('play')) this.startLocal(lv === 'easy' || lv === 'normal' || lv === 'hard' ? lv : this.profile.settings.botLevel);
    else this.title();
    this.loop(performance.now());
    setInterval(() => {
      const s = this.session;
      if (document.hidden && s && s.kind !== 'guest') s.frame(performance.now());
    }, 250);
  }

  // ------------------------------------------------------------------ helpers

  private myName(): string {
    return this.profile.name || this.sync.user?.name || 'You';
  }

  private save(): void {
    this.profile.updated = Date.now();
    saveProfile(this.profile);
    this.sync.soon();
  }

  private applySettings(): void {
    const s = this.profile.settings;
    setVolume(s.sound);
    setNumStyle(s.numbers);
    document.documentElement.classList.toggle('reduced', s.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  private show(e: HTMLElement): void {
    this.screen?.remove();
    this.screen = e;
    document.body.append(e);
  }

  private closeShade(): void {
    this.shade?.remove();
    this.shade = null;
  }

  private dialog(children: (HTMLElement | string)[], closeable = true): HTMLElement {
    this.closeShade();
    const box = el('div', { class: 'menu' }, children);
    const sh = el('div', { class: 'shade', onclick: (e: MouseEvent) => closeable && e.target === sh && this.closeShade() }, [box]);
    document.body.append(sh);
    this.shade = sh;
    return box;
  }

  private renderAcct(): void {
    const u = this.sync.user;
    const label = u ? `👤 ${this.myName()} · ${this.sync.status === 'synced' ? 'saved' : this.sync.status}` : 'Sign in';
    this.acct.replaceChildren(el('button', { class: 'btn alt', onclick: () => this.account() }, label));
    this.acct.classList.toggle('hidden', !!this.game);
  }

  // ------------------------------------------------------------------ menus

  title(note = ''): void {
    this.endMatch();
    this.closeShade();
    const b = (label: string, fn: () => void, cls = 'btn'): HTMLElement => el('button', { class: cls, onclick: fn }, label);
    this.show(
      el('div', { class: 'screen' }, [
        el('div', { class: 'menu' }, [
          el('div', { class: 'hero' }, [
            el('img', { src: buildingIconUrl(11, 240), alt: '' }),
            el('div', {}, [el('h1', {}, 'Clicker Battle'), el('div', { class: 'tag' }, 'The platypus uprising has begun. Two rivals, one giant egg each, and a race to one trillion eggs.')]),
          ]),
          note ? el('p', { class: 'err' }, note) : '',
          el('div', { class: 'col' }, [
            b('Play vs Computer', () => this.botPick()),
            b('Play Online (1v1)', () => this.online(), 'btn blue'),
            el('div', { class: 'row' }, [b('How to Play', () => this.howTo(), 'btn alt'), b('Settings', () => this.settings(), 'btn alt'), b('Stats', () => this.stats(), 'btn alt')]),
          ]),
          el('div', { class: 'parade', 'aria-label': 'From a Webbed Flipper to the Omnipotent Platypus' }, BUILDINGS.map((_, i) => el('img', { src: buildingIconUrl(i, 96), alt: '' }))),
        ]),
      ]),
    );
    this.renderAcct();
  }

  private botPick(): void {
    let level: BotLevel = this.profile.settings.botLevel;
    const seg = el('div', { class: 'seg' });
    const draw = (): void => {
      seg.replaceChildren(
        ...(['easy', 'normal', 'hard'] as BotLevel[]).map((l) =>
          el('button', { class: l === level ? 'on' : '', onclick: () => ((level = l), draw()) }, l[0]!.toUpperCase() + l.slice(1)),
        ),
      );
    };
    draw();
    this.show(
      el('div', { class: 'screen' }, [
        el('div', { class: 'menu' }, [
          el('h2', {}, 'Play vs Computer'),
          el('p', {}, 'Easy clicks slowly and misses golden eggs. Normal plays like a sharp friend. Hard clicks fast, buys smart and sabotages often.'),
          el('div', { class: 'row' }, [el('b', {}, 'Rival:'), seg]),
          el('div', { class: 'row' }, [
            el('button', { class: 'btn', onclick: () => {
              this.profile.settings.botLevel = level;
              this.save();
              this.startLocal(level);
            } }, 'Start the race'),
            el('button', { class: 'btn alt', onclick: () => this.title() }, 'Back'),
          ]),
        ]),
      ]),
    );
  }

  private howTo(): void {
    this.show(
      el('div', { class: 'screen' }, [
        el('div', { class: 'menu' }, [
          el('h2', {}, 'How to play'),
          el('ul', { class: 'howto' }, [
            el('li', {}, 'Click the giant egg to lay eggs. Spend eggs on buildings (they lay eggs for you) and upgrades. First to lay one trillion eggs in all wins (spending never slows you down).'),
            el('li', {}, 'Every upgrade belongs to one of seven strategies: Tap Army, Nana Network, Gold Rush, Tycoon, Saboteur, Engineers and Fancy Eggs (building upgrades are shared by all of them). The strip above the upgrades shows which ones you use.'),
            el('li', {}, 'Every set of four strategies is a Pact, in every match. Once you use two strategies, the Pacts that span all of yours appear: with two strategies 10 are open and with three 4, each at that share of the price, and together they pay at most what one full Pact pays with four strategies, less at the top tiers. A Pact\'s price and bonus are fixed when you buy it. Buy an upgrade from a strategy outside it and the Pact breaks. Pick 2 to 4 strategies and Pacts will carry you; buy everything and you get none.'),
            el('li', {}, 'Each match has three Laws (from fifty) that last the whole race, and every five minutes a new Shift changes things again (you see it coming 30 seconds early). Laws can favour a strategy, change how many strategies a Pact spans, or reward staying focused.'),
            el('li', {}, 'Golden eggs pop up now and then: click them fast for Lucky eggs, an Egg Rush, a Click Frenzy or a Building Boom.'),
            el('li', {}, 'Powers (keys 1–8) sabotage your rival: clamp their bill, shut their shop, jam their powers, mud-slide their buildings, steal eggs, hide their golden eggs in fog, hike their prices, or burrow down to block the next one. They unlock after 90 seconds, cost a share of the eggs you have laid, and share a cooldown.'),
            el('li', {}, `Far behind? While you have laid ${Math.round(BAL.underdogPct * 100)}% or less of your rival's eggs, the underdog bonus makes everything you lay ${Math.round((BAL.underdogX - 1) * 100)}% bigger until you catch up past it.`),
            el('li', {}, 'Hover anything in the store to see exactly what it does. Hold Shift while buying a building to buy as many as you can. Shift+click an upgrade to lock it away so you can\'t buy it by mistake; Shift+click it again to bring it back.'),
          ]),
          el('button', { class: 'btn', onclick: () => this.title() }, 'Back'),
        ]),
      ]),
    );
  }

  private settings(): void {
    const s = this.profile.settings;
    const chk = (label: string, get: () => boolean, set: (v: boolean) => void): HTMLElement => {
      const i = el('input', { type: 'checkbox', style: 'width:24px;height:24px' }) as HTMLInputElement;
      i.checked = get();
      i.onchange = () => {
        set(i.checked);
        this.save();
        this.applySettings();
      };
      return el('label', { class: 'row' }, [i, label]);
    };
    const vol = el('input', { type: 'range', min: '0', max: '1', step: '0.05', value: String(s.sound), style: 'width:220px' }) as HTMLInputElement;
    vol.oninput = () => {
      s.sound = Number(vol.value);
      this.applySettings();
      Sfx.click();
    };
    vol.onchange = () => this.save();
    const nums = el('div', { class: 'seg' });
    const drawNums = (): void =>
      nums.replaceChildren(
        ...(['long', 'short'] as const).map((k) =>
          el('button', { class: s.numbers === k ? 'on' : '', onclick: () => ((s.numbers = k), this.save(), this.applySettings(), drawNums()) }, k === 'long' ? '1.234 million' : '1.23M'),
        ),
      );
    drawNums();
    const name = el('input', { type: 'text', value: this.profile.name, maxlength: '24', placeholder: 'Your name' }) as HTMLInputElement;
    name.onchange = () => {
      this.profile.name = name.value.trim().slice(0, 24);
      this.save();
    };
    this.show(
      el('div', { class: 'screen' }, [
        el('div', { class: 'menu' }, [
          el('h2', {}, 'Settings'),
          el('div', { class: 'row' }, [el('b', {}, 'Name vs the computer'), name]),
          el('div', { class: 'row' }, [el('b', {}, 'Sound'), vol]),
          el('div', { class: 'row' }, [el('b', {}, 'Numbers'), nums]),
          chk('Reduce motion (no shaking or bouncing)', () => s.reducedMotion, (v) => (s.reducedMotion = v)),
          chk('Falling-egg particles', () => s.particles, (v) => (s.particles = v)),
          el('button', { class: 'btn', onclick: () => this.title() }, 'Back'),
        ]),
      ]),
    );
  }

  private stats(): void {
    const t = this.profile.stats;
    const row = (a: string, b: string): HTMLElement => el('tr', {}, [el('td', {}, a), el('td', {}, el('b', {}, b) ? [el('b', {}, b)] : [])]);
    this.show(
      el('div', { class: 'screen' }, [
        el('div', { class: 'menu' }, [
          el('h2', {}, 'Stats'),
          el('table', {}, [
            row('Races', String(t.played)),
            row('Wins / losses', `${t.wins} / ${t.losses}`),
            row('Wins vs Easy / Normal / Hard', `${t.botWins.easy} / ${t.botWins.normal} / ${t.botWins.hard}`),
            row('Online wins / losses', `${t.onlineWins} / ${t.onlineLosses}`),
            row('Fastest win', t.fastestWin ? fmtTime(t.fastestWin) : '—'),
            row('Eggs laid', fmt(t.eggs)),
            row('Clicks', fmt(t.clicks)),
            row('Golden eggs caught', String(t.golds)),
            row('Powers used', String(t.powers)),
          ]),
          el('p', { class: 'small' }, this.sync.user ? 'Saved to your account.' : 'Saved on this device. Sign in to keep them on every device.'),
          el('button', { class: 'btn', onclick: () => this.title() }, 'Back'),
        ]),
      ]),
    );
  }

  // ------------------------------------------------------------------ account

  account(): void {
    const u = this.sync.user;
    if (u) {
      this.dialog([
        el('h2', {}, `Signed in as ${u.name}`),
        el('p', {}, 'One Shoallhell account works in all of josephjackman.com/games. Your Clicker Battle stats and settings sync to it.'),
        el('div', { class: 'row' }, [
          el('button', { class: 'btn alt', onclick: () => void this.sync.signOut().then(() => (this.link?.close(), (this.link = null), this.closeShade(), this.title())) }, 'Sign out'),
          el('button', { class: 'btn', onclick: () => this.closeShade() }, 'Close'),
        ]),
      ]);
      return;
    }
    let mode: 'in' | 'up' | 'forgot' | 'reset' = 'in';
    const email = el('input', { type: 'email', placeholder: 'Email', autocomplete: 'email' }) as HTMLInputElement;
    const pass = el('input', { type: 'password', placeholder: 'Password', autocomplete: 'current-password' }) as HTMLInputElement;
    const name = el('input', { type: 'text', placeholder: 'Name other players see', maxlength: '24' }) as HTMLInputElement;
    const code = el('input', { type: 'text', placeholder: 'Code from the email', inputmode: 'numeric' }) as HTMLInputElement;
    const err = el('div', { class: 'err' });
    const body = el('div', { class: 'col' });
    const go = async (): Promise<void> => {
      err.textContent = '';
      try {
        if (mode === 'in' || mode === 'up') {
          await this.sync.signIn(email.value.trim(), pass.value, mode === 'up', name.value.trim() || undefined);
          this.closeShade();
          await this.openLink();
          this.renderAcct();
        } else if (mode === 'forgot') {
          await Api.forgot(email.value.trim());
          mode = 'reset';
          draw();
          err.textContent = 'If that email has an account, a code is on its way.';
        } else {
          const r = await Api.reset(email.value.trim(), code.value.trim(), pass.value);
          const { setToken } = await import('./net/api');
          setToken(r.token);
          await this.sync.pull();
          this.closeShade();
          await this.openLink();
        }
      } catch (e) {
        err.textContent = (e as Error).message;
      }
    };
    const draw = (): void => {
      const tabs = el('div', { class: 'seg' }, [
        el('button', { class: mode === 'in' ? 'on' : '', onclick: () => ((mode = 'in'), draw()) }, 'Sign in'),
        el('button', { class: mode === 'up' ? 'on' : '', onclick: () => ((mode = 'up'), draw()) }, 'Create account'),
      ]);
      const fields: HTMLElement[] = [email];
      if (mode === 'up') fields.push(name, pass);
      else if (mode === 'in') fields.push(pass);
      else if (mode === 'reset') fields.push(code, pass);
      pass.placeholder = mode === 'reset' ? 'New password' : 'Password';
      body.replaceChildren(
        tabs,
        ...fields,
        err,
        el('div', { class: 'row' }, [
          el('button', { class: 'btn', onclick: () => void go() }, mode === 'in' ? 'Sign in' : mode === 'up' ? 'Create account' : mode === 'forgot' ? 'Email me a code' : 'Set new password'),
          el('button', { class: 'btn alt', onclick: () => this.closeShade() }, 'Cancel'),
        ]),
        mode === 'in' ? el('button', { class: 'btn alt', onclick: () => ((mode = 'forgot'), draw()) }, 'Forgot password?') : '',
      );
    };
    draw();
    this.dialog([el('h2', {}, 'Your account'), el('p', { class: 'small' }, 'Needed for online races. Playing the computer never needs one.'), body]);
  }

  // ------------------------------------------------------------------ online

  private async openLink(): Promise<void> {
    if (!getToken()) return;
    this.link ??= new Link();
    const l = this.link;
    l.onInvite = (inv) => this.invite(inv);
    try {
      await l.open();
    } catch {
      /* offline: online play shows the error when used */
    }
  }

  private invite(inv: Invite): void {
    if (inv.game !== 'cb' || this.session) return;
    const box = el('div', { class: 'invite' }, [
      el('div', { class: 'menu' }, [
        el('b', {}, `${inv.fromName} challenges you to Clicker Battle!`),
        el('div', { class: 'row' }, [
          el('button', { class: 'btn', onclick: () => {
            box.remove();
            if (this.session) return this.game?.toast('Finish or leave this race first.');
            void this.joinRoom(inv.code);
          } }, 'Join'),
          el('button', { class: 'btn alt', onclick: () => box.remove() }, 'Not now'),
        ]),
      ]),
    ]);
    document.body.append(box);
    setTimeout(() => box.remove(), 30000);
  }

  private async online(): Promise<void> {
    if (!getToken()) {
      this.account();
      return;
    }
    await this.openLink();
    const codeIn = el('input', { type: 'text', placeholder: '4-digit code', inputmode: 'numeric', maxlength: '6', style: 'max-width:180px' }) as HTMLInputElement;
    const err = el('div', { class: 'err' });
    const friends = el('div', { class: 'col' });
    this.show(
      el('div', { class: 'screen' }, [
        el('div', { class: 'menu' }, [
          el('h2', {}, 'Play Online'),
          el('p', {}, 'Open a room and send your rival the code, or invite a friend. Then race!'),
          el('div', { class: 'row' }, [el('button', { class: 'btn', onclick: () => void this.hostRoom() }, 'Open a room')]),
          el('div', { class: 'row' }, [codeIn, el('button', { class: 'btn blue', onclick: () => void this.joinRoom(codeIn.value, err) }, 'Join with code')]),
          err,
          el('h2', {}, 'Friends'),
          friends,
          el('button', { class: 'btn alt', onclick: () => this.title() }, 'Back'),
        ]),
      ]),
    );
    void this.drawFriends(friends, false);
  }

  private async drawFriends(box: HTMLElement, hosting: boolean): Promise<void> {
    let v: FriendsView;
    try {
      v = await Api.friends();
    } catch (e) {
      box.replaceChildren(el('p', { class: 'err' }, (e as Error).message));
      return;
    }
    const add = el('input', { type: 'text', placeholder: "Friend's code", style: 'max-width:180px' }) as HTMLInputElement;
    const msg = el('span', { class: 'small' });
    const redraw = (): void => void this.drawFriends(box, hosting);
    const items: HTMLElement[] = [];
    for (const f of v.incoming) items.push(el('li', {}, [el('span', { class: 'grow' }, `${f.name} wants to be friends`), el('button', { class: 'btn', onclick: () => void Api.acceptFriend(f.id).then(redraw) }, 'Accept')]));
    for (const f of v.friends) {
      const acts: HTMLElement[] = [];
      if (hosting && f.online) acts.push(el('button', { class: 'btn', onclick: () => void this.link?.invite(f.id).then(() => (msg.textContent = `Invite sent to ${f.name}.`), (e: Error) => (msg.textContent = e.message)) }, 'Invite'));
      if (!hosting && f.online) acts.push(el('button', { class: 'btn alt', onclick: () => void this.link?.friendLobby(f.id).then((code) => this.joinRoom(code), (e: Error) => (msg.textContent = e.message)) }, 'Join'));
      items.push(el('li', {}, [el('span', { class: `dot ${f.online ? 'on' : ''}` }), el('span', { class: 'grow' }, `${f.name}${f.online && f.game ? ` · in ${f.game === 'cb' ? 'Clicker Battle' : 'another game'}` : ''}`), ...acts]));
    }
    for (const f of v.outgoing) items.push(el('li', {}, [el('span', { class: 'grow small' }, `Asked ${f.name}…`)]));
    box.replaceChildren(
      el('div', { class: 'row' }, [el('span', {}, `Your friend code: `), el('b', {}, v.code), add, el('button', { class: 'btn alt', onclick: () => void Api.addFriend(add.value.trim()).then(redraw, (e: Error) => (msg.textContent = e.message)) }, 'Add')]),
      msg,
      items.length ? el('ul', { class: 'list' }, items) : el('p', { class: 'small' }, 'No friends yet: swap friend codes to invite each other.'),
    );
  }

  private async hostRoom(): Promise<void> {
    const l = this.link;
    if (!l) return;
    let code: string;
    try {
      code = await l.host();
    } catch (e) {
      this.title((e as Error).message);
      return;
    }
    const who = el('div', {});
    const start = el('button', { class: 'btn', disabled: true, onclick: () => this.startHost() }, 'Start the race') as HTMLButtonElement;
    const friends = el('div', { class: 'col' });
    const draw = (): void => {
      const guest = l.members.find((p) => p.userId !== l.myId);
      who.replaceChildren(el('p', {}, guest ? `Rival: ${guest.name}${guest.online ? '' : ' (reconnecting…)'}` : 'Waiting for your rival to join…'));
      start.disabled = !guest || !guest.online;
    };
    l.onMembers = () => {
      draw();
      this.onMembers();
    };
    l.onGuestMsg = (_from, msg) => (this.session instanceof HostSession ? this.session.guest(msg as GuestMsg) : undefined);
    l.onGuestLeft = () => this.guestLeft();
    l.onClosed = (reason) => this.title(reason);
    this.show(
      el('div', { class: 'screen' }, [
        el('div', { class: 'menu' }, [
          el('h2', {}, 'Your room'),
          el('div', { class: 'row' }, [el('span', {}, 'Code:'), el('span', { class: 'code' }, code)]),
          who,
          el('div', { class: 'row' }, [start, el('button', { class: 'btn alt', onclick: () => (l.leave(), this.title()) }, 'Close room')]),
          el('h2', {}, 'Invite a friend'),
          friends,
        ]),
      ]),
    );
    draw();
    void this.drawFriends(friends, true);
  }

  private async joinRoom(code: string, err?: HTMLElement): Promise<void> {
    await this.openLink();
    const l = this.link;
    if (!l) return this.account();
    try {
      await l.join(code.trim());
    } catch (e) {
      if (err) err.textContent = (e as Error).message;
      else this.title((e as Error).message);
      return;
    }
    l.onHostMsg = (msg) => this.fromHost(msg as HostMsg);
    l.onHostAway = (away) => this.hostAway(away);
    l.onClosed = (reason) => this.title(reason);
    l.onMembers = () => undefined;
    this.show(
      el('div', { class: 'screen' }, [
        el('div', { class: 'menu' }, [
          el('h2', {}, `Room ${l.code}`),
          el('p', {}, 'You are in! Waiting for the host to start the race…'),
          el('button', { class: 'btn alt', onclick: () => (l.leave(), this.title()) }, 'Leave'),
        ]),
      ]),
    );
  }

  private startHost(): void {
    const l = this.link;
    if (!l) return;
    const guest = l.members.find((p) => p.userId !== l.myId);
    if (!guest || !guest.online) {
      this.game?.toast('Your rival is not in the room any more.');
      return;
    }
    const me = l.members.find((p) => p.userId === l.myId);
    const m = newMatch({ seed: hashSeed(`${l.code}:${Date.now()}`), names: [me?.name ?? this.myName(), guest.name], bots: [null, null], laws: this.urlLaws() });
    const hs = new HostSession(m, l, 200, () => l.connected);
    this.mode = { kind: 'host' };
    this.begin(hs);
    hs.send(performance.now());
  }

  private fromHost(msg: HostMsg): void {
    const l = this.link;
    // messages still in flight after we left the room are ignored
    if (!l || !msg || !l.code || l.isHost) return;
    if (msg.k === 'bye') {
      this.title(msg.reason);
      return;
    }
    const now = performance.now();
    const cur = this.session instanceof GuestSession ? this.session : null;
    if (!msg.m || typeof msg.m !== 'object') return;
    // a finished match only matters to the screen that is showing it
    if (!cur && msg.m.phase === 'over') return;
    if (!cur || cur.m.seed !== msg.m.seed) {
      const gs = new GuestSession(msg.m, l, now);
      this.mode = { kind: 'guest' };
      this.begin(gs);
      gs.host(msg, now);
    } else cur.host(msg, now);
  }

  private onMembers(): void {
    const l = this.link;
    const hs = this.session instanceof HostSession ? this.session : null;
    if (!l || !hs) return;
    const guest = l.members.find((p) => p.userId !== l.myId);
    const m = hs.view();
    if (m.phase === 'over') return;
    const away = !guest || !guest.online;
    if (away && !m.players[1].bot) {
      hs.botSeat(true);
      this.game?.toast('Your rival dropped out: a bot keeps their seat until they are back.');
    } else if (!away && m.players[1].bot) {
      hs.botSeat(false);
      this.game?.toast('Your rival is back!');
      hs.send(performance.now());
    }
  }

  private guestLeft(): void {
    const hs = this.session instanceof HostSession ? this.session : null;
    if (!hs) return;
    const m = hs.view();
    if (m.phase !== 'over') {
      apply(m, 1, { k: 'forfeit' });
      m.endNote = `${m.players[1].name} left the race.`;
      hs.send(performance.now());
    }
  }

  private hostAway(away: boolean): void {
    if (this.session instanceof GuestSession) this.session.hostAway = away;
    this.hostAwayEl?.remove();
    this.hostAwayEl = null;
    if (away) {
      this.hostAwayEl = el('div', { class: 'banner bad', style: 'top:40%' }, [el('div', { class: 'b1' }, 'Host reconnecting…'), el('div', { class: 'b2' }, 'Hang on: the race resumes when they are back.')]);
      document.body.append(this.hostAwayEl);
    }
  }

  // ------------------------------------------------------------------ matches

  private urlLaws(): string[] | undefined {
    const l = params.get('laws');
    return l ? l.split(',').filter((id) => LAW_INDEX[id]) : undefined;
  }

  startLocal(level: BotLevel): void {
    const names = BOT_NAMES[level];
    const want = Number(params.get('seed'));
    const seed = params.has('seed') && Number.isFinite(want) ? Math.abs(Math.floor(want)) : (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
    const m = newMatch({ seed, names: [this.myName(), names[seed % names.length]!], bots: [null, level], laws: this.urlLaws() });
    this.mode = { kind: 'local', level };
    this.begin(new LocalSession(m, 0));
  }

  private begin(s: Session): void {
    document.querySelectorAll('.invite').forEach((e) => e.remove());
    this.endMatch(false);
    this.closeShade();
    this.screen?.remove();
    this.screen = null;
    this.session = s;
    this.recorded = false;
    this.resultShown = false;
    const g = new GameScreen(s, {
      reducedMotion: document.documentElement.classList.contains('reduced'),
      particles: this.profile.settings.particles,
      buyStep: this.profile.settings.buyStep,
      onBuyStep: (n) => ((this.profile.settings.buyStep = n), this.save()),
      onMenu: () => this.leaveMatch(),
    });
    this.game = g;
    document.body.append(g.root);
    this.renderAcct();
    this.lawsIntro(s.view());
  }

  private lawsIntro(m: MatchState): void {
    const laws = m.laws.map((id) => LAW_INDEX[id]).filter((l) => !!l);
    if (!laws.length) return;
    this.game?.banner(`Laws: ${laws.map((l) => l.name).join(' + ')}`, `${laws.map((l) => l.flavor).join(' · ')} · Pick 2-4 strategies: Pacts open once you use two.`, 'shift', BAL.countdownMs + 3500);
  }

  private leaveMatch(): void {
    const s = this.session;
    if (!s) return this.title();
    const m = s.view();
    if (m.phase === 'over') return this.backToMenu();
    this.dialog([
      el('h2', {}, 'Give up?'),
      el('p', {}, 'Leaving now hands the race to your rival.'),
      el('div', { class: 'row' }, [
        el('button', { class: 'btn red', onclick: () => {
          this.closeShade();
          s.intent({ k: 'forfeit' } as Intent);
          if (s.kind === 'host') (s as HostSession).send(performance.now());
          if (s.kind === 'local') this.record(s.view());
          // a guest who gives up leaves before the host's last state arrives: count the loss here
          if (s.kind === 'guest') this.record({ ...s.view(), phase: 'over', winner: 1 - s.me });
          if (s.kind !== 'host') this.backToMenu();
        } }, 'Give up'),
        el('button', { class: 'btn', onclick: () => this.closeShade() }, 'Keep racing'),
      ]),
    ]);
  }

  private backToMenu(): void {
    if (this.mode?.kind === 'guest' || this.mode?.kind === 'host') this.link?.leave();
    this.title();
  }

  private endMatch(toTitle = false): void {
    this.game?.dispose();
    this.game = null;
    this.session?.dispose();
    this.session = null;
    this.hostAwayEl?.remove();
    this.hostAwayEl = null;
    if (toTitle) this.title();
  }

  private record(m: MatchState): void {
    if (this.recorded || !this.session) return;
    this.recorded = true;
    const me = this.session.me;
    const p = m.players[me];
    const won = m.winner === me;
    const t = this.profile.stats;
    t.played++;
    if (won) t.wins++;
    else t.losses++;
    if (this.mode?.kind === 'local' && won) t.botWins[this.mode.level]++;
    if (this.mode?.kind !== 'local') {
      if (won) t.onlineWins++;
      else t.onlineLosses++;
    }
    const time = m.t - BAL.countdownMs;
    if (won && m.endNote === null && (t.fastestWin === null || time < t.fastestWin)) t.fastestWin = time;
    t.eggs += p.made;
    t.clicks += p.clicks;
    t.golds += p.golds;
    t.powers += p.powersUsed;
    this.save();
  }

  private results(m: MatchState): void {
    if (this.resultShown || !this.session) return;
    this.resultShown = true;
    this.record(m);
    const me = this.session.me;
    const won = m.winner === me;
    if (won) Sfx.win();
    else Sfx.lose();
    const time = fmtTime(m.t - BAL.countdownMs);
    const line = (i: number): HTMLElement => {
      const p = m.players[i];
      return el('p', {}, [el('b', {}, `${p.name}: `), `${fmt(p.made)} eggs laid. ${GameScreen.summary(p)}.`]);
    };
    const again: HTMLElement[] = [];
    if (this.mode?.kind === 'local') {
      const level = this.mode.level;
      again.push(el('button', { class: 'btn', onclick: () => this.startLocal(level) }, 'Race again'));
    } else if (this.mode?.kind === 'host') {
      again.push(el('button', { class: 'btn', onclick: () => this.startHost() }, 'Rematch'));
    } else again.push(el('p', { class: 'small' }, 'Waiting for the host to start a rematch…'));
    this.dialog(
      [
        el('h2', { class: won ? 'result-win' : 'result-lose' }, won ? 'You win! One trillion eggs!' : `${m.players[m.winner ?? 1 - me].name} wins!`),
        el('p', {}, m.endNote ?? `Race time ${time}.`),
        el('p', { class: 'small' }, `Laws: ${m.laws.map((id) => LAW_INDEX[id]?.name).join(', ')}${m.shift ? ` · last Shift: ${SHIFT_INDEX[m.shift]?.name}` : ''}`),
        line(me),
        line(1 - me),
        el('div', { class: 'row' }, [...again, el('button', { class: 'btn alt', onclick: () => this.backToMenu() }, 'Menu')]),
      ],
      false,
    );
  }

  // ------------------------------------------------------------------ loop

  private loop = (now: number): void => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = this.last ? now - this.last : 16;
    this.last = now;
    const s = this.session;
    if (!s || !this.game) return;
    s.frame(now);
    this.game.update(dt);
    const m = s.view();
    if (m.phase === 'over') this.results(m);
  };

  // ------------------------------------------------------------------ dev tools

  debug(kind: string, n = 1): void {
    const s = this.session;
    if (!s || s.kind === 'guest') return;
    const m = s.view();
    const p = m.players[s.me];
    if (kind === 'eggs') {
      p.bank += n;
      p.made += n;
    } else if (kind === 'time') m.t += n;
    else if (kind === 'shift') m.nextShiftAt = m.t + 1;
    else if (kind === 'gold') p.nextGold = m.t;
    else if (kind === 'win') {
      p.made = m.target;
    } else if (kind === 'law') {
      m.laws = [String(n)].filter((id) => LAW_INDEX[id]);
    }
  }
}

export function mountDebug(app: App): void {
  if (!DEBUG) return;
  const b = (label: string, fn: () => void): HTMLElement => el('button', { onclick: fn }, label);
  document.body.append(
    el('div', { class: 'debug' }, [
      b('+1K', () => app.debug('eggs', 1e3)),
      b('+1M', () => app.debug('eggs', 1e6)),
      b('+1B', () => app.debug('eggs', 1e9)),
      b('+100B', () => app.debug('eggs', 1e11)),
      b('+1 min', () => app.debug('time', 60_000)),
      b('Next Shift', () => app.debug('shift')),
      b('Golden egg', () => app.debug('gold')),
      b('Win', () => app.debug('win')),
    ]),
  );
}

export const ALL_LAWS = LAWS.map((l) => l.id);
export { freshProfile, pathIconUrl };
