// BROWSER SIDE ONLY: renderer, scene, camera, input, pointer lock, HUD, the loop.
// No gameplay logic here — that lives in src/game/ and is built by createGame().
// The *View.ts modules draw game state; they're created here and never change the game.
import * as THREE from 'three';
import type { KeyBindings } from './types/common.ts';
import type { MissionData } from './types/mission.ts';
import type { PlayerCameraPose } from './types/player.ts';
import type { DebriefResult, DeploymentRecord, Settings } from './types/progression.ts';
import { createAudio, type AudioController } from './audio/audioPlayer.ts';
import { createSettings, getSettings } from './settings/settings.ts';
import { resolveBindings } from './settings/bindings.ts';
import { mountSettings } from './ui/settings.ts';
import { mountHud } from './ui/hud.ts';
import { starterLoadout } from './config/loadout.ts';
import { config } from './config/index.ts';
import { createGame, type Game } from './game/createGame.ts';
import { createDeploymentStore } from './mission/deployment.ts';
import { loadMission } from './mission/loadMission.ts';
import { scoreRun } from './progression/scoring.ts';
import { deploymentBlock } from './config/maps/index.ts';
import { createFixedStep } from './core/loop.ts';
import { createInput, type BrowserInput } from './core/input.ts';
import { createWorldView } from './world/worldView.ts';
import { floorAt } from './world/blocks.ts';
import { createHitMarksView } from './weapons/hitMarksView.ts';
import { createViewModel } from './weapons/viewModel.ts';
import { createEnemyView } from './enemies/enemyView.ts';
import { createDoorView } from './world/doorView.ts';
import { createCivilianView } from './enemies/civilianView.ts';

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

const app = document.getElementById('app')!;
const hud = document.getElementById('hud')!;
const hubUrl = new URL('./src/ui/index.html', window.location.href);
const deployments = createDeploymentStore();
const deployment = deployments.read() as DeploymentRecord | null;
const lifecycle = new AbortController();
const listen = { signal: lifecycle.signal };
let animationFrame = 0;
let disposed = false;

// --- renderer, scene, camera -------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, config.render.maxPixelRatio));
renderer.setSize(window.innerWidth, window.innerHeight);
app.appendChild(renderer.domElement);
const canvas = renderer.domElement;

const scene = new THREE.Scene();
// Metres, +Y up, yaw 0 faces −Z (see ARCHITECTURE.md → Coordinates & conventions).
const camera = new THREE.PerspectiveCamera(
  config.render.fov,
  window.innerWidth / window.innerHeight,
  config.render.near,
  config.render.far,
);
camera.rotation.order = 'YXZ';   // yaw, then pitch, then roll (lean)
scene.add(camera);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}, listen);

// --- game + views ------------------------------------------------------------------
const settings = createSettings();
let bindings: KeyBindings = resolveBindings(getSettings().keybindings);
const input = createInput(bindings);
input.enabled = false;           // until the pointer is locked
input.attach(window, listen);

const mouseLabels: Record<string, string> = { Mouse0: 'Left click', Mouse1: 'Middle click', Mouse2: 'Right click' };
function bindingLabel(action: string): string {
  const codes = bindings[action] ?? [];
  const labels = codes.map((code) => mouseLabels[code] ?? code.replace(/^(Key|Digit)/, '')
    .replace(/^(Shift|Control|Alt|Meta)(Left|Right)$/, '$1'));
  return [...new Set(labels)].join('/') || 'Unbound';
}
// Direct play (no deployment from the hub): ?mission=<id> loads any mission whose map builds,
// ?insertion=<id> picks its entry point. Without them it is the dev mission.
const query = new URLSearchParams(window.location.search);
const requestedMission = query.get('mission');
const mission: MissionData = loadMission(deployment?.missionId
  ?? (requestedMission !== null && Object.hasOwn(config.missions, requestedMission) ? requestedMission : config.game.devMission));
if (deployment ? deploymentBlock(mission) : !Object.hasOwn(config.maps, mission.mapId)) {
  throw new Error('This mission is unavailable');
}
const requestedInsertion = query.get('insertion');
const insertionId = deployment?.insertionId
  ?? mission.insertionPoints.find(point => point.id === requestedInsertion)?.id;
const game = createGame({ config, input, mission, insertionId, loadout: deployment?.loadout ?? starterLoadout });
document.title = mission.name + ' · Tac FPS';

let listenerPose = { ...game.viewPose(), floor: floorAt(game.world, game.player.pos.y) };
const audio = createAudio(game.events, () => listenerPose, { getSettings });
audio.setAmbience({ emitters: game.world.map.ambientEmitters });

