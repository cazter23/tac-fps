import { settingsConfig } from '../config/settings.js';
import { createProfile } from '../progression/profile.js';
import { findBindingConflicts, isInputCode, resolveBindings } from '../settings/bindings.js';
import { createSettings } from '../settings/settings.js';
import { button, element, screen } from './dom.js';
import { createProfileSettings } from './profileSettings.js';

const secondary = 'button secondary';

function statusLine(className = 'settings-message') {
  const status = element('p', { className });
  status.setAttribute('role', 'status');
  return status;
}

function slider(name, label, format, snapshot, save) {
  const input = element('input');
  input.type = 'range';
  const { min, max, step } = settingsConfig.sliders[name];
  Object.assign(input, { min, max, step, value: snapshot[name] });
  const value = element('output', { text: format(Number(input.value)) });

  input.addEventListener('input', () => { value.textContent = format(Number(input.value)); });
  input.addEventListener('change', () => {
    input.value = save({ [name]: Number(input.value) })[name];
    value.textContent = format(Number(input.value));
  });
  return element('label', { className: 'settings-field' },
    element('span', { text: label }), input, value);
}

function modeSelect(name, label, snapshot, save) {
  const select = element('select', {},
    element('option', { text: 'Hold' }), element('option', { text: 'Toggle' }));
  for (const option of select.options) option.value = option.textContent.toLowerCase();
  select.value = snapshot[name];
  select.addEventListener('change', () => { select.value = save({ [name]: select.value })[name]; });
  return element('label', { className: 'settings-field' }, element('span', { text: label }), select);
}

function preferencesPanel(settings) {
  const snapshot = settings.getSettings();
  const status = statusLine();
  const invert = element('input');
  invert.type = 'checkbox';
  invert.checked = snapshot.invertY;
  invert.addEventListener('change', () => { invert.checked = save({ invertY: invert.checked }).invertY; });

  function save(patch) {
    try {
      const updated = settings.updateSettings(patch);
      status.textContent = '';
      return updated;
    } catch {
      status.textContent = 'Could not save preferences. Try again.';
      return settings.getSettings();
    }
  }

  return element('section', { className: 'panel settings-panel' },
    element('h2', { text: 'Preferences' }),
    slider('mouseSensitivity', 'Mouse sensitivity', value => value.toFixed(4), snapshot, save),
    slider('fov', 'Field of view', value => `${value}°`, snapshot, save),
    slider('volume', 'Master volume', value => `${Math.round(value * 100)}%`, snapshot, save),
    slider('effectsVolume', 'Effects volume', value => `${Math.round(value * 100)}%`, snapshot, save),
    slider('ambienceVolume', 'Ambience volume', value => `${Math.round(value * 100)}%`, snapshot, save),
    element('label', { className: 'settings-check' }, invert, 'Invert mouse Y'),
    modeSelect('leanMode', 'Lean', snapshot, save),
    modeSelect('crouchMode', 'Crouch', snapshot, save),
    status);
}

function actionLabel(action) {
  const label = action.replaceAll('-', ' ');
  return label[0].toUpperCase() + label.slice(1);
}

