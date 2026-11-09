// BROWSER SIDE ONLY: renderer, scene, camera, input, pointer lock, HUD, the loop.
// No gameplay logic here — that lives in src/game/ and is built by createGame().
// The *View.js modules draw game state; they're created here and never change the game.
import * as THREE from 'three';
import { config } from './config/index.js';
import { createGame } from './game/createGame.js';
import { createFixedStep } from './core/loop.js';
import { createInput } from './core/input.js';
import { createWorldView } from './world/worldView.js';
import { createHitMarksView } from './weapons/hitMarksView.js';
import { createViewModel } from './weapons/viewModel.js';
import { createEnemyView } from './enemies/enemyView.js';
import { createDoorView } from './world/doorView.js';
import { createCivilianView } from './enemies/civilianView.js';

const app = document.getElementById('app');
const hud = document.getElementById('hud');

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
});

// --- game + views ------------------------------------------------------------------
const input = createInput(config.controls);
input.enabled = false;           // until the pointer is locked
input.attach(window);

const mouseLabels = { Mouse0: 'Left click', Mouse1: 'Middle click', Mouse2: 'Right click' };
function bindingLabel(action) {
  const codes = config.controls[action] ?? [];
  const labels = codes.map((code) => mouseLabels[code] ?? code.replace(/^(Key|Digit)/, '')
    .replace(/^(Shift|Control|Alt|Meta)(Left|Right)$/, '$1'));
  return [...new Set(labels)].join('/') || 'Unbound';
}
const game = createGame({ config, input, mission: config.missions[config.game.devMission] });

createWorldView(scene, game.world, config.render);
createHitMarksView(scene, game.events, config.render.hitMarks);
const viewModel = createViewModel(camera, game, config.render, config.assets);
const enemyView = createEnemyView(scene, game);
const doorView = createDoorView(scene, game.doors, config.render);
const civilianView = createCivilianView(scene, game);

// --- pointer lock --------------------------------------------------------------------
const overlay = el('div', 'overlay', `
  <div class="title">GRAY BOX</div>
  <div class="hint">Click to play</div>
  <div class="keys"><div class="movement"></div><div class="combat"></div>
  Debug: F2 spawn guard ahead (unaware) · F7 spawn guard (hostile) · F4 god mode · F6 clear guards · F3 readout</div>`);
const move = ['move-forward', 'move-left', 'move-back', 'move-right'].map(bindingLabel).join(' ');
overlay.querySelector('.movement').textContent = [
  `${move} move`, `${bindingLabel('slow-walk')} slow-walk`, `${bindingLabel('crouch')} crouch`,
  `${bindingLabel('lean-left')} / ${bindingLabel('lean-right')} lean`, `${bindingLabel('vault')} vault`,
].join(' · ');
overlay.querySelector('.combat').textContent = [
  `${bindingLabel('fire')} fire`, `${bindingLabel('fire-mode')} semi/auto`,
  `${bindingLabel('reload')} reload or restart`, `${bindingLabel('interact')} open/close door`,
  `${bindingLabel('kick')} kick door`, 'Esc pause',
].join(' · ');
hud.appendChild(overlay);

let locked = false;
let last = performance.now();
async function lockPointer() {
  try {
    await canvas.requestPointerLock({ unadjustedMovement: true });   // raw mouse where supported
  } catch {
    try { await canvas.requestPointerLock(); } catch { /* user can click again */ }
  }
}
overlay.addEventListener('click', lockPointer);
canvas.addEventListener('click', () => { if (!locked) lockPointer(); });
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
  input.releaseAll();
  input.enabled = locked;
  last = performance.now();
  overlay.style.display = locked ? 'none' : 'flex';
});
window.addEventListener('contextmenu', (e) => e.preventDefault());

// --- HUD -----------------------------------------------------------------------------
hud.appendChild(el('div', 'crosshair'));
const ammo = el('div', 'ammo');
hud.appendChild(ammo);
const health = el('div', 'health');
hud.appendChild(health);
const hurt = el('div', 'hurt');
hud.appendChild(hurt);
const deadScreen = el('div', 'dead', '<div class="title">YOU DIED</div><div class="hint"></div>');
deadScreen.querySelector('.hint').textContent = `Press ${bindingLabel('reload')} to restart`;
hud.appendChild(deadScreen);
game.events.on('player-damaged', () => {
  hurt.style.transition = 'none';
  hurt.style.opacity = '1';
  void hurt.offsetWidth;                       // restart the fade
  hurt.style.transition = 'opacity 0.7s ease-out';
  hurt.style.opacity = '0';
});
game.events.on('player-died', () => { deadScreen.style.display = 'flex'; });
game.events.on('player-respawned', () => { deadScreen.style.display = 'none'; });
const debug = el('div', 'debug');
debug.style.display = 'none';
hud.appendChild(debug);

// Debug keys (raw codes are allowed here, and only here). The logic is in game.debug.
window.addEventListener('keydown', (e) => {
  const debugKeys = {
    F2: () => game.debug.spawnEnemy({ facing: 'away' }),      // an unaware guard ahead
    F7: () => game.debug.spawnEnemy({ facing: 'player' }),    // a guard already looking at you
    F4: () => game.debug.toggleGod(),
    F6: () => game.debug.clearEnemies(),
  };
  if (debugKeys[e.code]) {
    e.preventDefault();
    debugKeys[e.code]();
  }
  if (e.code === 'F3') {
    e.preventDefault();
    debug.style.display = debug.style.display === 'none' ? 'block' : 'none';
  }
});

function updateHud() {
  const w = game.weapon;
  const mags = `${w.mags.length} mag${w.mags.length === 1 ? '' : 's'}`;
  health.textContent = `HP ${game.health.hp}${game.health.god ? '  GOD' : ''}`;
  health.classList.toggle('low', game.health.hp <= game.health.max / 2);
  ammo.textContent = `${w.mode.toUpperCase()}   ${w.reloading() ? 'RELOADING' : `${w.ammo} / ${w.def.magazine}`}   ${mags}`;
  if (debug.style.display !== 'none') {
    const p = game.player;
    debug.textContent = [
      `pos   ${p.pos.x.toFixed(2)} ${p.pos.y.toFixed(2)} ${p.pos.z.toFixed(2)}`,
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

function render(alpha, frameSeconds) {
  const pose = game.viewPose(alpha);
  camera.position.set(pose.x, pose.y, pose.z);
  camera.rotation.set(pose.pitch, pose.yaw, pose.roll);
  viewModel.update(frameSeconds);
  enemyView.update(frameSeconds);
  doorView.update();
  civilianView.update(frameSeconds);
  updateHud();
  renderer.render(scene, camera);
}

let fps = 0;
function frame(now) {
  const frameSeconds = Math.min(Math.max(0, (now - last) / 1000), config.game.maxFrameSeconds);
  last = now;
  if (frameSeconds > 0) fps = fps * 0.95 + (1 / frameSeconds) * 0.05;
  const look = input.consumeLook();          // look first, then the fixed ticks, then render
  if (locked) game.look(look.x, look.y);
  const alpha = stepper.advance(locked ? frameSeconds : 0, (dt) => game.update(dt));
  render(alpha, frameSeconds);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Test/debug hook: poke the running game from the console or a browser test.
window.__game = { game, scene, camera, renderer, input };

function el(tag, className, html = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.innerHTML = html;
  return node;
}