createWorldView(scene, game.world, config.render);
createHitMarksView(scene, game.events, config.render.hitMarks);
const viewModel = createViewModel(camera, game, config.render, config.assets, lifecycle.signal);
const enemyView = createEnemyView(scene, game);
const doorView = createDoorView(scene, game.doors, config.render);
const civilianView = createCivilianView(scene, game);

const { radius } = config.game.extraction;
const marker = config.render.extractionMarker;
const extraction = mission.extractionPoint.position;
const extractionRing = new THREE.Mesh(
  new THREE.RingGeometry(radius - marker.width, radius, marker.segments),
  new THREE.MeshBasicMaterial({ color: marker.color }),
);
extractionRing.rotation.x = -Math.PI / 2;
extractionRing.position.set(extraction.x, extraction.y + marker.height, extraction.z);
scene.add(extractionRing);

// --- pointer lock --------------------------------------------------------------------
const overlay = el('div', 'overlay', `
  <div class="title"></div>
  <div class="hint"></div>
  <div class="keys"><div class="movement"></div><div class="combat"></div>
  Debug: F2 spawn guard ahead (unaware) · F7 spawn guard (hostile) · F4 god mode · F6 clear guards · F3 readout · F8 jump to next map anchor</div>`);
overlay.querySelector('.title')!.textContent = mission.name;
overlay.querySelector('.hint')!.textContent = 'Click to play · ' + mission.briefingText;
function refreshHints(): void {
  const move = ['move-forward', 'move-left', 'move-back', 'move-right'].map(bindingLabel).join(' ');
  overlay.querySelector('.movement')!.textContent = [
    `${move} move`, `${bindingLabel('slow-walk')} slow-walk`, `${bindingLabel('crouch')} crouch`,
    `${bindingLabel('lean-left')} / ${bindingLabel('lean-right')} lean`, `${bindingLabel('vault')} vault`,
  ].join(' · ');
  overlay.querySelector('.combat')!.textContent = [
    `${bindingLabel('fire')} fire`, `${bindingLabel('fire-mode')} semi/auto`,
    `${bindingLabel('reload')} ${deployment ? 'reload' : 'reload or restart'}`,
    `${bindingLabel('interact')} recruit hostage or use door`,
    `${bindingLabel('switch-weapon')} switch weapon`,
    `${bindingLabel('kick')} kick door`, 'Esc pause',
  ].join(' · ');
  if (!deployment) resultScreen.querySelector('.hint')!.textContent = 'Press ' + bindingLabel('reload') + ' to restart';
}
const settingsButton = el('button', 'button', 'Settings');
settingsButton.type = 'button';
const hubButton = el('button', 'button secondary', 'Operations room');
hubButton.type = 'button';
hubButton.addEventListener('click', event => {
  event.stopPropagation();
  leaveForHub();
}, listen);
overlay.append(settingsButton, hubButton);
hud.appendChild(overlay);
const settingsPanel = el('div', 'pause-settings');
settingsPanel.hidden = true;

let locked = false;
let last = performance.now();
async function lockPointer(): Promise<void> {
  if (disposed || (deployment && game.missionRunner?.outcome)) return;
  void audio.unlock();
  applySettings(getSettings());
  try {
    await canvas.requestPointerLock({ unadjustedMovement: true });   // raw mouse where supported
  } catch {
    if (!disposed) {
      try { await canvas.requestPointerLock(); } catch { /* user can click again */ }
    }
  }
}
overlay.addEventListener('click', lockPointer, listen);
canvas.addEventListener('click', () => { if (!locked) void lockPointer(); }, listen);
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
  input.releaseAll();
  input.enabled = locked;
  last = performance.now();
  overlay.style.display = locked || (deployment && game.missionRunner?.outcome) ? 'none' : 'flex';
}, listen);
window.addEventListener('contextmenu', (e) => e.preventDefault(), listen);

// --- HUD -----------------------------------------------------------------------------
hud.appendChild(el('div', 'crosshair'));
const missionHud = mountHud(hud);
const health = el('div', 'health');
hud.appendChild(health);
const hurt = el('div', 'hurt');
hud.appendChild(hurt);
const resultScreen = el('div', 'dead', '<div class="title"></div><div class="recap"></div><div class="hint"></div>');
const resultTitle = resultScreen.querySelector('.title')!;
const resultRecap = resultScreen.querySelector('.recap')!;
const debriefButton = el('button', 'button', 'View debrief');
debriefButton.type = 'button';
if (deployment) resultScreen.append(debriefButton);
hud.append(resultScreen, settingsPanel);