function bindingPanel(settings) {
  const list = element('ul');
  const resetStatus = statusLine('muted');

  function render(focusAction, focusSlot) {
    const bindings = resolveBindings(settings.getSettings().keybindings);
    let focusButton;
    list.replaceChildren(...Object.entries(bindings).map(([action, codes]) => {
      const label = actionLabel(action);
      const status = statusLine();
      function saveBindings(overrides, slot) {
        try {
          settings.updateSettings({ keybindings: overrides });
        } catch {
          status.textContent = 'Could not save the binding. Try again.';
          return;
        }
        render(action, slot);
      }

      const slotCount = Math.max(codes.length, settingsConfig.visibleBindingSlots);
      const buttons = Array.from({ length: slotCount }, (_, slot) => {
        const code = codes[slot] ?? 'Unbound';
        let capturing = false;
        const control = button(code, event => {
          if (capturing && event.detail) {
            assign(`Mouse${event.button}`);
            return;
          }
          capturing = true;
          control.textContent = 'Listening…';
          status.textContent = '';
          resetStatus.textContent = '';
          control.focus();
        }, secondary);
        control.setAttribute('aria-label', `${label} binding ${slot + 1}, ${code}`);
        if (action === focusAction && slot === focusSlot) focusButton = control;

        function cancel() {
          capturing = false;
          control.textContent = code;
          status.textContent = '';
        }

        function assign(inputCode) {
          if (!isInputCode(inputCode)) {
            status.textContent = 'That input could not be used. Try another.';
            return;
          }
          const { keybindings } = settings.getSettings();
          const nextCodes = resolveBindings(keybindings)[action];
          if (nextCodes.some((current, index) => current === inputCode && index !== slot)) {
            status.textContent = `${inputCode} is already assigned to ${label}.`;
            return;
          }
          nextCodes[Math.min(slot, nextCodes.length)] = inputCode;
          const overrides = { ...keybindings, [action]: nextCodes };
          const conflict = findBindingConflicts(resolveBindings(overrides))
            .find(entry => entry.code === inputCode);
          if (conflict) {
            const other = conflict.actions.find(owner => owner !== action);
            status.textContent = `${inputCode} is already assigned to ${actionLabel(other)}.`;
            return;
          }
          saveBindings(overrides, Math.min(slot, nextCodes.length - 1));
        }

        control.addEventListener('blur', cancel);
        control.addEventListener('keydown', event => {
          if (!capturing) return;
          if (event.code === 'Tab') {
            cancel();
            return;
          }
          event.preventDefault();
          if (event.code === 'Escape') cancel();
          else if (!event.repeat) assign(event.code);
        });
        control.addEventListener('mousedown', event => {
          if (capturing && event.button !== 0) event.preventDefault();
        });
        control.addEventListener('contextmenu', event => {
          if (capturing) event.preventDefault();
        });
        control.addEventListener('auxclick', event => {
          if (!capturing) return;
          event.preventDefault();
          assign(`Mouse${event.button}`);
        });
        if (codes[slot] === undefined) return control;
        const remove = button('Remove', () => {
          const { keybindings } = settings.getSettings();
          const nextCodes = resolveBindings(keybindings)[action];
          nextCodes.splice(slot, 1);
          const lastSlot = Math.max(nextCodes.length, settingsConfig.visibleBindingSlots) - 1;
          saveBindings({ ...keybindings, [action]: nextCodes }, Math.min(slot, lastSlot));
        }, secondary);
        remove.setAttribute('aria-label', `Remove ${label} binding ${slot + 1}, ${code}`);
        return element('span', { className: 'binding-slot' }, control, remove);
      });
      return element('li', { className: 'binding-item' },
        element('strong', { text: label }), element('div', { className: 'actions' }, ...buttons), status);
    }));
    focusButton?.focus();
  }

  const reset = button('Reset bindings', () => {
    try {
      settings.resetBindings();
      render();
      resetStatus.textContent = 'Default bindings restored.';
    } catch {
      resetStatus.textContent = 'Could not reset bindings. Try again.';
    }
  }, secondary);

  render();
  return element('section', { className: 'panel settings-panel' },
    element('h2', { text: 'Keybindings' }),
    element('p', {
      className: 'muted binding-help',
      text: 'Select a binding, then press a key or click that button with the mouse button you want. Use Remove to clear a binding. Press Escape to cancel.',
    }),
    list, reset, resetStatus);
}

export function mountSettings(root, { settings = createSettings(), profile = createProfile() } = {}) {
  root.replaceChildren(screen('Configuration', 'Settings', 'Changes save in this browser.',
    element('div', { className: 'settings-grid' }, preferencesPanel(settings), bindingPanel(settings)),
    profile ? createProfileSettings(profile) : '',
  ));
}
