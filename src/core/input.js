// Action-mapped input. Gameplay asks about actions ('lean-left'), never raw keys; the
// bindings come from config/controls.js. Nothing touches the DOM until attach(target) is
// called (main.js does that), so this module imports fine in headless tests.
export function createInput(bindings) {
  const down = new Set();     // KeyboardEvent.code values and 'Mouse0'..'Mouse2'
  let lookX = 0;
  let lookY = 0;

  const onKeyDown = (e) => down.add(e.code);
  const onKeyUp = (e) => down.delete(e.code);
  const onMouseDown = (e) => down.add(`Mouse${e.button}`);
  const onMouseUp = (e) => down.delete(`Mouse${e.button}`);
  const onMouseMove = (e) => { lookX += e.movementX; lookY += e.movementY; };
  const onBlur = () => down.clear();

  return {
    actionDown(action) {
      const codes = bindings[action];
      return codes ? codes.some((code) => down.has(code)) : false;
    },
    // { x: strafe -1..1 (right +), z: forward -1..1 (forward +) }
    moveAxis() {
      const x = (this.actionDown('move-right') ? 1 : 0) - (this.actionDown('move-left') ? 1 : 0);
      const z = (this.actionDown('move-forward') ? 1 : 0) - (this.actionDown('move-back') ? 1 : 0);
      return { x, z };
    },
    // Mouse movement since the last call, in raw pixels.
    consumeLook() {
      const look = { x: lookX, y: lookY };
      lookX = 0;
      lookY = 0;
      return look;
    },
    attach(target) {
      target.addEventListener('keydown', onKeyDown);
      target.addEventListener('keyup', onKeyUp);
      target.addEventListener('mousedown', onMouseDown);
      target.addEventListener('mouseup', onMouseUp);
      target.addEventListener('mousemove', onMouseMove);
      target.addEventListener('blur', onBlur);
    },
  };
}
