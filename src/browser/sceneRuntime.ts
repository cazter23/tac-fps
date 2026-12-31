import * as THREE from 'three';
import { config } from '../config/index.ts';
import type { Game } from '../game/createGame.ts';
import type { MissionData } from '../types/mission.ts';
import type { PlayerCameraPose } from '../types/player.ts';
import { createWorldView } from '../world/worldView.ts';
import { createHitMarksView } from '../weapons/hitMarksView.ts';
import { createViewModel } from '../weapons/viewModel.ts';
import { createEnemyView } from '../enemies/enemyView.ts';
import { createDoorView } from '../world/doorView.ts';
import { createCivilianView } from '../enemies/civilianView.ts';

export function createSceneRuntime(host: HTMLElement, game: Game, mission: MissionData) {
  const lifecycle = new AbortController();
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, config.render.maxPixelRatio));
  renderer.setSize(window.innerWidth, window.innerHeight);
  host.appendChild(renderer.domElement);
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
  }, { signal: lifecycle.signal });

  // Task 011 can configure the scene mood after the world view installs its default lighting and fog.
  createWorldView(scene, game.world, config.render);
  const hitMarksView = createHitMarksView(scene, game.events, config.render.hitMarks);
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

  return {
    scene,
    camera,
    renderer,
    canvas,
    setFov(fov: number): void {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    },
    render(pose: PlayerCameraPose, frameSeconds: number): void {
      camera.position.set(pose.x, pose.y, pose.z);
      camera.rotation.set(pose.pitch, pose.yaw, pose.roll);
      viewModel.update(frameSeconds);
      enemyView.update(frameSeconds);
      doorView.update();
      civilianView.update(frameSeconds);
      renderer.render(scene, camera);
    },
    dispose(): void {
      if (lifecycle.signal.aborted) return;
      lifecycle.abort();
      hitMarksView.dispose();
      viewModel.dispose();
      enemyView.dispose();
      civilianView.dispose();
      const resources = new Set<{ dispose(): void }>();
      scene.traverse(object => {
        if (object instanceof THREE.InstancedMesh) resources.add(object);
        if (object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Points) {
          if (object.geometry) resources.add(object.geometry);
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of materials) {
            if (!material) continue;
            resources.add(material);
            for (const value of Object.values(material)) {
              if (value instanceof THREE.Texture) resources.add(value);
            }
          }
        }
      });
      for (const resource of resources) resource.dispose();
      scene.clear();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
