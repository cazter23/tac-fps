import { config } from '../config/index.ts';
import { createScope } from '../game/events.ts';
import type { Game } from '../game/createGame.ts';
import { scoreRun } from '../progression/scoring.ts';
import type { MissionData } from '../types/mission.ts';
import type { PlayerCameraPose } from '../types/player.ts';
import type { DebriefResult } from '../types/progression.ts';
import { button, element as el } from '../ui/dom.ts';
import { mountHud } from '../ui/hud.ts';
import { floorAt } from '../world/blocks.ts';

interface HudBridgeOptions {
  hud: HTMLElement;
  game: Game;
  mission: MissionData;
  bindingLabel(action: string): string;
  leaveForHub(): void;
  persistResult?(result: DebriefResult): void;
  onDeploymentEnded(): void;
}

export function mountHudBridge({
  hud, game, mission, bindingLabel, leaveForHub, persistResult, onDeploymentEnded,
}: HudBridgeOptions) {
  const scope = createScope();
  const extraction = mission.extractionPoint.position;
  const crosshair = el('div', { className: 'crosshair' });
  hud.append(crosshair);
  const missionHudHost = el('div');
  hud.append(missionHudHost);
  const missionHud = mountHud(missionHudHost);
  const health = el('div', { className: 'health' });
  hud.appendChild(health);
  const hurt = el('div', { className: 'hurt' });
  hud.appendChild(hurt);
  const resultTitle = el('div', { className: 'title' });
  const resultRecap = el('div', { className: 'recap' });
  const resultHint = el('div', { className: 'hint' });
  const resultScreen = el('div', { className: 'dead' }, resultTitle, resultRecap, resultHint);
  const debriefButton = button('View debrief', () => { if (saveResult()) leaveForHub(); });
  if (persistResult) resultScreen.append(debriefButton);
  hud.append(resultScreen);

  scope.on(game.events, 'player-damaged', () => {
    hurt.style.transition = 'none';
    hurt.style.opacity = '1';
    void hurt.offsetWidth;                       // restart the fade
    hurt.style.transition = 'opacity 0.7s ease-out';
    hurt.style.opacity = '0';
  });
  let result: DebriefResult | undefined;
  function saveResult(): boolean {
    try {
      if (!result || !persistResult) return false;
      persistResult(result);
      resultHint.textContent = '';
      debriefButton.textContent = 'View debrief';
      return true;
    } catch {
      resultHint.textContent = 'Could not save the result. Try again.';
      debriefButton.textContent = 'Retry result save';
      return false;
    }
  }
  scope.on(game.events, 'mission-ended', ({ outcome }) => {
    const success = outcome === 'success';
    const titles = mission.resultTitles;
    const reason = game.missionRunner?.failureReason ?? null;
    resultTitle.textContent = (reason ? titles?.[reason] : undefined) ?? titles?.[outcome]
      ?? (success ? 'Operation successful' : 'Operation failed');
    resultRecap.textContent = success ? '' : game.missionRunner?.deathRecap?.text ?? '';
    resultScreen.classList.toggle('success', success);
    resultScreen.style.display = 'flex';
    if (persistResult && game.missionRunner) {
      result = { ...scoreRun(game.missionRunner.stats), consumablesUsed: { ...game.consumablesUsed } };
      saveResult();
      onDeploymentEnded();
      debriefButton.focus();
    }
  });
  let lastPlayerNoise: { loudness: number; time: number } | undefined;
  scope.on(game.events, 'sound', sound => {
    if (sound.source === 'player') lastPlayerNoise = { loudness: sound.loudness, time: game.time };
  });
  scope.on(game.events, 'player-respawned', () => {
    resultScreen.style.display = 'none';
    lastPlayerNoise = undefined;
  });
  const debug = el('div', { className: 'debug' });
  debug.style.display = 'none';
  hud.appendChild(debug);

  function update(pose: PlayerCameraPose, locked: boolean, fps: number): void {
    if (!persistResult) {
      const hint = 'Press ' + bindingLabel('reload') + ' to restart';
      if (resultHint.textContent !== hint) resultHint.textContent = hint;
    }
    const runner = game.missionRunner;
    const { pos } = game.player;
    const distance = Math.round(Math.hypot(extraction.x - pos.x, extraction.z - pos.z));
    const recruit = locked && (!runner || runner.phase === 'op') && game.civilians.recruitTarget(game.player);
    const w = game.weapon;
    const remainingNoise = lastPlayerNoise
      ? Math.max(0, 1 - (game.time - lastPlayerNoise.time) / config.render.hudNoiseFadeSeconds)
        * Math.min(1, lastPlayerNoise.loudness / config.audio.loudness.gunshot)
      : 0;
    missionHud.update({
      phase: runner?.phase ?? 'op',
      alertLevel: runner?.alertLevel ?? 'unaware',
      radioLine: runner?.radioLine ?? '',
      objectives: (runner?.objectives ?? []).map(({ id, label, state }) => ({ id, label: label ?? id, state })),
      extraction: (mission.extractionPoint.name ?? 'Extraction') + ' · ' + distance + ' m',
      prompt: recruit ? bindingLabel('interact') + ' · Free hostage' : '',
      ammo: w.ammo,
      magazine: w.def.magazine,
      reloading: w.reloading(),
      weapon: `${w.def.name} · ${w.mode.toUpperCase()} · ${w.mags.length} spare`,
      compassBearing: ((-pose.yaw * 180 / Math.PI) % 360 + 360) % 360,
      noiseLevel: remainingNoise,
      tagMarkers: [],
    });
    health.textContent = `HP ${game.health.hp}${game.health.god ? '  GOD' : ''}`;
    health.classList.toggle('low', game.health.hp <= game.health.max / 2);
    if (debug.style.display !== 'none') {
      const p = game.player;
      debug.textContent = [
        `pos   ${p.pos.x.toFixed(2)} ${p.pos.y.toFixed(2)} ${p.pos.z.toFixed(2)}  floor ${floorAt(game.world, p.pos.y)}${game.debug.anchor ? '  @ ' + game.debug.anchor : ''}`,
        `speed ${p.speed.toFixed(2)} m/s`,
        `stance ${p.stance()}${p.onGround ? '' : ' (air)'}`,
        `lean  ${p.lean.toFixed(2)}  reach ${p.leanReach.toFixed(2)} m`,
        `yaw   ${(p.yaw * 180 / Math.PI).toFixed(0)}°  pitch ${(p.pitch * 180 / Math.PI).toFixed(0)}°`,
        `fps   ${fps.toFixed(0)}`,
        ...game.enemies.list.map((e) => `${e.id}  ${e.state}  hp ${e.health}`),
      ].join('\n');
    }
  }

  return {
    update,
    toggleDebug(): void {
      debug.style.display = debug.style.display === 'none' ? 'block' : 'none';
    },
    dispose(): void {
      scope.dispose();
      for (const node of [crosshair, missionHudHost, health, hurt, resultScreen, debug]) node.remove();
    },
  };
}
