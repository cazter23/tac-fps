// BROWSER SIDE: draws the doors. Each leaf is a slab on a pivot at its hinge; update() turns the
// pivot to match the logic's door.angle every frame, so the swing you see is the swing that blocks
// you. Reads door state only; never changes the game. Created by browser/sceneRuntime.ts.
import * as THREE from 'three';
import type { DoorRecord, DoorSystem } from '../types/world.ts';
import { leafDirection } from './door.ts';

export interface DoorViewRenderConfig {
  colors: {
    door: number;
  };
}

export interface DoorView {
  update(): void;
}

export function createDoorView(scene: THREE.Scene, doors: Pick<DoorSystem, 'list'>, render: DoorViewRenderConfig): DoorView {
  const material = new THREE.MeshLambertMaterial({ color: render.colors.door });
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const pivots: { door: DoorRecord; pivot: THREE.Group }[] = [];
  for (const d of doors.list) {
    const pivot = new THREE.Group();
    pivot.position.set(d.hinge.x, d.y, d.hinge.z);
    const leaf = new THREE.Mesh(geometry, material);
    leaf.scale.set(d.width, d.height, d.thickness);
    leaf.position.set(d.width / 2, d.height / 2, 0);   // local +x runs from the hinge along the leaf
    pivot.add(leaf);
    scene.add(pivot);
    pivots.push({ door: d, pivot });
  }
  return {
    update() {
      for (const { door, pivot } of pivots) {
        const dir = leafDirection(door, door.angle);
        pivot.rotation.y = Math.atan2(-dir.z, dir.x);   // rotation.y turns local +x to (cos, 0, −sin)
      }
    },
  };
}
