import { loadoutConfig } from '../config/loadout.js';
import { progression } from '../config/progression.js';
import { weapons } from '../config/weapons.js';
import { validateLoadout } from '../progression/loadoutRules.js';
import { unmetOperationRequirements } from '../progression/unlocks.js';
import { actions, button, details, element, screen } from './dom.js';

function weaponSelect(label, slot, selected, owned, restricted) {
  const select = element('select');
  const placeholder = element('option', { text: 'Choose a weapon' });
  placeholder.value = '';
  placeholder.disabled = true;
  select.append(placeholder);

  for (const [id, weapon] of Object.entries(loadoutConfig.weapons)) {
    if (weapon.slot !== slot) continue;
    const lock = owned.has(id) ? '' : ' · Requires starter gear ownership';
    const restriction = restricted.has(id) ? ' · Prohibited on this operation' : '';
    const option = element('option', { text: `${weapons[id].name} · ${weapon.loadoutCost} pts${lock}${restriction}` });
    option.value = id;
    option.disabled = Boolean(lock || restriction);
    select.append(option);
  }

  select.value = selected;
  if (select.selectedIndex < 0) select.value = '';
  return { select, field: element('label', { className: 'weapon-field' }, label, select) };
}

function unlockNote(state, entry) {
  const requirements = unmetOperationRequirements(state, entry);
  return requirements.length ? requirements.join(' · ') : 'Awarded at debrief';
}

function catalogDetails(name, description, note) {
  return element('span', {}, element('strong', { text: name }),
    element('span', { className: 'muted', text: description }),
    note ? element('span', { className: 'muted', text: note }) : '',
  );
}

export function createLoadoutScreen(mission, loadout, state, onBack, onContinue) {
  const form = element('form');
  const owned = new Set(state.unlockedGear);
  const restricted = new Set(mission.restrictedGear);
  const primary = weaponSelect('Primary weapon', 'primary', loadout.primary, owned, restricted);
  const secondary = weaponSelect('Secondary weapon', 'secondary', loadout.secondary, owned, restricted);
  let selectedGadgets = [...loadout.gadgets];

  const counter = element('p', { className: 'muted' });
  counter.setAttribute('aria-live', 'polite');
  const gadgets = element('fieldset', { className: 'panel' }, element('legend', { text: 'Gadgets' }), counter);
  const gadgetIds = new Set([...Object.keys(progression.gear), ...selectedGadgets]);
  for (const id of gadgetIds) {
    const gadget = Object.hasOwn(progression.gear, id) ? progression.gear[id] : null;
    const notes = [];
    if (!gadget) notes.push('Remove this unavailable gadget');
    else if (!owned.has(id)) notes.push(unlockNote(state, gadget));
    if (restricted.has(id)) notes.push('Prohibited on this operation');

    const input = element('input');
    input.type = 'checkbox';
    input.value = id;
    input.checked = selectedGadgets.includes(id);
    input.disabled = notes.length > 0 && !input.checked;
    input.addEventListener('change', () => {
      selectedGadgets = input.checked ? [...selectedGadgets, id] : selectedGadgets.filter(selected => selected !== id);
      input.disabled = notes.length > 0 && !input.checked;
    });
    const name = gadget ? `${gadget.name} · ${gadget.loadoutCost} pts` : id;
    gadgets.append(element('label', { className: notes.length ? 'gadget-option unavailable' : 'gadget-option' },
      input, catalogDetails(name, gadget?.description, notes.join(' · ')),
    ));
  }

  const submit = element('button', { className: 'button', text: 'Deploy' });
  submit.type = 'submit';
  const issues = element('ul', { className: 'loadout-issues' });
  issues.id = 'loadout-issues';
  issues.setAttribute('aria-live', 'polite');
  submit.setAttribute('aria-describedby', issues.id);

  function currentLoadout() {
    return { primary: primary.select.value, secondary: secondary.select.value, gadgets: selectedGadgets };
  }

  function updateValidation(selection = currentLoadout()) {
    const { errors, cost, budget, gadgetsUsed, gadgetSlots } = validateLoadout(selection, state, mission);
    counter.textContent = `${gadgetsUsed} / ${gadgetSlots ?? '—'} gadget slots · ${cost} / ${budget ?? '—'} equipment points`;
    issues.replaceChildren(...errors.map(text => element('li', { text })));
    submit.disabled = errors.length > 0;
    return !submit.disabled;
  }

  form.append(element('div', { className: 'briefing-layout' },
    element('fieldset', { className: 'panel' },
      element('legend', { text: 'Weapons' }), primary.field, secondary.field),
    gadgets,
  ), issues, actions(button('Back to briefing', onBack, 'button secondary'), submit));
  form.addEventListener('change', () => updateValidation());
  form.addEventListener('submit', event => {
    event.preventDefault();
    const selection = currentLoadout();
    if (updateValidation(selection)) onContinue(selection);
  });
  updateValidation();

  const perks = element('section', { className: 'panel' }, element('h2', { text: 'Perks' }),
    element('ul', { className: 'loadout-perks' }, ...Object.entries(progression.perks).map(([id, perk]) => {
      const unlocked = state.unlockedPerks.includes(id);
      return element('li', { className: unlocked ? '' : 'unavailable' },
        catalogDetails(perk.name, perk.description, unlocked ? 'Unlocked' : unlockNote(state, perk)),
      );
    })),
  );
  return screen(`Equipment / ${mission.id}`, 'Configure loadout', 'Choose the equipment to carry into the operation.',
    details([['Operation', mission.name]]), form, perks,
  );
}
