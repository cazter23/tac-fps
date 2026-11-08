export function element(tag, { className, text } = {}, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  node.append(...children);
  return node;
}

export function button(text, onClick, className = 'button') {
  const node = element('button', { text, className });
  node.type = 'button';
  node.disabled = !onClick;
  if (onClick) node.addEventListener('click', onClick);
  return node;
}

export function screen(kicker, title, description, ...children) {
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

export function actions(...buttons) {
  return element('div', { className: 'actions' }, ...buttons);
}

export function details(rows) {
  return element('dl', { className: 'details' }, ...rows.map(([term, value]) =>
    element('div', {},
      element('dt', { text: term }),
      element('dd', { text: value }),
    ),
  ));
}
