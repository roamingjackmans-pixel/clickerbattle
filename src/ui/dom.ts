// Tiny DOM helper: el('div', { class: 'x', onclick }, [children or text]).
type Attrs = Record<string, unknown>;
type Child = Node | string | null | undefined | false;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, children: Child[] | string = []): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'value' && 'value' in e) (e as HTMLInputElement).value = String(v);
    else if (k === 'disabled') (e as HTMLButtonElement).disabled = !!v;
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  if (typeof children === 'string') e.textContent = children;
  else for (const c of children) if (c !== null && c !== undefined && c !== false) e.append(c);
  return e;
}
