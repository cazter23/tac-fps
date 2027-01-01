// BROWSER SIDE: draws the world's boxes, the ground grid, night lighting and fog.
// Reads the world built by world/blocks.ts; never changes it. Created by browser/sceneRuntime.ts.
//
// The static boxes are batched: one InstancedMesh (one draw call) per box kind, however many
// boxes the map has. Doors move, so world/doorView.ts draws those.
import * as THREE from 'three';
import type { Box, Vec3 } from '../types/common.ts';
import type { WorldData } from '../types/world.ts';

export interface WorldViewRenderConfig {
  clearColor: number;
  fog: {
    near: number;
    far: number;
  };
  lights: {
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    moonColor: number;
    moonIntensity: number;
    moonDirection: Vec3;
  };
  colors: Record<string, number>;
}

export interface WorldView {
  group: THREE.Group;
}

export function createWorldView(
  scene: THREE.Scene,
  world: Pick<WorldData, 'staticBoxes' | 'floors' | 'stairs' | 'size'>,
  render: WorldViewRenderConfig,
): WorldView {
  const c = render.colors;
  const l = render.lights;

  scene.background = new THREE.Color(render.clearColor);
  scene.fog = new THREE.Fog(render.clearColor, render.fog.near, render.fog.far);

  scene.add(new THREE.HemisphereLight(l.hemiSky, l.hemiGround, l.hemiIntensity));
  const moon = new THREE.DirectionalLight(l.moonColor, l.moonIntensity);
  moon.position.set(l.moonDirection.x, l.moonDirection.y, l.moonDirection.z);
  scene.add(moon);

  const byKind = new Map<string, Box[]>();
  for (const b of world.staticBoxes) {
    if (b.kind === 'door') continue;   // drawn (and swung) by world/doorView.ts
    const kind = c[b.kind] === undefined ? 'wall' : b.kind;
    if (!byKind.has(kind)) byKind.set(kind, []);
    byKind.get(kind)!.push(b);
  }

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const group = new THREE.Group();
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const upright = new THREE.Quaternion();
  for (const [kind, boxes] of byKind) {
    const mesh = new THREE.InstancedMesh(unitBox, new THREE.MeshLambertMaterial({ color: c[kind] }), boxes.length);
    boxes.forEach((b, i) => {
      position.set((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2);
      scale.set(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z);
      mesh.setMatrixAt(i, matrix.compose(position, upright, scale));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.matrixAutoUpdate = false;
    mesh.name = 'world-' + kind;
    group.add(mesh);
  }

  group.add(world.floors.length === 1 && !world.stairs.length ? flatGrid(world, c.grid) : groundGrid(world, c.grid));
  scene.add(group);
  return { group };
}

// 1 m grid: lets you read your speed and distances in the gray box.
function flatGrid(world: Pick<WorldData, 'size'>, color: number): THREE.GridHelper {
  const grid = new THREE.GridHelper(world.size, world.size, color, color);
  grid.position.y = 0.003;
  return grid;
}

// The same grid on a map with floors: drawn on open ground only, so no lines hang over a
// stairwell or run through a building.
function groundGrid(world: Pick<WorldData, 'staticBoxes'>, color: number): THREE.LineSegments {
  const points: number[] = [];
  for (const b of world.staticBoxes) {
    if (b.kind !== 'ground') continue;
    const y = b.max.y + 0.003;
    for (let x = Math.ceil(b.min.x); x <= b.max.x; x++) points.push(x, y, b.min.z, x, y, b.max.z);
    for (let z = Math.ceil(b.min.z); z <= b.max.z; z++) points.push(b.min.x, y, z, b.max.x, y, z);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  return new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color }));
}
