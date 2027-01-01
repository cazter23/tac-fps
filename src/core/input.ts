import type { InputAdapter, KeyBindings, Vec2, XZ } from '../types/common.ts';

export interface BrowserInput extends InputAdapter {
  consumeLook(): Vec2;
  setBindings(next: KeyBindings): void;
  releaseAll(): void;
  attach(target: EventTarget, options?: AddEventListenerOptions): void;
}

// Shared so every input implementation agrees on the move axis.
export function axisFromActions(actionDown: (action: string) => boolean): XZ {
  const x = (actionDown('move-right') ? 1 : 0) - (actionDown('move-left') ? 1 : 0);
  const z = (actionDown('move-forward') ? 1 : 0) - (actionDown('move-back') ? 1 : 0);
  return { x, z };
}

export function createInput(initialBindings: KeyBindings): BrowserInput {
  let bindings: KeyBindings = initialBindings;
  const down = new Set<string>();      // codes held: KeyboardEvent.code and 'Mouse0'..'Mouse2'
  const pressed = new Set<string>();   // codes that went down since the last tick
  let lookX = 0;
  let lookY = 0;

  const press = (code: string): void => {
    if (!input.enabled) return;
    if (!down.has(code)) pressed.add(code);
    down.add(code);
  };
  const release = (code: string): void => {
    down.delete(code);
  };

  const onKeyDown = (e: Event): void => {
    const ke = e as KeyboardEvent;
    if (!ke.repeat) press(ke.code);
  };
  const onKeyUp = (e: Event): void => {
    release((e as KeyboardEvent).code);
  };
  const onMouseDown = (e: Event): void => {
    press(`Mouse${(e as MouseEvent).button}`);
  };
  const onMouseUp = (e: Event): void => {
    release(`Mouse${(e as MouseEvent).button}`);
  };
  const onMouseMove = (e: Event): void => {
    if (!input.enabled) return;
    const me = e as MouseEvent;
    lookX += me.movementX;
    lookY += me.movementY;
  };

  const actionDown = (action: string): boolean => {
    const codes = bindings[action];
    return codes ? codes.some((code) => down.has(code) || pressed.has(code)) : false;
  };

  const input: BrowserInput = {
    // browser/missionSession.ts turns input off while the pointer isn't locked.
    enabled: true,
    actionDown,
    actionPressed(action: string): boolean {
      const codes = bindings[action];
      return codes ? codes.some((code) => pressed.has(code)) : false;
    },
    moveAxis: (): XZ => axisFromActions(actionDown),
    endTick(): void {
      pressed.clear();
    },
    // Mouse movement since the last call, in raw pixels.
    consumeLook(): Vec2 {
      const look = { x: lookX, y: lookY };
      lookX = 0;
      lookY = 0;
      return look;
    },
    setBindings(next: KeyBindings): void {
      input.releaseAll();
      bindings = next;
    },
    releaseAll(): void {
      down.clear();
      pressed.clear();
      lookX = 0;
      lookY = 0;
    },
    attach(target: EventTarget, options?: AddEventListenerOptions): void {
      target.addEventListener('keydown', onKeyDown, options);
      target.addEventListener('keyup', onKeyUp, options);
      target.addEventListener('mousedown', onMouseDown, options);
      target.addEventListener('mouseup', onMouseUp, options);
      target.addEventListener('mousemove', onMouseMove, options);
      target.addEventListener('blur', () => input.releaseAll(), options);
    },
  };
  return input;
}

// Input that never presses anything (headless default).
export const nullInput: InputAdapter = {
  enabled: false,
  actionDown: () => false,
  actionPressed: () => false,
  moveAxis: () => ({ x: 0, z: 0 }),
  endTick() {},
};
