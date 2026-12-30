import type { AudioListenerPose } from '../audio/audioPlayer.ts';
import { createAudio } from '../audio/audioPlayer.ts';
import { contractPool, grayboxOffer, operationsSeeds } from '../config/contracts.ts';
import { intelPackages } from '../config/intel.ts';
import { starterLoadout } from '../config/loadout.ts';
import { createRng } from '../core/math.ts';
import { createEventBus } from '../game/events.ts';
import { createDeploymentStore, settleDeployment } from '../mission/deployment.js';
import { loadMission } from '../mission/loadMission.js';
import { generateContractBoard } from '../progression/contracts.ts';
import { createProfile } from '../progression/profile.ts';
import { getSettings } from '../settings/settings.ts';
import type { DebriefResult, DeploymentRecord, MissionData } from '../types/index.ts';
import { mountHub } from './hub.ts';

export function mountOperations(root: HTMLElement): void {
  const pool = [grayboxOffer, ...contractPool];
  const missions: Record<string, MissionData> = Object.fromEntries(
    pool.map(({ missionId }): [string, MissionData] => [missionId, loadMission(missionId)]),
  );
  const profile = createProfile();
  const deployments = createDeploymentStore();
  const gameUrl = new URL('../../index.html', window.location.href);
  const intelKinds = Object.keys(intelPackages);

  const audio = createAudio(createEventBus(), () => undefined as unknown as AudioListenerPose, { getSettings });
  audio.setAmbience({ hub: true });
  const listeners = new AbortController();
  let frame: number | undefined;
  let disposed = false;
  function update(): void {
    audio.update();
    frame = requestAnimationFrame(update);
  }
  function startAudio(): void {
    void audio.unlock();
    frame ??= requestAnimationFrame(update);
  }
  window.addEventListener('pointerdown', startAudio, { signal: listeners.signal });
  window.addEventListener('keydown', startAudio, { signal: listeners.signal });
  function dispose(): void {
    if (disposed) return;
    disposed = true;
    listeners.abort();
    cancelAnimationFrame(frame!);
    void audio.dispose();
  }
  window.addEventListener('pagehide', dispose, { signal: listeners.signal });
  window.addEventListener('pageshow', event => { if (event.persisted) window.location.reload(); });

  mountHub(root, {
    missions, profile, initialLoadout: starterLoadout,
    generateBoard(state) {
      const rng = createRng(operationsSeeds.boardSeed + state.career.runs);
      return [
        ...generateContractBoard([grayboxOffer], missions, state, rng),
        ...generateContractBoard(contractPool, missions, state, rng),
      ];
    },
    intelRng(contract, state, kind) {
      const slot = state.career.runs * pool.length + pool.findIndex(offer => offer.id === contract.id);
      return createRng(operationsSeeds.intelSeed + slot * intelKinds.length + intelKinds.indexOf(kind));
    },
    deployment: deployments.read() as DeploymentRecord | null,
    deploy(data) {
      deployments.start(data);
      dispose();
      window.location.assign(gameUrl);
    },
    settle(data) {
      const apply = () => settleDeployment(profile, data as DeploymentRecord & { result: DebriefResult });
      return navigator.locks ? navigator.locks.request('tac-fps-settlement', apply) : apply();
    },
    clearDeployment() { deployments.clear(); },
    resume() { window.location.assign(gameUrl); },
  });
}
