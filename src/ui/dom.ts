export type Child = Node | string;

interface ElementOptions {
  className?: string;
  text?: string | number;
}

export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  { className, text }: ElementOptions = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text as string;
  node.append(...children);
  return node;
}

export function button(
  text: string,
  onClick?: ((event: MouseEvent) => void) | null,
  className = 'button',
): HTMLButtonElement {
  const node = element('button', { text, className });
  node.type = 'button';
  node.disabled = !onClick;
  if (onClick) node.addEventListener('click', onClick);
  return node;
}

export function screen(kicker: string, title: string, description: string, ...children: Child[]): HTMLElement {
  const heading = element('h1', { text: title });
  heading.tabIndex = -1;
  return element('section', { className: 'screen' },
    element('header', { className: 'screen-header' },
      element('p', { className: 'kicker', text: kicker }),
      heading,
      element('p', { className: 'lede', text: description }),
    ),
    ...children,
  );
}

export function actions(...buttons: Child[]): HTMLElement {
  return element('div', { className: 'actions' }, ...buttons);
}

export function details(rows: ReadonlyArray<readonly [string, string | number]>): HTMLElement {
  return element('dl', { className: 'details' }, ...rows.map(([term, value]) =>
    element('div', {},
      element('dt', { text: term }),
      element('dd', { text: value }),
    ),
  ));
}
