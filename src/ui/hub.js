import { awardDebrief } from '../progression/profile.js';
import { createBriefingScreen } from './briefing.js';
import { createDebriefScreen } from './debrief.js';
import { button, element } from './dom.js';
import { createLoadoutScreen } from './loadout.js';
import { createMissionBoard } from './missionBoard.js';

export function mountHub(root, { missions, profile, initialLoadout, runMission }) {
  let state = profile.load();
  let loadout = initialLoadout;

  function show(screen, focus = true) {
    root.replaceChildren(screen);
    if (focus) screen.querySelector('h1').focus();
  }

  function board() {
    return createMissionBoard(missions, state, openBriefing);
  }

  function openBoard() {
    show(board());
  }

  function openBriefing(mission) {
    show(createBriefingScreen(mission, openBoard, () => openLoadout(mission)));
  }

  function openLoadout(mission) {
    const screen = createLoadoutScreen(mission, loadout, state, () => openBriefing(mission), nextLoadout => {
      if (!root.contains(screen)) return;
      loadout = nextLoadout;
      openDebrief(runMission(mission, loadout));
    });
    show(screen);
  }

  function openDebrief(result) {
    const next = awardDebrief(state, result);
    const debrief = createDebriefScreen(result, openBoard);
    const error = element('p', { text: 'Could not save your profile. Retry to keep this result.' });
    error.setAttribute('role', 'alert');
    const retry = button('Retry profile save', save);

    function save() {
      try {
        profile.save(next);
      } catch {
        if (!debrief.contains(retry)) debrief.append(error, retry);
        retry.focus();
        return;
      }
      state = next;
      if (debrief.contains(retry)) {
        debrief.querySelector('h1').focus();
        error.remove();
        retry.remove();
      }
    }

    show(debrief);
    save();
  }

  show(board(), false);
}
