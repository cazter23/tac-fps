import type * as THREE from 'three';
import { createAudio } from '../audio/audioPlayer.ts';
import type { AudioController } from '../audio/audioPlayer.ts';
import { config } from '../config/index.ts';
import { createInput } from '../core/input.ts';
import type { BrowserInput } from '../core/input.ts';
import { createFixedStep } from '../core/loop.ts';
import { createGame } from '../game/createGame.ts';
import type { Game } from '../game/createGame.ts';
import { resolveBindings } from '../settings/bindings.ts';
import { getSettings } from '../settings/settings.ts';
import type { MissionData } from '../types/mission.ts';
import type { DebriefResult, Loadout } from '../types/progression.ts';
import { floorAt } from '../world/blocks.ts';
import { mountHudBridge } from './hudBridge.ts';
import { mountPauseMenu } from './pauseMenu.ts';
import { createSceneRuntime } from './sceneRuntime.ts';
import './missionShell.css';

export interface WindowGameDebug {
  game: Game;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  input: BrowserInput;
  audio: AudioController;
}

declare global {
  interface Window {
    __game?: WindowGameDebug;
  }
}

interface MissionSessionOptions {
  app: HTMLElement;
  hud: HTMLElement;
  mission: MissionData;
  insertionId?: string;
  loadout: Loadout;
  persistResult?(result: DebriefResult): void;
  onLeave(): void;
}

export function mountMissionSession({
  app, hud, mission, insertionId, loadout, persistResult, onLeave,
}: MissionSessionOptions) {
  const lifecycle = new AbortController();
  const listen = { signal: lifecycle.signal };
  const initialBindings = resolveBindings(getSettings().keybindings);
  const input = createInput(initialBindings);
  input.enabled = false;
  input.attach(window, listen);

  const game = createGame({ config, input, mission, insertionId, loadout });
  let listenerPose = { ...game.viewPose(), floor: floorAt(game.world, game.player.pos.y) };
  const audio = createAudio(game.events, () => listenerPose, { getSettings });
  audio.setAmbience({ emitters: game.world.map.ambientEmitters });

  const sceneRuntime = createSceneRuntime(app, game, mission);
  let last = performance.now();
  const deploymentEnded = () => Boolean(persistResult && game.missionRunner?.outcome);
  const debugCheats = Boolean(import.meta.env.DEV && !persistResult);
  const pauseMenu = mountPauseMenu({
    hud, canvas: sceneRuntime.canvas, mission, deployed: Boolean(persistResult), input, initialBindings,
    deploymentEnded, debugCheats,
    applySettings(snapshot) {
      game.player.applySettings(snapshot);
      sceneRuntime.setFov(snapshot.fov);
    },
    unlockAudio() { void audio.unlock(); },
    onLockChange() { last = performance.now(); },
    leaveForHub,
  });
  const hudBridge = mountHudBridge({
    hud, game, mission, bindingLabel: pauseMenu.bindingLabel, leaveForHub, persistResult,
    onDeploymentEnded: pauseMenu.endDeployment,
  });

  const debugKeys: Record<string, () => unknown> = {};
  if (import.meta.env.DEV) debugKeys.F3 = hudBridge.toggleDebug;
  if (debugCheats) {
    Object.assign(debugKeys, {
      F2: () => game.debug.spawnEnemy({ facing: 'away' }),
      F4: () => game.debug.toggleGod(),
      F6: () => game.debug.clearEnemies(),
      F7: () => game.debug.spawnEnemy({ facing: 'player' }),
      F8: () => game.debug.nextAnchor(),
    });
  }
  window.addEventListener('keydown', event => {
    if (!pauseMenu.locked || !Object.hasOwn(debugKeys, event.code)) return;
    event.preventDefault();
    debugKeys[event.code]();
  }, listen);

  const stepper = createFixedStep({ step: game.dt, maxFrameSeconds: config.game.maxFrameSeconds });
  let fps = 0;
  function frame(now: number): void {
    const frameSeconds = Math.min(Math.max(0, (now - last) / 1000), config.game.maxFrameSeconds);
    last = now;
    if (frameSeconds > 0) fps = fps * 0.95 + (1 / frameSeconds) * 0.05;
    const look = input.consumeLook();
    const locked = pauseMenu.locked;
    if (locked && !deploymentEnded()) game.look(look.x, look.y);
    const alpha = stepper.advance(locked ? frameSeconds : 0, dt => {
      if (!deploymentEnded()) game.update(dt);
    });
    if (lifecycle.signal.aborted) return;
    const pose = game.viewPose(alpha);
    listenerPose = { ...pose, floor: floorAt(game.world, game.player.pos.y) };
    audio.update();
    hudBridge.update(pose, pauseMenu.locked, fps);
    sceneRuntime.render(pose, frameSeconds);
    animationFrame = requestAnimationFrame(frame);
  }
  let animationFrame = requestAnimationFrame(frame);

  const { scene, camera, renderer } = sceneRuntime;
  const debug = { game, scene, camera, renderer, input, audio };
  window.__game = debug;

  function dispose(): void {
    if (lifecycle.signal.aborted) return;
    cancelAnimationFrame(animationFrame);
    lifecycle.abort();
    pauseMenu.dispose();
    hudBridge.dispose();
    game.missionRunner?.dispose();
    void audio.dispose();
    sceneRuntime.dispose();
    game.events.clear();
    if (window.__game === debug) delete window.__game;
  }

  function leaveForHub(): void {
    if (lifecycle.signal.aborted) return;
    dispose();
    onLeave();
  }

  return { dispose };
}
