// BROWSER SIDE: a dark mark wherever a shot hits ('shot-hit' events). Recycles the oldest
// marks past config.render.hitMarks.max. Created by main.js.
import * as THREE from 'three';

export function createHitMarksView(scene, events, cfg) {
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
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const spin = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const zAxis = new THREE.Vector3(0, 0, 1);

  events.on('shot-hit', (hit) => {
    normal.set(hit.normal.x, hit.normal.y, hit.normal.z);
    q.setFromUnitVectors(zAxis, normal);
    spin.setFromAxisAngle(zAxis, Math.random() * Math.PI * 2);   // cosmetic only
    q.multiply(spin);
    pos.set(hit.point.x, hit.point.y, hit.point.z).addScaledVector(normal, 0.002);
    const s = 0.8 + Math.random() * 0.4;
    scale.set(s, s, s);
    m.compose(pos, q, scale);
    mesh.setMatrixAt(next, m);
    next = (next + 1) % cfg.max;
    mesh.count = Math.min(mesh.count + 1, cfg.max);
    mesh.instanceMatrix.needsUpdate = true;
  });

  return { mesh };
}
