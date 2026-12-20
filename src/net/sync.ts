// Cloud copy of the profile through the Shoallhell account (`/cb/me`, `/cb/profile`). Offline-first: the device copy
// is always the one in use; the cloud is merged in when it can be reached, and never blocks play.
import { mergeProfiles, migrate, type Profile } from '../core/profile';
import { Api, ApiError, getToken, setToken, type User } from './api';

export class Sync {
  user: User | null = null;
  status: 'off' | 'syncing' | 'synced' | 'offline' = 'off';
  private rev = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  onChange?: () => void;

  constructor(
    private get: () => Profile,
    private set: (p: Profile) => void,
  ) {}

  signedIn(): boolean {
    return !!getToken();
  }

  /** on boot and after signing in: fetch the cloud copy and merge */
  async pull(): Promise<void> {
    if (!getToken()) {
      this.status = 'off';
      this.onChange?.();
      return;
    }
    this.status = 'syncing';
    this.onChange?.();
    try {
      const r = await Api.cbMe();
      this.user = r.user;
      this.rev = r.rev;
      const local = this.get();
      if (r.profile?.json) {
        const cloud = migrate(JSON.parse(r.profile.json));
        const merged = mergeProfiles(local, cloud);
        if (!merged.name) merged.name = r.user.name;
        this.set(merged);
      } else if (!local.name) this.set({ ...local, name: r.user.name });
      this.status = 'synced';
      await this.push();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        setToken(null);
        this.user = null;
        this.status = 'off';
      } else this.status = 'offline';
    }
    this.onChange?.();
  }

  /** after a change: send it in a few seconds (changes in between go together) */
  soon(): void {
    if (!getToken()) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.push(), 3000);
  }

  async push(keepalive = false): Promise<void> {
    if (!getToken() || !this.user) return;
    const p = this.get();
    try {
      const r = await Api.cbSave({ v: 1, json: JSON.stringify(p), updated: p.updated }, this.rev, keepalive);
      this.rev = r.rev;
      this.status = 'synced';
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        // changed on another device: merge theirs in and send again
        const body = e.body as { rev?: number; profile?: { json?: string } };
        this.rev = body.rev ?? this.rev;
        if (body.profile?.json) this.set(mergeProfiles(this.get(), migrate(JSON.parse(body.profile.json))));
        try {
          const r = await Api.cbSave({ v: 1, json: JSON.stringify(this.get()), updated: this.get().updated }, this.rev);
          this.rev = r.rev;
          this.status = 'synced';
        } catch {
          this.status = 'offline';
        }
      } else this.status = 'offline';
    }
    this.onChange?.();
  }

  async signIn(email: string, password: string, signup: boolean, name?: string): Promise<void> {
    const r = signup ? await Api.signup(email, password, name) : await Api.login(email, password);
    setToken(r.token);
    this.user = r.user;
    await this.pull();
  }

  async signOut(): Promise<void> {
    try {
      await Api.logout();
    } catch {
      /* offline: forget the token anyway */
    }
    setToken(null);
    this.user = null;
    this.status = 'off';
    this.onChange?.();
  }
}
