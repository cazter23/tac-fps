import type { KeyBindings } from '../types/index.ts';

// Key bindings: action -> list of input codes. Gameplay reads actions, never raw keys.
// Keyboard codes are KeyboardEvent.code; mouse buttons are 'Mouse0' (left), 'Mouse1', 'Mouse2'.
// Controls are locked in DESIGN.md; change them there first.
export const controls = {
  'move-forward': ['KeyW'],
  'move-back':    ['KeyS'],
  'move-left':    ['KeyA'],
  'move-right':   ['KeyD'],
  'fire':         ['Mouse0'],
  'reload':       ['KeyR'],
  'switch-weapon': ['KeyV'], // Digit1 through Digit4 are reserved for gadget quick-use.
  'fire-mode':    ['KeyB'],  // fire selector: semi ↔ auto
  'slow-walk':    ['ShiftLeft', 'ShiftRight'],
  'lean-left':    ['KeyQ'],
  'lean-right':   ['KeyE'],
  'interact':     ['KeyF'],
  'kick':         ['KeyX'],  // PROVISIONAL (M2): DESIGN.md hasn't decided hold-F vs a dedicated key
  'crouch':       ['KeyC'],
  'vault':        ['Space'],
} satisfies KeyBindings;
