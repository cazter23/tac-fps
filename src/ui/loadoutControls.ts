import { loadoutConfig } from '../config/loadout.ts';
import { progression } from '../config/progression.ts';
import { weapons } from '../config/weapons.ts';
import type { OperationEntry } from '../progression/unlocks.ts';
import { unmetOperationRequirements } from '../progression/unlocks.ts';
import type {
  GearDef,
  MissionOutcome,
  OperationRequirements,
  ProgressionState,
  WeaponDef,
} from '../types/index.ts';
import { button, element } from './dom.ts';

export interface GearRow {
  id: string;
  gadget: GearDef;
  add: HTMLButtonElement;
  remove: HTMLButtonElement;
  quantity: HTMLSpanElement;
  label: HTMLDivElement;
  note: HTMLSpanElement;
  purchase: HTMLButtonElement;
}

export interface GearRowHandlers {
  onQuantityChange: (amount: number) => void;
  onPurchase: (context: { add: HTMLButtonElement; purchase: HTMLButtonElement }) => void;
}

export interface GearRowRefresh {
  state: ProgressionState;
  restricted: ReadonlySet<string>;
  quantities: ReadonlyMap<string, number>;
  gadgetsUsed: number;
  gadgetSlots: number | undefined;
  usage?: { input: HTMLInputElement; field: HTMLLabelElement };
  outcomeValue: string;
}

export interface SimulationFieldset {
  fieldset: HTMLFieldSetElement;
  outcome: HTMLSelectElement;
  usage: Map<string, { input: HTMLInputElement; field: HTMLLabelElement }>;
}

export function unlockNote(
  state: ProgressionState,
  entry: { tier: number; operationRequirements?: OperationRequirements },
): string {
  const requirements = unmetOperationRequirements(state, entry as OperationEntry);
  return requirements.length ? requirements.join(' · ') : 'Awarded at debrief';
}

export function catalogDetails(name: string, description: string, note: string): HTMLElement {
  return element('span', {}, element('strong', { text: name }),
    element('span', { className: 'muted', text: description }),
    note ? element('span', { className: 'muted', text: note }) : '',
  );
}

export function createWeaponSelect(
  label: string,
  slot: 'primary' | 'secondary',
  selected: string,
  owned: Set<string>,
  restricted: Set<string>,
): { select: HTMLSelectElement; field: HTMLLabelElement } {
  const select = element('select');
  const placeholder = element('option', { text: 'Choose a weapon' });
  placeholder.value = '';
  placeholder.disabled = true;
  select.append(placeholder);

  for (const [id, weapon] of Object.entries(loadoutConfig.weapons)) {
    if (weapon.slot !== slot) continue;
    const lock = owned.has(id) ? '' : ' · Requires starter gear ownership';
    const restriction = restricted.has(id) ? ' · Prohibited on this operation' : '';
    const weaponName = (weapons as Record<string, WeaponDef>)[id].name;
    const option = element('option', { text: `${weaponName} · ${weapon.loadoutCost} pts${lock}${restriction}` });
    option.value = id;
    option.disabled = Boolean(lock || restriction);
    select.append(option);
  }

  select.value = selected;
  if (select.selectedIndex < 0) select.value = '';
  return { select, field: element('label', { className: 'weapon-field' }, label, select) };
}

export function createGearRow(
  id: string,
  gadget: GearDef,
  handlers: GearRowHandlers,
): { row: HTMLDivElement; gearRow: GearRow } {
  const remove = button('−', () => handlers.onQuantityChange(-1), 'button secondary');
  remove.setAttribute('aria-label', 'Remove ' + gadget.name);
  const add = button('+', () => handlers.onQuantityChange(1), 'button secondary');
  add.setAttribute('aria-label', 'Add ' + gadget.name);
  const quantity = element('span');
  const note = element('span', { className: 'muted' });
  const label = element('div', { className: 'gadget-option' },
    catalogDetails(gadget.name + ' · ' + gadget.loadoutCost + ' pts each', gadget.description, ''), note,
    element('div', { className: 'gadget-quantity' }, remove, quantity, add),
  );
  const purchase = button('', () => handlers.onPurchase({ add, purchase }), 'button secondary');
  const row = element('div', { className: 'gear-row' }, label, purchase);
  return { row, gearRow: { id, gadget, add, remove, quantity, label, note, purchase } };
}

