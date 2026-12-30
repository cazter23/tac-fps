import { desk } from '../config/hub.ts';
import { deploymentBlock } from '../config/maps/index.ts';
import type { Settlement } from '../progression/economy.ts';
import { purchaseIntel, restockConsumable, settleContract } from '../progression/economy.ts';
import type { BriefingIntel } from '../progression/intel.ts';
import { buildBriefingIntel, quoteIntel, resolveIntelPackage } from '../progression/intel.ts';
import { availableKit } from '../progression/deskRecords.ts';
import type { ProfileStore } from '../progression/profile.ts';
import { unlockGear } from '../progression/unlocks.ts';
import type {
  ContractOffer,
  DebriefResult,
  DeploymentRecord,
  IntelKind,
  IntelPackage,
  Loadout,
  MissionData,
  MissionOutcome,
  ProgressionState,
  Rng,
} from '../types/index.ts';
import { createBriefingScreen } from './briefing.ts';
import { createDebriefScreen } from './debrief.ts';
import type { HotspotId } from './desk.ts';
import { createDesk } from './desk.ts';
import { careerBoard, factionMap, finances, handlerPhone } from './deskViews.ts';
import { button, element } from './dom.ts';
import type { MissionSimulation } from './loadout.ts';
import { createLoadoutScreen } from './loadout.ts';
import { createMissionBoard } from './missionBoard.ts';

interface DeploymentInput {
  contract: ContractOffer;
  insertionId: string;
  loadout: Loadout;
  briefing: IntelPackage[];
  truth: BriefingIntel['truth'];
}

export interface MountHubOptions {
  missions: Record<string, MissionData>;
  profile: ProfileStore;
  initialLoadout: Loadout;
  outcomes?: Record<MissionOutcome, { label: string }>;
  generateBoard: (state: ProgressionState) => ContractOffer[];
  intelRng: (contract: ContractOffer, state: ProgressionState, kind: IntelKind) => Rng;
  runMission?: (mission: MissionData, simulation: MissionSimulation) => DebriefResult;
  deployment?: DeploymentRecord | null;
  deploy?: (data: DeploymentInput) => void;
  settle?: (data: DeploymentRecord) => Settlement | Promise<Settlement>;
  clearDeployment?: () => void;
  resume?: () => void;
}

export function mountHub(root: HTMLElement, {
  missions, profile, initialLoadout, outcomes, generateBoard, intelRng, runMission,
  deployment, deploy, settle, clearDeployment, resume,
}: MountHubOptions): void {
  let state = profile.load();
  let loadout = availableKit(state.preferredLoadout ?? initialLoadout, state);
  root.style.setProperty('--desk-transition', desk.transitionMs + 'ms');

  function show(screen: HTMLElement, focus = true): void {
    root.replaceChildren(screen);
    if (focus) screen.querySelector<HTMLElement>('h1')!.focus();
  }

  function save(next: ProgressionState): void {
    profile.save(next);
    state = next;
  }

  function openDesk(destination?: HotspotId, focus = true): void {
    const room = createDesk(state.reputation, openDestination);
    show(room, false);
    if (focus) {
      const target = destination
        ? room.querySelector<HTMLElement>(`[data-destination="${destination}"]`)
        : room.querySelector<HTMLElement>('h1');
      target!.focus();
    }
  }

  function openDestination(destination: HotspotId): void {
    const back = () => openDesk(destination);
    switch (destination) {
      case 'laptop': openBoard(); break;
      case 'locker': openArmory(back); break;
      case 'map': show(factionMap(state, missions, back)); break;
      case 'phone': show(handlerPhone(state, back)); break;
      case 'corkboard': show(careerBoard(state, missions, back)); break;
      case 'safe': show(finances(state, missions, back)); break;
    }
  }

  function openBoard(): void {
    show(createMissionBoard(generateBoard(state), missions, state, openBriefing, () => openDesk('laptop')));
  }

  function openArmory(onBack: () => void): void {
    show(createLoadoutScreen(null, loadout, state, {
      onBack,
      onBuy: buyGear,
      onSave(selection) {
        save({ ...state, preferredLoadout: selection });
        loadout = selection;
      },
    }));
  }

  function openBriefing(contract: ContractOffer): void {
    const mission = missions[contract.missionId];
    const trust = state.factionTrust[contract.faction];
    const quotes = quoteIntel(contract, trust);
    const bought = state.purchasedIntel[contract.id] ?? [];
    const resolve = (quote: IntelPackage) => resolveIntelPackage(mission, quote, trust, intelRng(contract, state, quote.kind));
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

  function buyGear(id: string): ProgressionState | null {
    const owned = state.unlockedGear.includes(id);
    const next = owned ? restockConsumable(state, id) : unlockGear(state, id);
    if (next === state) return null;
    save(next);
    return next;
  }

  function openLoadout(
    contract: ContractOffer,
    mission: MissionData,
    briefing: IntelPackage[],
    truth: BriefingIntel['truth'],
  ): void {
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
            const error = screen.querySelector<HTMLElement>('.deployment-error')!;
            error.textContent = 'Could not save the deployment. Try again.';
          }
          return;
        }
        const result = runMission!(mission, simulation);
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

  function openDebrief(
    result: DebriefResult,
    apply: () => Settlement | Promise<Settlement>,
    selection: Loadout,
    briefing: IntelPackage[],
    truth: BriefingIntel['truth'] | DeploymentRecord['truth'],
  ): void {
    const host = element('section', { className: 'screen' }, element('h1', { text: 'Saving debrief' }));
    const error = element('p', { text: 'Could not save your profile. Retry to keep this result.' });
    error.setAttribute('role', 'alert');
    const retry = button('Retry profile save', saveResult);

    async function saveResult(): Promise<void> {
      retry.disabled = true;
      try {
        const settlement = await apply();
        state = settlement.profile;
        loadout = availableKit(state.preferredLoadout ?? selection, state);
        const returnButton = button('Return to desk', () => {
          if (deployment) clearDeployment!();
          openDesk('laptop');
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
    openDebrief(deployment.result, () => settle!(deployment), deployment.loadout, deployment.briefing, deployment.truth);
  } else if (deployment) {
    show(element('section', { className: 'screen' },
      element('h1', { text: 'Deployment in progress' }),
      button('Resume deployment', resume),
      button('Abandon deployment', () => {
        clearDeployment!();
        openDesk('laptop');
      }, 'button secondary'),
    ), false);
  } else {
    openDesk(undefined, false);
  }
}
