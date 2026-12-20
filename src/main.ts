import './ui/style.css';
import { App, mountDebug } from './app';

const app = new App();
mountDebug(app);
document.getElementById('boot')?.remove();
if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) {
  (window as unknown as { __cb: unknown }).__cb = {
    app,
    m: () => app.session?.view(),
    session: () => app.session,
    intent: (it: unknown) => app.session?.intent(it as never),
    debug: (k: string, n?: number) => app.debug(k, n),
  };
}