function applySettings(snapshot: Settings): void {
  const nextBindings = resolveBindings(snapshot.keybindings);
  if (JSON.stringify(nextBindings) !== JSON.stringify(bindings)) {
    bindings = nextBindings;
    input.setBindings(bindings);
  }
  game.player.applySettings(snapshot);
  camera.fov = snapshot.fov;
  camera.updateProjectionMatrix();
  refreshHints();
}
applySettings(getSettings());

const liveSettings = {
  getSettings,
  updateSettings(patch: Partial<Settings>): Settings {
    const snapshot = settings.updateSettings(patch);
    applySettings(snapshot);
    return snapshot;
  },
  resetBindings(): Settings {
    const snapshot = settings.resetBindings();
    applySettings(snapshot);
    return snapshot;
  },
};

function closeSettings(): void {
  settingsPanel.hidden = true;
  overlay.style.display = 'flex';
  settingsButton.focus();
}

settingsButton.addEventListener('click', event => {
  event.stopPropagation();
  mountSettings(settingsPanel, { settings: liveSettings, profile: null });
  const back = el('button', 'button back-to-game', 'Back to game');
  back.type = 'button';
  back.addEventListener('click', closeSettings, listen);
  settingsPanel.prepend(back);
  overlay.style.display = 'none';
  settingsPanel.hidden = false;
  back.focus();
}, listen);

game.events.on('player-damaged', () => {
  hurt.style.transition = 'none';
  hurt.style.opacity = '1';
  void hurt.offsetWidth;                       // restart the fade
  hurt.style.transition = 'opacity 0.7s ease-out';
  hurt.style.opacity = '0';
});
let result: DebriefResult | undefined = deployment?.result;
function saveResult(): boolean {
  try {
    if (!result) throw new Error('Missing debrief result');
    deployments.finish(deployment!.id, result);
    resultScreen.querySelector('.hint')!.textContent = '';
    debriefButton.textContent = 'View debrief';
    return true;
  } catch {
    resultScreen.querySelector('.hint')!.textContent = 'Could not save the result. Try again.';
    debriefButton.textContent = 'Retry result save';
    return false;
  }
}
debriefButton.addEventListener('click', () => { if (saveResult()) leaveForHub(); }, listen);
game.events.on('mission-ended', ({ outcome }) => {
  const success = outcome === 'success';
  const titles = mission.resultTitles;
  const reason = game.missionRunner?.failureReason ?? null;
  resultTitle.textContent = (reason ? titles?.[reason] : undefined) ?? titles?.[outcome]
    ?? (success ? 'Operation successful' : 'Operation failed');
  resultRecap.textContent = success ? '' : game.missionRunner?.deathRecap?.text ?? '';
  resultScreen.classList.toggle('success', success);
  resultScreen.style.display = 'flex';
  if (deployment) {
    result = { ...scoreRun(game.missionRunner!.stats), consumablesUsed: { ...game.consumablesUsed } };
    saveResult();
    overlay.style.display = 'none';
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    debriefButton.focus();
  }
});
let lastPlayerNoise: { loudness: number; time: number } | undefined;
game.events.on('sound', sound => {
  if (sound.source === 'player') lastPlayerNoise = { loudness: sound.loudness, time: game.time };
});
game.events.on('player-respawned', () => {
  resultScreen.style.display = 'none';
  lastPlayerNoise = undefined;
});
const debug = el('div', 'debug');
debug.style.display = 'none';
hud.appendChild(debug);

// Debug keys (raw codes are allowed here, and only here). The logic is in game.debug.
window.addEventListener('keydown', (e) => {
  if (!settingsPanel.hidden && e.code === 'Escape' && !e.defaultPrevented) closeSettings();
  if (!locked) return;
  const debugKeys: Record<string, () => unknown> = {
    F2: () => game.debug.spawnEnemy({ facing: 'away' }),      // an unaware guard ahead
    F7: () => game.debug.spawnEnemy({ facing: 'player' }),    // a guard already looking at you
    F4: () => game.debug.toggleGod(),
    F6: () => game.debug.clearEnemies(),
    F8: () => game.debug.nextAnchor(),                        // MapGraph maps: hop between authored anchors
  };
  if (debugKeys[e.code]) {
    e.preventDefault();
    debugKeys[e.code]();
  }
  if (e.code === 'F3') {
    e.preventDefault();
    debug.style.display = debug.style.display === 'none' ? 'block' : 'none';
  }
}, listen);

