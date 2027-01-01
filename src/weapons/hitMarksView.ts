// BROWSER SIDE: a dark mark wherever a shot hits ('shot-hit' events). Recycles the oldest
// marks past config.render.hitMarks.max. Created by browser/sceneRuntime.ts.
import * as THREE from 'three';
import type { EventBus } from '../types/events.ts';
import { createRng } from '../core/math.ts';
import { createScope } from '../game/events.ts';

export interface HitMarksConfig {
  seed: number;
  max: number;
  size: number;
  color: number;
}

export interface HitMarksView {
  mesh: THREE.InstancedMesh;
  dispose(): void;
}

export function createHitMarksView(scene: THREE.Scene, events: EventBus, cfg: HitMarksConfig): HitMarksView {
  const geometry = new THREE.PlaneGeometry(cfg.size, cfg.size);
  const material = new THREE.MeshBasicMaterial({
    color: cfg.color,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, cfg.max);
  mesh.count = 0;
  mesh.frustumCulled = false;
  scene.add(mesh);

  let next = 0;
  let rng = createRng(cfg.seed);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const spin = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const zAxis = new THREE.Vector3(0, 0, 1);

  const scope = createScope();
  scope.on(events, 'shot-hit', (hit) => {
    normal.set(hit.normal.x, hit.normal.y, hit.normal.z);
    q.setFromUnitVectors(zAxis, normal);
    spin.setFromAxisAngle(zAxis, rng() * Math.PI * 2);
    q.multiply(spin);
    pos.set(hit.point.x, hit.point.y, hit.point.z).addScaledVector(normal, 0.002);
    const s = 0.8 + rng() * 0.4;
    scale.set(s, s, s);
    m.compose(pos, q, scale);
    mesh.setMatrixAt(next, m);
    next = (next + 1) % cfg.max;
    mesh.count = Math.min(mesh.count + 1, cfg.max);
    mesh.instanceMatrix.needsUpdate = true;
  });
  scope.on(events, 'player-respawned', () => {
    next = 0;
    mesh.count = 0;
    rng = createRng(cfg.seed);
  });

  return {
    mesh,
    dispose(): void {
      scope.dispose();
      scene.remove(mesh);
      mesh.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
