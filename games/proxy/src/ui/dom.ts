type Child = Node | string | null | undefined | false;
type Props = Record<string, string | number | boolean | EventListener | null | undefined>;

/** Mali graditelj elemenata: h('button', { class: 'x', onclick: f }, 'tekst'). */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  el.append(...children.filter((c): c is Node | string => c !== null && c !== undefined && c !== false));
  return el;
}

/** Pretvara `komandu` pod kosim navodnicima u element koji je ubacuje u unos. */
export function rich(text: string, clickable = true): DocumentFragment {
  const f = document.createDocumentFragment();
  text.split(/`([^`\n]+)`/).forEach((part, i) => {
    if (i % 2 === 0) f.append(part);
    else if (!clickable) f.append(h('code', {}, part));
    else f.append(h('span', { class: 'cmd', role: 'button', tabindex: 0, 'data-cmd': part }, part));
  });
  return f;
}
