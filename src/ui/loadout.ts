import { loadoutConfig } from '../config/loadout.ts';
import { progression } from '../config/progression.ts';
import { weapons } from '../config/weapons.ts';
import { countGadgets, validateLoadout } from '../progression/loadoutRules.ts';
import type { OperationEntry } from '../progression/unlocks.ts';
import { unmetOperationRequirements } from '../progression/unlocks.ts';
import type {
  FactionId,
  Loadout,
  MissionData,
  MissionOutcome,
  OperationRequirements,
  ProgressionState,
  WeaponDef,
} from '../types/index.ts';
import { actions, button, details, element, screen } from './dom.ts';

interface GearDef {
  name: string;
  description: string;
  cost: number;
  tier: number;
  loadoutCost: number;
  kind: 'consumable' | 'permanent' | 'exotic';
  restockCost?: number;
  operationRequirements?: OperationRequirements;
  faction?: FactionId;
  minimumTrust?: number;
}

interface GearRow {
  id: string;
  gadget: GearDef;
  add: HTMLButtonElement;
  remove: HTMLButtonElement;
  quantity: HTMLSpanElement;
  label: HTMLDivElement;
  note: HTMLSpanElement;
  purchase: HTMLButtonElement;
}

export interface MissionSimulation {
  outcome: MissionOutcome;
  consumablesUsed: Record<string, number>;
}

export interface LoadoutDeployment extends MissionSimulation {
  insertionId: string;
}

export interface LoadoutScreenOptions {
  outcomes?: Record<MissionOutcome, { label: string }>;
  onBack: () => void;
  onBuy: (id: string) => ProgressionState | null;
  onDeploy?: (selection: Loadout, deployment: LoadoutDeployment) => void;
  onSave?: (selection: Loadout) => void;
}

