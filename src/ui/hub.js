import { purchaseIntel, restockConsumable, settleContract } from '../progression/economy.js';
import { buildBriefingIntel, quoteIntel } from '../progression/intel.js';
import { gearEntry } from '../progression/inventory.js';
import { unlockGear } from '../progression/unlocks.js';
import { createBriefingScreen } from './briefing.js';
import { createDebriefScreen } from './debrief.js';
import { button, element } from './dom.js';
import { createLoadoutScreen } from './loadout.js';
import { createMissionBoard } from './missionBoard.js';

export function mountHub(root, { missions, profile, initialLoadout, outcomes, generateBoard, intelRng, runMission }) {
  let state = profile.load();
  let loadout = initialLoadout;

  function show(screen, focus = true) {
    root.replaceChildren(screen);
    if (focus) screen.querySelector('h1').focus();
  }

  function save(next) {
    profile.save(next);
    state = next;
  }

  function openBoard(focus = true) {
    show(createMissionBoard(generateBoard(state), missions, state, openBriefing), focus);
  }

  function openBriefing(contract) {
    const mission = missions[contract.missionId];
    const trust = state.factionTrust[contract.faction];
    const quote = quoteIntel(contract, trust);
    const { briefing: packet, truth } = buildBriefingIntel(mission, quote, trust, intelRng(contract, state));
    const bought = state.purchasedIntel[contract.id];
    const briefing = bought ?? (quote.price === 0 ? packet : null);
    show(createBriefingScreen(mission, {
      contract, quote, briefing, currency: state.currency,
      onBack: openBoard,
      onBuy: () => {
        const next = purchaseIntel(state, contract, packet);
        if (next === state) return false;
        save(next);
        openBriefing(contract);
        return true;
      },
      onContinue: () => openLoadout(contract, mission, briefing, truth),
    }));
  }

  function buyGear(id) {
    const owned = state.unlockedGear.includes(id);
    const next = owned ? restockConsumable(state, id) : unlockGear(state, id);
    if (next === state) return null;
    save(next);
    return next;
  }

  function openLoadout(contract, mission, briefing, truth) {
    const screen = createLoadoutScreen(mission, loadout, state, {
      outcomes,
      onBack: () => openBriefing(contract),
      onBuy: buyGear,
      onDeploy: (selection, simulation) => {
        if (!root.contains(screen)) return;
        const result = runMission(mission, simulation);
        const settlement = settleContract(state, result, contract, selection);
        const { unlockedGear, consumableStock } = settlement.profile;
        const remaining = { ...consumableStock };
        loadout = {
          ...selection,
          gadgets: selection.gadgets.filter(id => {
            if (!unlockedGear.includes(id)) return false;
            if (gearEntry(id).kind !== 'consumable') return true;
            if (!remaining[id]) return false;
            remaining[id]--;
            return true;
          }),
        };
        openDebrief(result, settlement, briefing, truth);
      },
    });
    show(screen);
  }

  function openDebrief(result, settlement, briefing, truth) {
    const returnButton = button('Return to mission board', () => openBoard());
    returnButton.disabled = true;
    const debrief = createDebriefScreen(result, settlement, briefing, truth, returnButton);
    const error = element('p', { text: 'Could not save your profile. Retry to keep this result.' });
    error.setAttribute('role', 'alert');
    const retry = button('Retry profile save', saveResult);

    function saveResult() {
      try {
        save(settlement.profile);
      } catch {
        if (!debrief.contains(retry)) debrief.append(error, retry);
        retry.focus();
        return;
      }
      returnButton.disabled = false;
      if (debrief.contains(retry)) {
        returnButton.focus();
        error.remove();
        retry.remove();
      }
    }

    show(debrief);
    saveResult();
  }

  openBoard(false);
}
