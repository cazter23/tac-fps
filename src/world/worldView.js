// BROWSER SIDE: draws the world's boxes, the ground grid, night lighting and fog.
// Reads the world built by world/blocks.js; never changes it. Created by main.js.
import * as THREE from 'three';

export function createWorldView(scene, world, render) {
  const c = render.colors;
  const l = render.lights;

  scene.background = new THREE.Color(render.clearColor);
  scene.fog = new THREE.Fog(render.clearColor, render.fog.near, render.fog.far);

  scene.add(new THREE.HemisphereLight(l.hemiSky, l.hemiGround, l.hemiIntensity));
  const moon = new THREE.DirectionalLight(l.moonColor, l.moonIntensity);
  moon.position.set(l.moonDirection.x, l.moonDirection.y, l.moonDirection.z);
  scene.add(moon);

  const materials = {
    ground: new THREE.MeshLambertMaterial({ color: c.ground }),
    wall: new THREE.MeshLambertMaterial({ color: c.wall }),
    interior: new THREE.MeshLambertMaterial({ color: c.interior }),
    roof: new THREE.MeshLambertMaterial({ color: c.roof }),
    prop: new THREE.MeshLambertMaterial({ color: c.prop }),
  };
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const group = new THREE.Group();
  for (const b of world.boxes) {
    if (b.kind === 'door') continue;   // drawn (and hidden when open) by doors/doorView
    const mesh = new THREE.Mesh(unitBox, materials[b.kind] ?? materials.wall);
    mesh.scale.set(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z);
    mesh.position.set((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    group.add(mesh);
  }
  // 1 m grid: lets you read your speed and distances in the gray box.
  const grid = new THREE.GridHelper(world.size, world.size, c.grid, c.grid);
  grid.position.y = 0.003;
  group.add(grid);

  scene.add(group);
  return { group };
}
