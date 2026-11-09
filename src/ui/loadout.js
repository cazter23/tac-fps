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

export function createLoadoutScreen(mission, loadout, state, { outcomes, onBack, onBuy, onDeploy }) {
  const form = element('form');
  const owned = new Set(state.unlockedGear);
  const restricted = new Set(mission.restrictedGear);
  const primary = weaponSelect('Primary weapon', 'primary', loadout.primary, owned, restricted);
  const secondary = weaponSelect('Secondary weapon', 'secondary', loadout.secondary, owned, restricted);
  const gearRows = [];
  const usage = new Map();

  const outcome = element('select');
  for (const [value, { label }] of Object.entries(outcomes)) {
    const option = element('option', { text: label });
    option.value = value;
    outcome.append(option);
  }
  const simulation = element('fieldset', { className: 'panel preview-simulation' },
    element('legend', { text: 'Simulated deployment' }),
    element('label', { className: 'weapon-field' }, 'Preview outcome', outcome),
  );

  const counter = element('p', { className: 'muted' });
  counter.setAttribute('aria-live', 'polite');
  const gadgets = element('fieldset', { className: 'panel' }, element('legend', { text: 'Gadgets' }), counter);
  const purchaseStatus = element('p', { className: 'muted' });
  purchaseStatus.setAttribute('role', 'status');
  gadgets.append(purchaseStatus);

  for (const [id, gadget] of Object.entries(progression.gear)) {
    const input = element('input');
    input.type = 'checkbox';
    input.value = id;
    input.checked = loadout.gadgets.includes(id);
    const note = element('span', { className: 'muted' });
    const label = element('label', { className: 'gadget-option' }, input,
      catalogDetails(gadget.name + ' · ' + gadget.loadoutCost + ' pts', gadget.description, ''), note,
    );
    const purchase = button('', () => {
      try {
        const next = onBuy(id);
        if (!next) {
          purchaseStatus.textContent = 'This purchase is unavailable.';
          return;
        }
        state = next;
        purchaseStatus.textContent = gadget.name + ' purchased. Available credits · ' + state.currency;
        updateValidation();
        if (purchase.hidden || purchase.disabled) input.focus();
      } catch {
        purchaseStatus.textContent = 'Could not save the purchase. Try again.';
      }
    }, 'button secondary');
    gadgets.append(element('div', { className: 'gear-row' }, label, purchase));
    gearRows.push({ id, gadget, input, label, note, purchase });

    if (gadget.kind === 'consumable') {
      const used = element('input');
      used.type = 'checkbox';
      const field = element('label', {}, used, ' Use ' + gadget.name);
      usage.set(id, { input: used, field });
      simulation.append(field);
    }
  }

  function refreshGear() {
    for (const { id, gadget, input, label, note, purchase } of gearRows) {
      const owned = state.unlockedGear.includes(id);
      const stock = state.consumableStock[id] ?? 0;
      const consumable = gadget.kind === 'consumable';
      const prohibited = restricted.has(id);
      const lost = state.lostExotics.includes(id);
      const tierMet = state.tierUnlocked >= gadget.tier;
      const trustMet = !gadget.faction || state.factionTrust[gadget.faction] >= gadget.minimumTrust;
      const available = owned && !prohibited && (!consumable || stock > 0);
      const canRestock = owned && consumable;
      const price = canRestock ? gadget.restockCost : gadget.cost;

      const notes = [];
      if (lost) notes.push('Permanently lost');
      else if (owned && consumable) notes.push('In stock · ' + stock);
      else if (!owned && gadget.operationRequirements) notes.push(unlockNote(state, gadget));
      else if (!owned && !tierMet) notes.push('Requires tier ' + gadget.tier);
      if (!trustMet && !owned && !lost) notes.push('Requires ' + gadget.minimumTrust + ' ' + gadget.faction + ' trust');
      if (prohibited) notes.push('Prohibited on this operation');
      note.textContent = notes.join(' · ');
      input.disabled = !available && !input.checked;
      label.classList.toggle('unavailable', !available);
      purchase.hidden = lost || prohibited || (owned && !canRestock);
      purchase.disabled = state.currency < price || (!canRestock && (!tierMet || !trustMet));
      purchase.textContent = (canRestock ? 'Restock' : 'Buy') + ' ' + gadget.name + ' · ' + price + ' credits';

      const use = usage.get(id);
      if (use) {
        use.field.hidden = !input.checked || outcome.value !== 'success';
        if (use.field.hidden) use.input.checked = false;
      }
    }
  }

  const submit = element('button', { className: 'button', text: 'Deploy' });
  submit.type = 'submit';
  const issues = element('ul', { className: 'loadout-issues' });
  issues.id = 'loadout-issues';
  issues.setAttribute('aria-live', 'polite');
  submit.setAttribute('aria-describedby', issues.id);

  function currentLoadout() {
    return {
      primary: primary.select.value, secondary: secondary.select.value,
      gadgets: gearRows.filter(({ input }) => input.checked).map(({ id }) => id),
    };
  }

  function updateValidation(selection = currentLoadout()) {
    refreshGear();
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
  ), simulation, issues, actions(button('Back to briefing', onBack, 'button secondary'), submit));
  form.addEventListener('change', () => updateValidation());
  form.addEventListener('submit', event => {
    event.preventDefault();
    const selection = currentLoadout();
    if (!updateValidation(selection)) return;
    const consumablesUsed = Object.fromEntries([...usage].filter(([, use]) => use.input.checked).map(([id]) => [id, 1]));
    onDeploy(selection, { outcome: outcome.value, consumablesUsed });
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