function weaponSelect(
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

function unlockNote(
  state: ProgressionState,
  entry: { tier: number; operationRequirements?: OperationRequirements },
): string {
  const requirements = unmetOperationRequirements(state, entry as OperationEntry);
  return requirements.length ? requirements.join(' · ') : 'Awarded at debrief';
}

function catalogDetails(name: string, description: string, note: string): HTMLElement {
  return element('span', {}, element('strong', { text: name }),
    element('span', { className: 'muted', text: description }),
    note ? element('span', { className: 'muted', text: note }) : '',
  );
}

export function createLoadoutScreen(
  mission: MissionData | null,
  loadout: Loadout,
  state: ProgressionState,
  { outcomes, onBack, onBuy, onDeploy, onSave }: LoadoutScreenOptions,
): HTMLElement {
  const limits = mission ?? { difficulty: state.tierUnlocked };
  const form = element('form');
  const owned = new Set(state.unlockedGear);
  const restricted = new Set(mission?.restrictedGear);
  const primary = weaponSelect('Primary weapon', 'primary', loadout.primary, owned, restricted);
  const secondary = weaponSelect('Secondary weapon', 'secondary', loadout.secondary, owned, restricted);
  const gearRows: GearRow[] = [];
  const quantities = countGadgets(loadout.gadgets);
  const usage = new Map<string, { input: HTMLInputElement; field: HTMLLabelElement }>();

  const outcome = element('select');
  for (const [value, { label }] of Object.entries(outcomes ?? {})) {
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

  for (const [id, gadget] of Object.entries(progression.gear) as [string, GearDef][]) {
    function changeQuantity(amount: number): void {
      quantities.set(id, (quantities.get(id) ?? 0) + amount);
      updateValidation();
    }
    const remove = button('−', () => changeQuantity(-1), 'button secondary');
    remove.setAttribute('aria-label', 'Remove ' + gadget.name);
    const add = button('+', () => changeQuantity(1), 'button secondary');
    add.setAttribute('aria-label', 'Add ' + gadget.name);
    const quantity = element('span');
    const note = element('span', { className: 'muted' });
    const label = element('div', { className: 'gadget-option' },
      catalogDetails(gadget.name + ' · ' + gadget.loadoutCost + ' pts each', gadget.description, ''), note,
      element('div', { className: 'gadget-quantity' }, remove, quantity, add),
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
        if ((purchase.hidden || purchase.disabled) && !add.disabled) add.focus();
      } catch {
        purchaseStatus.textContent = 'Could not save the purchase. Try again.';
      }
    }, 'button secondary');
    gadgets.append(element('div', { className: 'gear-row' }, label, purchase));
    gearRows.push({ id, gadget, add, remove, quantity, label, note, purchase });

    if (outcomes && gadget.kind === 'consumable') {
      const used = element('input');
      used.type = 'number';
      used.min = '0';
      used.value = '0';
      const field = element('label', {}, 'Units used · ' + gadget.name + ' ', used);
      usage.set(id, { input: used, field });
      simulation.append(field);
    }
  }

  function refreshGear(gadgetsUsed: number, gadgetSlots: number): void {
    for (const { id, gadget, add, remove, quantity, label, note, purchase } of gearRows) {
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
      add.disabled = !available || !(gadgetsUsed < gadgetSlots) || count >= (consumable ? stock : 1);
      label.classList.toggle('unavailable', !available);
      purchase.hidden = lost || prohibited || (owned && !canRestock);
      purchase.disabled = state.currency < price || (!canRestock && (!tierMet || !trustMet));
      purchase.textContent = (canRestock ? 'Restock' : 'Buy') + ' ' + gadget.name + ' · ' + price + ' credits';

      const use = usage.get(id);
      if (use) {
        use.field.hidden = count === 0 || outcome.value !== 'success';
        use.input.disabled = use.field.hidden;
        use.input.max = String(count);
        use.input.value = String(use.field.hidden ? 0 : Math.min(count, Math.max(0, Math.trunc(use.input.valueAsNumber || 0))));
      }
    }
  }

  const submit = element('button', { className: 'button', text: mission ? 'Deploy' : 'Save default kit' });
  submit.type = 'submit';
  const issues = element('ul', { className: 'loadout-issues' });
  issues.id = 'loadout-issues';
  issues.setAttribute('aria-live', 'polite');
  submit.setAttribute('aria-describedby', issues.id);

  function currentLoadout(): Loadout {
    return {
      primary: primary.select.value, secondary: secondary.select.value,
      gadgets: [...quantities].flatMap(([id, count]) => Array(count).fill(id)),
    };
  }

  function updateValidation(selection: Loadout = currentLoadout()): boolean {
    const { errors, cost, budget, gadgetsUsed, gadgetSlots } = validateLoadout(selection, state, limits as MissionData);
    refreshGear(gadgetsUsed, gadgetSlots);
    counter.textContent = `${gadgetsUsed} / ${gadgetSlots ?? '—'} gadget slots · ${cost} / ${budget ?? '—'} equipment points`;
    issues.replaceChildren(...errors.map(text => element('li', { text })));
    submit.disabled = errors.length > 0;
    return !submit.disabled;
  }

  const insertion = element('select');
  for (const point of mission?.insertionPoints ?? []) {
    const option = element('option', { text: point.name });
    option.value = point.id;
    insertion.append(option);
  }
  const insertionField = element('label', { className: 'weapon-field' }, 'Insertion', insertion);
  form.append(element('div', { className: 'briefing-layout' },
    element('fieldset', { className: 'panel' },
      element('legend', { text: mission ? 'Weapons and insertion' : 'Weapons' }),
      primary.field, secondary.field, ...(mission ? [insertionField] : [])),
    gadgets,
  ), ...(outcomes ? [simulation] : []), issues,
  actions(button(mission ? 'Back to briefing' : 'Back to desk', onBack, 'button secondary'), submit));
  form.addEventListener('change', () => updateValidation());
  form.addEventListener('submit', event => {
    event.preventDefault();
    const selection = currentLoadout();
    if (!updateValidation(selection)) return;
    if (!mission) {
      try {
        onSave!(selection);
        purchaseStatus.textContent = 'Default kit saved.';
      } catch {
        purchaseStatus.textContent = 'Could not save the kit. Try again.';
      }
      return;
    }
    const consumablesUsed: Record<string, number> = Object.fromEntries([...usage]
      .map(([id, use]) => [id, use.input.valueAsNumber] as const)
      .filter(([, count]) => count > 0));
    onDeploy!(selection, { insertionId: insertion.value, outcome: outcome.value as MissionOutcome, consumablesUsed });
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
  return mission
    ? screen(`Equipment / ${mission.id}`, 'Configure loadout', 'Choose the equipment to carry into the operation.',
      details([['Operation', mission.name]]), form, perks)
    : screen('Locker', 'Armory', 'Buy and restock gear, or save the default kit for your next deployment.',
      form, perks);
}
