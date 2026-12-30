// Browser-only placeholder gloves and sleeves. The gun's fitted transform
// carries them through recoil, lowering and camera lean.
import * as THREE from 'three';
import type { Vec3 } from '../types/common.ts';

export interface HandPose {
  position: Vec3;
  sleeveEnd: Vec3;
}

export interface ViewModelHandsConfig {
  gloveColor: number;
  sleeveColor: number;
  gloveSize: Vec3;
  cuffRadius: number;
  sleeveRadius: number;
  radialSegments: number;
  gloveHeightSegments: number;
}

export function addHands(
  model: THREE.Object3D,
  poses: Record<string, HandPose>,
  config: ViewModelHandsConfig,
): void {
  const gloves = new THREE.MeshLambertMaterial({ color: config.gloveColor, flatShading: true });
  const sleeves = new THREE.MeshLambertMaterial({ color: config.sleeveColor, flatShading: true });
  const glove = new THREE.SphereGeometry(0.5, config.radialSegments, config.gloveHeightSegments);
  const up = new THREE.Vector3(0, 1, 0);

  for (const [name, pose] of Object.entries(poses)) {
    const anchor = model.getObjectByName(name);
    const hand = new THREE.Group();
    hand.name = name + '-hand';
    const position = anchor
      ? model.worldToLocal(anchor.getWorldPosition(new THREE.Vector3()))
      : new THREE.Vector3().copy(pose.position);
    const sleeveEnd = new THREE.Vector3().copy(pose.sleeveEnd);
    const direction = position.clone().sub(sleeveEnd);
    const arm = new THREE.Mesh(
      new THREE.CylinderGeometry(config.cuffRadius, config.sleeveRadius, direction.length(), config.radialSegments),
      sleeves,
    );
    arm.position.copy(sleeveEnd).lerp(position, 0.5);
    arm.quaternion.setFromUnitVectors(up, direction.normalize());

    const palm = new THREE.Mesh(glove, gloves);
    palm.position.copy(position);
    palm.scale.copy(config.gloveSize);
    palm.quaternion.copy(arm.quaternion);
    hand.add(arm, palm);
    model.add(hand);
  }
}
