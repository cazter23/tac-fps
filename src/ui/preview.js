import { previewDebriefs, previewLoadout, previewMissions, previewProfile } from '../config/uiPreview.js';
import { awardDebrief } from '../progression/profile.js';
import { createBriefingScreen } from './briefing.js';
import { createDebriefScreen } from './debrief.js';
import { createLoadoutScreen } from './loadout.js';
import { createMissionBoard } from './missionBoard.js';

export function mountPreview(root) {
  let state = structuredClone(previewProfile);
  let loadout = structuredClone(previewLoadout);

  function show(screen, focus = true) {
    root.replaceChildren(screen);
    if (focus) screen.querySelector('h1').focus();
  }

  function board() {
    return createMissionBoard(previewMissions, state, openBriefing);
  }

  function openBoard() {
    show(board());
  }

  function openBriefing(mission) {
    show(createBriefingScreen(mission, openBoard, () => openLoadout(mission)));
  }

  function openLoadout(mission) {
    show(createLoadoutScreen(mission, loadout, state, () => openBriefing(mission), nextLoadout => {
      loadout = nextLoadout;
      const result = previewDebriefs[mission.id];
      state = awardDebrief(state, result);
      show(createDebriefScreen(result, openBoard));
    }));
  }

  show(board(), false);
}
