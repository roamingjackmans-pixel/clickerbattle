// Online play and friends through Shoallhell's room relay (game id `cb`; needs a signed-in account). One socket
// is kept while signed in: it carries friend invites and, when hosting or visiting, the room itself.
//   host:create -> {room}    room:join {code}    host:reclaim {code}    room:leave    room:update / room:closed
//   host:msg   host -> every guest       guest:msg  guest -> host ({from, msg})
//   rtc:signal {to, data}  one member -> one member (the host's welcome and first full copy of the world)
//   friend:invite {userId}  ->  the friend gets friend:invite {fromName, code, game}
import type { Socket } from 'socket.io-client';
import { getToken, serverBase } from './api';

export interface RoomMember {
  userId: string;
  name: string;
  online: boolean;
}
interface RoomView {
  code: string;
  game: string;
  host: string;
  hostOnline: boolean;
  players: RoomMember[];
}
export interface Invite {
  fromId: string;
  fromName: string;
  code: string;
  game: string;
  gameName?: string;
}
export interface LinkOptions {
  server?: string;
  token?: string;
  /** testing: delay every message in and out by min..max ms, order kept */
  lag?: [number, number];
}

export class Link {
  code = '';
  isHost = false;
  myId = '';
  members: RoomMember[] = [];
  connected = false;

  onHostMsg?: (msg: unknown) => void;
  onGuestMsg?: (from: string, msg: unknown) => void;
  onSignal?: (from: string, data: unknown) => void;
  onMembers?: () => void;
  onGuestJoined?: (userId: string, name: string) => void;
  onGuestLeft?: (userId: string) => void;
  onHostAway?: (away: boolean) => void;
  onClosed?: (reason: string) => void;
  onInvite?: (inv: Invite) => void;
  onFriends?: () => void;

  private socket: Socket | null = null;
  private opts: LinkOptions;
  private opening: Promise<void> | null = null;
  private lagUntil = 0;

  constructor(opts: LinkOptions = {}) {
    this.opts = opts;
  }

  /** run fn after the simulated delay (straight away when there is none) */
  private later(fn: () => void): void {
    const lag = this.opts.lag;
    if (!lag) return fn();
    const at = Math.max(this.lagUntil, Date.now() + lag[0] + Math.random() * (lag[1] - lag[0]));
    this.lagUntil = at;
    setTimeout(fn, at - Date.now());
  }

  open(): Promise<void> {
    if (this.socket?.connected) return Promise.resolve();
    this.opening ??= this.connect().finally(() => (this.opening = null));
    return this.opening;
  }

  private async connect(): Promise<void> {
    const token = this.opts.token ?? getToken();
    if (!token) throw new Error('Sign in to play with friends.');
    const base = this.opts.server ?? (await serverBase());
    const origin = base || location.origin;
    const { io } = await import('socket.io-client');
    this.socket?.disconnect();
    const socket = io(origin, { path: '/games/shoallhell/socket.io', auth: { token, game: 'cb' }, transports: ['websocket', 'polling'], reconnection: true });
    this.socket = socket;
    await new Promise<void>((res, rej) => {
      const fail = (e: Error): void => {
        socket.off('connect', ok);
        socket.disconnect();
        this.socket = null;
        rej(new Error(e?.message === 'Please sign in.' ? 'Sign in to play with friends.' : e?.message || 'Could not reach the server.'));
      };
      const ok = (): void => {
        socket.off('connect_error', fail);
        res();
      };
      socket.once('connect', ok);
      socket.once('connect_error', fail);
    });
    this.connected = true;
    socket.on('host:msg', (m: unknown) => this.later(() => this.onHostMsg?.(m)));
    socket.on('guest:msg', (m: { from: string; msg: unknown }) => this.later(() => this.onGuestMsg?.(m.from, m.msg)));
    socket.on('rtc:signal', (m: { from: string; data: unknown }) => this.later(() => this.onSignal?.(m.from, m.data)));
    socket.on('room:update', (v: RoomView) => {
      if (v.code !== this.code) return;
      this.members = v.players;
      this.onMembers?.();
    });
    socket.on('guest:joined', (m: { userId: string; name: string }) => this.onGuestJoined?.(m.userId, m.name));
    socket.on('guest:left', (m: { userId: string }) => this.onGuestLeft?.(m.userId));
    socket.on('host:away', () => this.onHostAway?.(true));
    socket.on('host:back', () => this.onHostAway?.(false));
    socket.on('room:closed', (m: { reason?: string }) => {
      if (!this.code) return;
      this.code = '';
      this.members = [];
      this.onClosed?.(m?.reason ?? 'The game closed.');
    });
    socket.on('friend:invite', (m: Invite) => this.onInvite?.(m));
    socket.on('friends:update', () => this.onFriends?.());
    socket.on('disconnect', () => {
      this.connected = false;
      if (this.code && !this.isHost) this.onHostAway?.(true);
    });
    // back after a dropped connection: take the room (or the seat) again
    socket.io.on('reconnect', () => {
      this.connected = true;
      if (!this.code) return;
      if (this.isHost) socket.emit('host:reclaim', { code: this.code }, (r: { error?: string }) => r?.error && this.closed(r.error));
      else socket.emit('room:join', { code: this.code }, (r: { error?: string }) => (r?.error ? this.closed(r.error) : this.onHostAway?.(false)));
    });
  }

  private closed(reason: string): void {
    this.code = '';
    this.members = [];
    this.onClosed?.(reason);
  }

  private ack<T>(ev: string, msg: unknown): Promise<T> {
    return new Promise((res, rej) => {
      const s = this.socket;
      if (!s) return rej(new Error('Not connected.'));
      const t = setTimeout(() => rej(new Error('The server did not answer.')), 10000);
      s.emit(ev, msg, (r: T & { error?: string }) => {
        clearTimeout(t);
        if (r?.error) rej(new Error(r.error));
        else res(r);
      });
    });
  }

  async host(): Promise<string> {
    await this.open();
    const r = await this.ack<{ room: RoomView }>('host:create', { chars: [] });
    this.code = r.room.code;
    this.myId = r.room.host;
    this.isHost = true;
    this.members = r.room.players;
    return this.code;
  }

  async join(code: string): Promise<void> {
    await this.open();
    const r = await this.ack<{ room: RoomView }>('room:join', { code: String(code).trim(), chars: [] });
    this.code = r.room.code;
    this.isHost = false;
    this.members = r.room.players;
  }

  leave(): void {
    if (this.code) this.socket?.emit('room:leave');
    this.code = '';
    this.isHost = false;
    this.members = [];
  }

  close(): void {
    this.leave();
    this.socket?.disconnect();
    this.socket = null;
    this.connected = false;
  }

  /** host -> every guest */
  sendAll(msg: unknown): void {
    this.later(() => this.socket?.emit('host:msg', msg));
  }
  /** guest -> host */
  sendHost(msg: unknown): void {
    this.later(() => this.socket?.emit('guest:msg', msg));
  }
  /** one member -> one member */
  sendTo(userId: string, data: unknown): void {
    this.later(() => this.socket?.emit('rtc:signal', { to: userId, data }));
  }

  invite(userId: string): Promise<unknown> {
    return this.ack('friend:invite', { userId });
  }
  /** the code of the room a friend is in */
  async friendLobby(userId: string): Promise<string> {
    await this.open();
    const r = await this.ack<{ code: string }>('friend:lobby', { userId });
    return r.code;
  }
}
