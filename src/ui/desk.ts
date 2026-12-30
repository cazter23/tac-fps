import { desk } from '../config/hub.ts';
import type { HotspotId } from '../types/index.ts';
import { button, element } from './dom.ts';

export type { HotspotId };

function placeholder(stage: number): string {
  // The room and hotspot layer share the SVG's 16:9 coordinate space.
  const established = stage >= 2 ? `
    <path d="M97 142h20v100H97z M199 147h17v95h-17z M235 270h63v26h-63z" fill="#717967"/>
    <path d="M338 173 407 116 505 172 549 103" fill="none" stroke="#946454" stroke-width="2"/>
    <path d="M640 113h56v35h-56z M696 155h46v28h-46z M448 428h120v37H448z" fill="#938a71"/>
    <path d="M683 404h95v38h-95z M694 393h78v10h-78z" fill="#666954"/>` : '';
  const veteran = stage >= 3 ? `
    <path d="M180 254h41v28h-41z M104 270h62v20h-62z M101 310h117v62H101z" fill="#495c62"/>
    <path d="M675 91h54v29h-54z M625 150h46v35h-46z M738 103h35v49h-35z" fill="#ae9b7b"/>
    <path d="M287 450h107v49H287z M575 428h74v63h-74z M844 356h89v33h-89z" fill="#53615f"/>` : '';
  return `<svg viewBox="0 0 960 540" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="desk-wall"><stop stop-color="#786c55"/><stop offset="1" stop-color="#25303a"/></radialGradient>
      <radialGradient id="desk-light"><stop stop-color="#f0c180" stop-opacity=".67"/><stop offset="1" stop-color="#f0c180" stop-opacity="0"/></radialGradient>
      <linearGradient id="desk-window" x2=".3" y2="1"><stop stop-color="#182735"/><stop offset="1" stop-color="#4c6980"/></linearGradient>
      <linearGradient id="desk-floor" x2="0" y2="1"><stop stop-color="#242c32"/><stop offset="1" stop-color="#151d24"/></linearGradient>
    </defs>
    <path fill="url(#desk-wall)" d="M0 0h960v439H0z"/>
    <path fill="url(#desk-floor)" d="M0 385 960 358v182H0z"/>
    <path d="M0 387 960 361 M146 540l186-162m384 162L612 371" fill="none" stroke="#3d4545" stroke-width="3"/>
    <path d="M804 54h121v205H804z" fill="#222d35" stroke="#151c23" stroke-width="12"/>
    <path d="M813 64h103v181H813z" fill="url(#desk-window)"/>
    <path d="M838 75l-12 36m30-18-16 46m57-49-15 43m9 46-11 31m-39-34-9 25" stroke="#8aa6b4" opacity=".38" stroke-width="2"/>
    <path d="M866 63v185m-53-84h103" stroke="#25323e" stroke-width="7"/>
    <path d="M69 105 247 88v316L68 422z" fill="#222d31" stroke="#111a21" stroke-width="8"/>
    <path d="M89 125 226 113v268L89 396z" fill="#344042"/>
    <path d="M223 98 278 125v257l-55 25z" fill="#59614f" stroke="#343d37" stroke-width="5"/>
    <path d="M112 155h26v92h-26z M157 190h27v37h-27z M91 255l132-14v8L91 263z M91 343l132-14v8L91 351z" fill="#18252c"/>
    <path d="M311 77 568 61l5 147-265 17z" fill="#2b3335" stroke="#21282b" stroke-width="7"/>
    <path d="M320 84 559 69l5 129-247 17z" fill="#8d8a6a"/>
    <path d="m325 169 54-55 44 25 41-45 45 9 44-22v106l-65-6-29 14-35-19-61 25z" fill="#697460"/>
    <path d="m342 189 56-37 46 6 70-40m-145 13 51 20 40-32 56 14" fill="none" stroke="#bdb394" stroke-width="2"/>
    <g fill="#a96153"><circle cx="338" cy="173" r="4"/><circle cx="407" cy="116" r="4"/><circle cx="505" cy="172" r="4"/></g>
    <path d="M615 78 780 87v117l-166-8z" fill="#6a5947" stroke="#3c3731" stroke-width="8"/>
    <path d="M628 91 766 99v91l-138-8z" fill="#937b5c"/>
    <path d="M649 109l35 3-2 27-35-3z M714 142l31 1-1 31-32-2z" fill="#c2b496"/>
    <path d="M325 364 353 374l-11 122-13 3z M709 355l22-1 14 137-14 3z" fill="#383932"/>
    <path d="M327 315 682 292l88 74-434 45-53-58z" fill="#84745a"/>
    <path d="M283 353l53 58 434-45v19l-434 46-53-58z" fill="#514637"/>
    <ellipse cx="597" cy="286" rx="180" ry="145" fill="url(#desk-light)"/>
    <path d="M614 319h44l-10 8h-33z M633 321l-11-82 6-2 13 82z" fill="#534e3d"/>
    <path d="M588 236q31-48 57-4l-3 10-58 7z" fill="#d3a664"/>
    <path d="M376 261 497 249l12 73-123 14z" fill="#26353a" stroke="#151f26" stroke-width="7"/>
    <path d="M383 266 491 256l10 60-108 12z" fill="#678b91"/>
    <path d="M386 336 509 323l33 24-132 17z" fill="#374449" stroke="#212a2d" stroke-width="4"/>
    <path d="M549 311 590 309l19 26-51 5z" fill="#4a4c3d" stroke="#252d2d" stroke-width="4"/>
    <path d="M548 307l12-3 16 26-13 5z" fill="#292f2c"/>
    <path d="M760 397l113-12 38 21-115 16z" fill="#596365"/>
    <path d="M760 397l36 25v80l-36-21z" fill="#333e45"/>
    <path d="M796 422l115-16v78l-115 18z" fill="#4c585d" stroke="#26343c" stroke-width="5"/>
    <path d="M807 433l91-13v52l-91 16z" fill="#3a454b"/>
    <circle cx="869" cy="450" r="10" fill="#1e2b33" stroke="#7d8480" stroke-width="3"/>
    ${established}${veteran}
  </svg>`;
}