export function refreshGearRow(gearRow: GearRow, context: GearRowRefresh): void {
  const { id, gadget, add, remove, quantity, label, note, purchase } = gearRow;
  const { state, restricted, quantities, gadgetsUsed, gadgetSlots, usage, outcomeValue } = context;
  const owned = state.unlockedGear.includes(id);
  const stock = state.consumableStock[id] ?? 0;
  const consumable = gadget.kind === 'consumable';
  const prohibited = restricted.has(id);
  const lost = state.lostExotics.includes(id);
  const tierMet = state.tierUnlocked >= gadget.tier;
  const trustMet = !gadget.faction || state.factionTrust[gadget.faction] >= gadget.minimumTrust!;
  const available = owned && !prohibited && (!consumable || stock > 0);
  const count = quantities.get(id) ?? 0;
  const canRestock = owned && consumable;
  const price = canRestock ? gadget.restockCost! : gadget.cost;

  const notes: string[] = [];
  if (lost) notes.push('Permanently lost');
  else if (owned && consumable) notes.push('In stock · ' + stock);
  else if (!owned && gadget.operationRequirements) notes.push(unlockNote(state, gadget));
  else if (!owned && !tierMet) notes.push('Requires tier ' + gadget.tier);
  if (!trustMet && !owned && !lost) notes.push('Requires ' + gadget.minimumTrust + ' ' + gadget.faction + ' trust');
  if (prohibited) notes.push('Prohibited on this operation');
  note.textContent = notes.join(' · ');
  quantity.textContent = String(count);
  remove.disabled = count === 0;
  add.disabled = !available || !(gadgetsUsed < (gadgetSlots ?? 0)) || count >= (consumable ? stock : 1);
  label.classList.toggle('unavailable', !available);
  purchase.hidden = lost || prohibited || (owned && !canRestock);
  purchase.disabled = state.currency < price || (!canRestock && (!tierMet || !trustMet));
  purchase.textContent = (canRestock ? 'Restock' : 'Buy') + ' ' + gadget.name + ' · ' + price + ' credits';

  if (usage) {
    usage.field.hidden = count === 0 || outcomeValue !== 'success';
    usage.input.disabled = usage.field.hidden;
    usage.input.max = String(count);
    usage.input.value = String(usage.field.hidden ? 0 : Math.min(count, Math.max(0, Math.trunc(usage.input.valueAsNumber || 0))));
  }
}

export function createSimulationFieldset(
  outcomes?: Record<MissionOutcome, { label: string }>,
): SimulationFieldset {
  const outcome = element('select');
  for (const [value, { label }] of Object.entries(outcomes ?? {})) {
    const option = element('option', { text: label });
    option.value = value;
    outcome.append(option);
  }
  const fieldset = element('fieldset', { className: 'panel preview-simulation' },
    element('legend', { text: 'Simulated deployment' }),
    element('label', { className: 'weapon-field' }, 'Preview outcome', outcome),
  );
  const usage = new Map<string, { input: HTMLInputElement; field: HTMLLabelElement }>();
  for (const [id, gadget] of Object.entries(progression.gear) as [string, GearDef][]) {
    if (outcomes && gadget.kind === 'consumable') {
      const used = element('input');
      used.type = 'number';
      used.min = '0';
      used.value = '0';
      const field = element('label', {}, 'Units used · ' + gadget.name + ' ', used);
      usage.set(id, { input: used, field });
      fieldset.append(field);
    }
  }
  return { fieldset, outcome, usage };
}

export function createPerksSection(state: ProgressionState): HTMLElement {
  return element('section', { className: 'panel' }, element('h2', { text: 'Perks' }),
    element('ul', { className: 'loadout-perks' }, ...Object.entries(progression.perks).map(([id, perk]) => {
      const unlocked = state.unlockedPerks.includes(id);
      return element('li', { className: unlocked ? '' : 'unavailable' },
        catalogDetails(perk.name, perk.description, unlocked ? 'Unlocked' : unlockNote(state, perk)),
      );
    })),
  );
}
