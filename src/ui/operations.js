import { createAudio } from '../audio/audioPlayer.js';
import { contractPool, grayboxOffer, operationsSeeds } from '../config/contracts.js';
import { intelPackages } from '../config/intel.js';
import { starterLoadout } from '../config/loadout.js';
import { createRng } from '../core/math.js';
import { createEventBus } from '../game/events.js';
import { createDeploymentStore, settleDeployment } from '../mission/deployment.js';
import { loadMission } from '../mission/loadMission.js';
import { generateContractBoard } from '../progression/contracts.js';
import { createProfile } from '../progression/profile.js';
import { getSettings } from '../settings/settings.js';
import { mountHub } from './hub.js';

export function mountOperations(root) {
  const pool = [grayboxOffer, ...contractPool];
  const missions = Object.fromEntries(pool.map(({ missionId }) => [missionId, loadMission(missionId)]));
  const profile = createProfile();
  const deployments = createDeploymentStore();
  const gameUrl = new URL('../../index.html', window.location.href);
  const intelKinds = Object.keys(intelPackages);

  const audio = createAudio(createEventBus(), () => undefined, { getSettings });
  audio.setAmbience({ hub: true });
  const listeners = new AbortController();
  let frame;
  let disposed = false;
  function update() {
    audio.update();
    frame = requestAnimationFrame(update);
  }
  function startAudio() {
    void audio.unlock();
    frame ??= requestAnimationFrame(update);
  }
  window.addEventListener('pointerdown', startAudio, { signal: listeners.signal });
  window.addEventListener('keydown', startAudio, { signal: listeners.signal });
  function dispose() {
    if (disposed) return;
    disposed = true;
    listeners.abort();
    cancelAnimationFrame(frame);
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
    deployment: deployments.read(),
    deploy(data) {
      deployments.start(data);
      dispose();
      window.location.assign(gameUrl);
    },
    settle(data) {
      const apply = () => settleDeployment(profile, data);
      return navigator.locks ? navigator.locks.request('tac-fps-settlement', apply) : apply();
    },
    clearDeployment() { deployments.clear(); },
    resume() { window.location.assign(gameUrl); },
  });
}