function updateHud(pose: PlayerCameraPose): void {
  const runner = game.missionRunner!;
  const { pos } = game.player;
  const distance = Math.round(Math.hypot(extraction.x - pos.x, extraction.z - pos.z));
  const recruit = locked && runner.phase === 'op' && game.civilians.recruitTarget(game.player);
  const w = game.weapon;
  const remainingNoise = lastPlayerNoise
    ? Math.max(0, 1 - (game.time - lastPlayerNoise.time) / config.render.hudNoiseFadeSeconds)
      * Math.min(1, lastPlayerNoise.loudness / config.audio.loudness.gunshot)
    : 0;
  missionHud.update({
    phase: runner.phase,
    alertLevel: runner.alertLevel,
    radioLine: runner.radioLine,
    objectives: runner.objectives.map(({ id, label, state }) => ({ id, label: label ?? id, state })),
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
      `pos   ${p.pos.x.toFixed(2)} ${p.pos.y.toFixed(2)} ${p.pos.z.toFixed(2)}  floor ${listenerPose.floor}${game.debug.anchor ? '  @ ' + game.debug.anchor : ''}`,
      `speed ${p.speed.toFixed(2)} m/s`,
      `stance ${p.stance()}${p.onGround ? '' : ' (air)'}`,
      `lean  ${p.lean.toFixed(2)}  reach ${p.leanReach.toFixed(2)} m`,
      `yaw   ${(p.yaw * 180 / Math.PI).toFixed(0)}°  pitch ${(p.pitch * 180 / Math.PI).toFixed(0)}°`,
      `fps   ${fps.toFixed(0)}`,
      ...game.enemies.list.map((e) => `${e.id}  ${e.state}  hp ${e.health}`),
    ].join('\n');
  }
}

// --- the loop --------------------------------------------------------------------------
const stepper = createFixedStep({ step: game.dt, maxFrameSeconds: config.game.maxFrameSeconds });

function render(alpha: number, frameSeconds: number): void {
  const pose = game.viewPose(alpha);
  listenerPose = { ...pose, floor: floorAt(game.world, game.player.pos.y) };
  audio.update();
  camera.position.set(pose.x, pose.y, pose.z);
  camera.rotation.set(pose.pitch, pose.yaw, pose.roll);
  viewModel.update(frameSeconds);
  enemyView.update(frameSeconds);
  doorView.update();
  civilianView.update(frameSeconds);
  updateHud(pose);
  renderer.render(scene, camera);
}

let fps = 0;
function frame(now: number): void {
  const frameSeconds = Math.min(Math.max(0, (now - last) / 1000), config.game.maxFrameSeconds);
  last = now;
  if (frameSeconds > 0) fps = fps * 0.95 + (1 / frameSeconds) * 0.05;
  const look = input.consumeLook();          // look first, then the fixed ticks, then render
  if (locked) game.look(look.x, look.y);
  const alpha = stepper.advance(locked ? frameSeconds : 0, dt => {
    if (!deployment || !game.missionRunner?.outcome) game.update(dt);
  });
  render(alpha, frameSeconds);
  animationFrame = requestAnimationFrame(frame);
}
animationFrame = requestAnimationFrame(frame);

// Test/debug hook: poke the running game from the console or a browser test.
window.__game = { game, scene, camera, renderer, input, audio };

function dispose(): void {
  if (disposed) return;
  disposed = true;
  cancelAnimationFrame(animationFrame);
  lifecycle.abort();
  input.enabled = false;
  input.releaseAll();
  if (document.pointerLockElement === canvas) document.exitPointerLock();
  game.missionRunner?.dispose();
  void audio.dispose();
  game.events.clear();
  enemyView.dispose();
  civilianView.dispose();
  const resources = new Set<{ dispose(): void }>();
  scene.traverse(object => {
    const obj = object as {
      geometry?: { dispose(): void };
      isInstancedMesh?: boolean;
      material?: Record<string, unknown> | Array<Record<string, unknown>>;
    };
    if (obj.geometry) resources.add(obj.geometry);
    if (obj.isInstancedMesh) resources.add(object as unknown as { dispose(): void });
    for (const material of [obj.material].flat()) {
      if (!material) continue;
      resources.add(material as unknown as { dispose(): void });
      for (const value of Object.values(material)) {
        if ((value as { isTexture?: boolean } | null | undefined)?.isTexture) {
          resources.add(value as { dispose(): void });
        }
      }
    }
  });
  for (const resource of resources) resource.dispose();
  scene.clear();
  renderer.dispose();
  canvas.remove();
  hud.replaceChildren();
  delete window.__game;
}

function leaveForHub(): void {
  dispose();
  window.location.assign(hubUrl);
}

window.addEventListener('pagehide', dispose, listen);
window.addEventListener('pageshow', event => { if (event.persisted) window.location.reload(); });
if (deployment?.result) leaveForHub();

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, html = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.innerHTML = html;
  return node;
}
