import { progression } from '../config/progression.js';
import { weapons } from '../config/weapons.js';
import { actions, button, details, element, screen } from './dom.js';

function weaponSelect(label, id, unlockedGear) {
  const select = element('select');
  const weapon = weapons[id];
  const owned = weapon && unlockedGear.includes(id);
  const option = element('option', { text: owned ? weapon.name : 'Unavailable' });
  option.value = owned ? id : '';
  select.append(option);
  select.disabled = !owned;
  return { select, field: element('label', { className: 'weapon-field' }, label, select) };
}

export function createLoadoutScreen(mission, loadout, state, onBack, onContinue) {
  const form = element('form');
  // The supplied loadout identifies the primary and secondary slots. The current
  // weapon catalog has one definition for each and does not declare slot metadata.
  const primary = weaponSelect('Primary weapon', loadout.primary, state.unlockedGear);
  const secondary = weaponSelect('Secondary weapon', loadout.secondary, state.unlockedGear);
  const limit = progression.gadgetSlots[mission.difficulty] ?? 0;
  const gadgetIds = Object.keys(progression.gear).filter(id =>
    state.unlockedGear.includes(id) && progression.gear[id].tier <= state.tierUnlocked);
  const preselected = gadgetIds.filter(id => loadout.gadgets.includes(id)).slice(0, limit);
  const counter = element('p', { className: 'muted' });
  counter.setAttribute('aria-live', 'polite');
  const gadgets = element('fieldset', { className: 'panel' }, element('legend', { text: 'Gadgets' }), counter);
  const checkboxes = gadgetIds.map(id => {
    const gadget = progression.gear[id];
    const input = element('input');
    input.type = 'checkbox';
    input.value = id;
    input.checked = preselected.includes(id);
    gadgets.append(element('label', { className: 'gadget-option' }, input,
      element('span', {}, element('strong', { text: gadget.name }),
        element('span', { className: 'muted', text: gadget.description }),
      ),
    ));
    return input;
  });
  if (!checkboxes.length) gadgets.append(element('p', { text: 'No gadgets unlocked.' }));

  function updateGadgets() {
    const count = checkboxes.filter(input => input.checked).length;
    counter.textContent = `${count} / ${limit} slots used`;
    for (const input of checkboxes) input.disabled = !input.checked && count >= limit;
  }

  const submit = element('button', { className: 'button', text: 'Confirm loadout' });
  submit.type = 'submit';
  submit.disabled = !primary.select.value || !secondary.select.value;
  form.append(element('div', { className: 'briefing-layout' },
    element('fieldset', { className: 'panel' },
      element('legend', { text: 'Weapons' }), primary.field, secondary.field),
    gadgets,
  ), actions(button('Back to briefing', onBack, 'button secondary'), submit));
  form.addEventListener('change', updateGadgets);
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (submit.disabled) return;
    onContinue({
      primary: primary.select.value,
      secondary: secondary.select.value,
      gadgets: checkboxes.filter(input => input.checked).map(input => input.value),
    });
  });
  updateGadgets();

  const equippedPerks = state.unlockedPerks.map(id =>
    Object.hasOwn(progression.perks, id) ? progression.perks[id].name : id);
  return screen(`Equipment / ${mission.id}`, 'Configure loadout', 'Choose the equipment to carry into the operation.',
    details([['Operation', mission.name], ['Unlocked perks', equippedPerks.join(', ') || 'None']]),
    form,
  );
}