function navigateHotspots(room: HTMLElement, hotspots: HTMLElement[]): void {
  const move = (direction: number): void => {
    const from = hotspots.indexOf(document.activeElement as HTMLElement);
    const next = from < 0 ? 0 : (from + direction + hotspots.length) % hotspots.length;
    hotspots[next].focus();
  };
  room.addEventListener('keydown', event => {
    const direction = ({ ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 } as Record<string, number>)[event.key];
    if (!direction) return;
    event.preventDefault();
    move(direction);
  });

  const { confirm, up, down, left, right } = desk.controller;
  const controls = [up, down, left, right, confirm];
  let held: Set<number> | undefined;
  function poll(): void {
    if (!room.isConnected) return;
    const pad = (document.hasFocus() && Array.from(navigator.getGamepads?.() ?? [])
      .find(candidate => candidate?.mapping === 'standard')) as Gamepad | null | undefined;
    const pressed = new Set(controls.filter(index => pad?.buttons?.[index]?.pressed));
    const justPressed = (index: number): boolean | undefined => held && pressed.has(index) && !held.has(index);
    if (justPressed(up) || justPressed(left)) move(-1);
    if (justPressed(down) || justPressed(right)) move(1);
    if (justPressed(confirm)) {
      if (hotspots.includes(document.activeElement as HTMLElement)) (document.activeElement as HTMLElement).click();
      else hotspots[0].focus();
    }
    held = pressed;
    requestAnimationFrame(poll);
  }
  requestAnimationFrame(poll);
}

export function createDesk(reputation: number, openDestination: (destination: HotspotId) => void): HTMLElement {
  const stage = Object.entries(desk.stageThresholds).reduce((current, [level, required]) =>
    reputation >= required ? Math.max(current, Number(level)) : current, 1);
  const fallback = element('div', { className: 'desk-placeholder' });
  fallback.innerHTML = placeholder(stage);
  const art = element('img', { className: 'desk-art' });
  art.alt = '';
  art.hidden = true;
  art.addEventListener('load', () => { art.hidden = false; });
  art.addEventListener('error', () => { art.hidden = true; });
  art.src = `${import.meta.env.BASE_URL}assets/hub/hub-stage${stage}.png`;
  const room = element('div', { className: 'desk-room' }, fallback, art);
  room.dataset.stage = String(stage);
  if (import.meta.env.DEV && new URLSearchParams(location.search).get('hubDebug') === '1') {
    room.classList.add('desk-debug');
  }
  const hotspots = Object.entries(desk.destinations).map(([id, name]) => {
    const destination = id as HotspotId;
    const hotspot = button('', () => openDestination(destination), 'desk-hotspot');
    hotspot.dataset.destination = id;
    hotspot.append(element('span', { text: name }));
    const [left, top, width, height] = desk.hotspots[stage as keyof typeof desk.hotspots][destination].map(value => value + '%');
    Object.assign(hotspot.style, { left, top, width, height });
    room.append(hotspot);
    return hotspot;
  });
  navigateHotspots(room, hotspots);
  const title = element('h1', { className: 'desk-title', text: 'Operations room' });
  title.tabIndex = -1;
  return element('section', { className: 'desk' }, title, room);
}
