// BROWSER SIDE ONLY: renderer, scene, camera, input, HUD, audio, the loop.
// No gameplay logic here — that lives in src/game/ and is built by createGame().
import * as THREE from 'three';
import { config } from './config/index.js';
import { createGame } from './game/createGame.js';
import { createFixedStep } from './core/loop.js';
import { createInput } from './core/input.js';

const app = document.getElementById('app');

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, config.render.maxPixelRatio));
renderer.setSize(window.innerWidth, window.innerHeight);
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(config.render.clearColor);

// Metres, +Y up, yaw 0 faces −Z (see ARCHITECTURE.md → Coordinates & conventions).
const camera = new THREE.PerspectiveCamera(
  config.render.fov,
  window.innerWidth / window.innerHeight,
  config.render.near,
  config.render.far,
);
camera.rotation.order = 'YXZ';   // yaw then pitch, FPS-style
scene.add(camera);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const game = createGame({ config });
const input = createInput(config.controls);
input.attach(window);

const stepper = createFixedStep({ step: game.dt, maxFrameSeconds: config.game.maxFrameSeconds });

function render(_alpha) {
  renderer.render(scene, camera);
}

let last = performance.now();
function frame(now) {
  const frameSeconds = (now - last) / 1000;
  last = now;
  input.consumeLook();   // look input is read once per frame, before the fixed ticks (unused until M1)
  const alpha = stepper.advance(frameSeconds, (dt) => game.update(dt));
  render(alpha);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Test/debug hook: poke the running game from the console or a browser test.
window.__game = { game, scene, camera, renderer, input };
