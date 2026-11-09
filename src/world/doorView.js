// BROWSER SIDE: draws the doors. A closed door is a slab in its doorway; an open door is
// simply hidden for now (M3 swings them). Reads world.doors state via 'door-changed'; never
// changes the game. Created by main.js.
import * as THREE from 'three';

export function createDoorView(scene, doors, render) {
  const material = new THREE.MeshLambertMaterial({ color: render.colors.door });
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const meshes = new Map();
  for (const d of doors.list) {
    const b = d.box;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.scale.set(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z);
    mesh.position.set((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2);
    mesh.visible = !d.open;
    scene.add(mesh);
    meshes.set(d.id, mesh);
  }
  return {
    // Called with the 'door-changed' payload.
    sync({ id, open }) {
      const mesh = meshes.get(id);
      if (mesh) mesh.visible = !open;
    },
  };
}
