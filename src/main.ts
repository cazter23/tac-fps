import { mountMissionSession } from './browser/missionSession.ts';
import { config } from './config/index.ts';
import { starterLoadout } from './config/loadout.ts';
import { deploymentBlock } from './config/maps/index.ts';
import { createDeploymentStore } from './mission/deployment.ts';
import { loadMission } from './mission/loadMission.ts';

const hubUrl = new URL('./src/ui/index.html', window.location.href);
const goToHub = () => window.location.assign(hubUrl);
const deployments = createDeploymentStore();
const deployment = deployments.read();

if (deployment?.result) {
  goToHub();
} else {
  // Without a hub deployment, the URL can select a mission and insertion for direct play.
  const query = new URLSearchParams(window.location.search);
  const requestedMission = query.get('mission');
  const missionId = deployment?.missionId
    ?? (requestedMission !== null && Object.hasOwn(config.missions, requestedMission)
      ? requestedMission
      : config.game.devMission);
  const mission = loadMission(missionId);
  if (deployment ? deploymentBlock(mission) : !Object.hasOwn(config.maps, mission.mapId)) {
    throw new Error('This mission is unavailable');
  }
  const requestedInsertion = query.get('insertion');
  const insertionId = deployment?.insertionId
    ?? mission.insertionPoints.find(point => point.id === requestedInsertion)?.id;

  document.title = mission.name + ' · Tac FPS';
  const session = mountMissionSession({
    app: document.getElementById('app')!,
    hud: document.getElementById('hud')!,
    mission,
    insertionId,
    loadout: deployment?.loadout ?? starterLoadout,
    persistResult: deployment ? result => deployments.finish(deployment.id, result) : undefined,
    onLeave: goToHub,
  });

  window.addEventListener('pagehide', session.dispose, { once: true });
  window.addEventListener('pageshow', event => { if (event.persisted) window.location.reload(); });
}
