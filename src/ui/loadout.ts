import { progression } from '../config/progression.ts';
import { countGadgets, validateLoadout } from '../progression/loadoutRules.ts';
import type {
  GearDef,
  Loadout,
  MissionData,
  MissionOutcome,
  ProgressionState,
} from '../types/index.ts';
import type { GearRow } from './loadoutControls.ts';
import {
  createGearRow,
  createPerksSection,
  createSimulationFieldset,
  createWeaponSelect,
  refreshGearRow,
} from './loadoutControls.ts';
import { actions, button, details, element, screen } from './dom.ts';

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
  const primary = createWeaponSelect('Primary weapon', 'primary', loadout.primary, owned, restricted);
  const secondary = createWeaponSelect('Secondary weapon', 'secondary', loadout.secondary, owned, restricted);
  const gearRows: GearRow[] = [];
  const quantities = countGadgets(loadout.gadgets);
  const { fieldset: simulation, outcome, usage } = createSimulationFieldset(outcomes);

  const counter = element('p', { className: 'muted' });
  counter.setAttribute('aria-live', 'polite');
  const gadgets = element('fieldset', { className: 'panel' }, element('legend', { text: 'Gadgets' }), counter);
  const purchaseStatus = element('p', { className: 'muted' });
  purchaseStatus.setAttribute('role', 'status');
  gadgets.append(purchaseStatus);

  for (const [id, gadget] of Object.entries(progression.gear) as [string, GearDef][]) {
    const { row, gearRow } = createGearRow(id, gadget, {
      onQuantityChange: amount => {
        quantities.set(id, (quantities.get(id) ?? 0) + amount);
        updateValidation();
      },
      onPurchase: ({ add, purchase }) => {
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
      },
    });
    gadgets.append(row);
    gearRows.push(gearRow);
  }

  function refreshGear(gadgetsUsed: number, gadgetSlots: number | undefined): void {
    for (const gearRow of gearRows) {
      refreshGearRow(gearRow, {
        state,
        restricted,
        quantities,
        gadgetsUsed,
        gadgetSlots,
        usage: usage.get(gearRow.id),
        outcomeValue: outcome.value,
      });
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

  const perks = createPerksSection(state);
  return mission
    ? screen(`Equipment / ${mission.id}`, 'Configure loadout', 'Choose the equipment to carry into the operation.',
      details([['Operation', mission.name]]), form, perks)
    : screen('Locker', 'Armory', 'Buy and restock gear, or save the default kit for your next deployment.',
      form, perks);
}
