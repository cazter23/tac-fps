// Action-mapped input. Gameplay asks about actions ('lean-left'), never raw keys; the
// bindings come from config/controls.js. Nothing touches the DOM until attach(target) is
// called (main.js does that), so this module imports fine in headless tests.
//
// The input interface the game reads (tests pass a scripted object with the same shape):
//   actionDown(action)    — held right now (or tapped since the last tick)
//   actionPressed(action) — went down since the last tick (edge; for toggles/semi-auto)
//   moveAxis()            — { x: strafe -1..1 (right +), z: forward -1..1 (forward +) }
//   endTick()             — the game calls this after every fixed tick

// Shared so every input implementation agrees on the move axis.
export function axisFromActions(actionDown) {
  const x = (actionDown('move-right') ? 1 : 0) - (actionDown('move-left') ? 1 : 0);
  const z = (actionDown('move-forward') ? 1 : 0) - (actionDown('move-back') ? 1 : 0);
  return { x, z };
}

export function createInput(initialBindings) {
  let bindings = initialBindings;
  const down = new Set();      // codes held: KeyboardEvent.code and 'Mouse0'..'Mouse2'
  const pressed = new Set();   // codes that went down since the last tick
  let lookX = 0;
  let lookY = 0;

  const press = (code) => {
    if (!input.enabled) return;
    if (!down.has(code)) pressed.add(code);
    down.add(code);
  };
  const release = (code) => down.delete(code);

  const onKeyDown = (e) => { if (!e.repeat) press(e.code); };
  const onKeyUp = (e) => release(e.code);
  const onMouseDown = (e) => press(`Mouse${e.button}`);
  const onMouseUp = (e) => release(`Mouse${e.button}`);
  const onMouseMove = (e) => {
    if (!input.enabled) return;
    lookX += e.movementX;
    lookY += e.movementY;
  };

  const actionDown = (action) => {
    const codes = bindings[action];
    return codes ? codes.some((code) => down.has(code) || pressed.has(code)) : false;
  };

  const input = {
    // main.js turns input off while the pointer isn't locked.
    enabled: true,
    actionDown,
    actionPressed(action) {
      const codes = bindings[action];
      return codes ? codes.some((code) => pressed.has(code)) : false;
    },
    moveAxis: () => axisFromActions(actionDown),
    endTick() {
      pressed.clear();
    },
    // Mouse movement since the last call, in raw pixels.
    consumeLook() {
      const look = { x: lookX, y: lookY };
      lookX = 0;
      lookY = 0;
      return look;
    },
    setBindings(next) {
      input.releaseAll();
      bindings = next;
    },
    releaseAll() {
      down.clear();
      pressed.clear();
      lookX = 0;
      lookY = 0;
    },
    attach(target, options) {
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
export const nullInput = {
  enabled: false,
  actionDown: () => false,
  actionPressed: () => false,
  moveAxis: () => ({ x: 0, z: 0 }),
  endTick() {},
};
