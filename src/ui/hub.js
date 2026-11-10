import { deploymentBlock } from '../config/maps/index.js';
import { availableKit } from '../progression/deskRecords.js';
import { purchaseIntel, restockConsumable, settleContract } from '../progression/economy.js';
import { buildBriefingIntel, quoteIntel, resolveIntelPackage } from '../progression/intel.js';
import { unlockGear } from '../progression/unlocks.js';
import { createBriefingScreen } from './briefing.js';
import { createDebriefScreen } from './debrief.js';
import { createDesk } from './desk.js';
import { careerBoard, factionMap, finances, handlerPhone } from './deskViews.js';
import { button, element } from './dom.js';
import { createLoadoutScreen } from './loadout.js';
import { createMissionBoard } from './missionBoard.js';

export function mountHub(root, {
  missions, profile, initialLoadout, outcomes, generateBoard, intelRng, runMission,
  deployment, deploy, settle, clearDeployment, resume,
}) {
  let state = profile.load();
  let loadout = availableKit(state.preferredLoadout ?? initialLoadout, state);

  function show(screen, focus = true) {
    root.replaceChildren(screen);
    if (focus) screen.querySelector('h1').focus();
  }

  function save(next) {
    profile.save(next);
    state = next;
  }

  function openDesk(focus = true) {
    show(createDesk(state.reputation, openDestination), focus);
  }

  function openDestination(destination) {
    switch (destination) {
      case 'laptop': openBoard(); break;
      case 'locker': openArmory(); break;
      case 'map': show(factionMap(state, missions, () => openDesk())); break;
      case 'phone': show(handlerPhone(state, () => openDesk())); break;
      case 'corkboard': show(careerBoard(state, missions, () => openDesk())); break;
      case 'safe': show(finances(state, missions, () => openDesk())); break;
    }
  }

  function openBoard() {
    show(createMissionBoard(generateBoard(state), missions, state, openBriefing, () => openDesk()));
  }

  function openArmory() {
    show(createLoadoutScreen(null, loadout, state, {
      onBack: () => openDesk(),
      onBuy: buyGear,
      onSave(selection) {
        save({ ...state, preferredLoadout: selection });
        loadout = selection;
      },
    }));
  }

  function openBriefing(contract) {
    const mission = missions[contract.missionId];
    const trust = state.factionTrust[contract.faction];
    const quotes = quoteIntel(contract, trust);
    const bought = state.purchasedIntel[contract.id] ?? [];
    const resolve = quote => resolveIntelPackage(mission, quote, trust, intelRng(contract, state, quote.kind));
    const available = quotes.flatMap(quote => {
      const receipt = bought.find(packet => packet.kind === quote.kind);
      if (receipt && quote.price === 0 && contract.faction === 'corporate') {
        // High-trust access updates the report. Keep the original charge on the invoice.
        return [{ ...resolve(quote), price: receipt.price }];
      }
      if (receipt) return [receipt];
      return quote.price === 0 ? [resolve(quote)] : [];
    });
    const { briefing, truth } = buildBriefingIntel(mission, available);
    const unavailable = deploymentBlock(mission);
    show(createBriefingScreen(mission, {
      unavailable,
      contract, quotes, briefing, currency: state.currency,
      onBack: openBoard,
      onBuy: quote => {
        const next = purchaseIntel(state, contract, resolve(quote));
        if (next === state) return false;
        save(next);
        openBriefing(contract);
        return true;
      },
      onContinue: unavailable && !outcomes ? null : () => openLoadout(contract, mission, briefing, truth),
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
      onDeploy: (selection, { insertionId, ...simulation }) => {
        if (!root.contains(screen) || (!outcomes && deploymentBlock(mission))) return;
        if (deploy) {
          try {
            deploy({ contract, insertionId, loadout: selection, briefing, truth });
          } catch {
            const error = screen.querySelector('.deployment-error');
            error.textContent = 'Could not save the deployment. Try again.';
          }
          return;
        }
        const result = runMission(mission, simulation);
        openDebrief(result, () => {
          const settlement = settleContract(state, result, contract, selection);
          save(settlement.profile);
          return settlement;
        }, selection, briefing, truth);
      },
    });
    if (deploy) {
      const error = element('p', { className: 'deployment-error' });
      error.setAttribute('role', 'alert');
      screen.append(error);
    }
    show(screen);
  }

  function openDebrief(result, apply, selection, briefing, truth) {
    const host = element('section', { className: 'screen' }, element('h1', { text: 'Saving debrief' }));
    const error = element('p', { text: 'Could not save your profile. Retry to keep this result.' });
    error.setAttribute('role', 'alert');
    const retry = button('Retry profile save', saveResult);

    async function saveResult() {
      retry.disabled = true;
      try {
        const settlement = await apply();
        state = settlement.profile;
        loadout = availableKit(state.preferredLoadout ?? selection, state);
        const returnButton = button('Return to mission board', () => {
          if (deployment) clearDeployment();
          openBoard();
        });
        show(createDebriefScreen(result, settlement, briefing, truth, returnButton));
      } catch {
        host.append(error, retry);
        retry.disabled = false;
        retry.focus();
      }
    }

    show(host, false);
    void saveResult();
  }

  if (deployment?.result) {
    openDebrief(deployment.result, () => settle(deployment), deployment.loadout, deployment.briefing, deployment.truth);
  } else if (deployment) {
    show(element('section', { className: 'screen' },
      element('h1', { text: 'Deployment in progress' }),
      button('Resume deployment', resume),
      button('Abandon deployment', () => {
        clearDeployment();
        openBoard();
      }, 'button secondary'),
    ), false);
  } else {
    openDesk(false);
  }
}
