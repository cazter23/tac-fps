// BROWSER SIDE: draws civilians (a plain pale figure, unarmed; shorter and with both hands up
// when cowering, toppled when dead). Reads game state and listens to g.events; never changes the game.
import * as THREE from 'three';
import type { CivilianFigureRenderConfig } from '../config/render.ts';
import type { CivilianManager, CivilianRecord, CivilianState, EventBus } from '../types/index.ts';
import { createScope } from '../game/events.ts';

type Triple = [number, number, number];

export interface CivilianViewGame {
  events: EventBus;
  civilians: Pick<CivilianManager, 'list'>;
  config: {
    render: {
      colors: { hostage: number };
      civilianColors: { calm: number; cower: number; dead: number };
      civilianHandsUp: {
        armRadius: number;
        handRadius: number;
        shoulder: Triple;
        elbow: Triple;
        hand: Triple;
      };
      civilianFigure: CivilianFigureRenderConfig;
    };
  };
}

interface CivilianViewEntry {
  civilian: CivilianRecord;
  group: THREE.Group;
  body: THREE.Mesh<THREE.CapsuleGeometry, THREE.MeshLambertMaterial>;
  arms: THREE.Group;
  fall: number;
}

export function createCivilianView(scene: THREE.Scene, game: CivilianViewGame): { dispose(): void; update(frameSeconds: number): void } {
  const views = new Map<string, CivilianViewEntry>();   // civilian.id -> { civilian, group, body, fall }
  const events = game.events;
  const fig = game.config.render.civilianFigure;
  const bodyGeo = new THREE.CapsuleGeometry(fig.radius, fig.bodyLength, 4, 10);
  const headGeo = new THREE.SphereGeometry(fig.headRadius, 10, 8);
  const headMat = new THREE.MeshLambertMaterial({ color: fig.headColor });
  const COLOURS: Partial<Record<CivilianState, number>> & { calm: number } = game.config.render.civilianColors;
  const pose = game.config.render.civilianHandsUp;
  const sleeveGeo = new THREE.CylinderGeometry(pose.armRadius, pose.armRadius, 1, 8);
  const handGeo = new THREE.SphereGeometry(pose.handRadius, 8, 6);
  const up = new THREE.Vector3(0, 1, 0);

  // A sleeve from `start` to `end` (a unit cylinder stretched and turned along the segment).
  function sleeve(parent: THREE.Group, start: THREE.Vector3, end: THREE.Vector3, material: THREE.Material): void {
    const mesh = new THREE.Mesh(sleeveGeo, material);
    const along = end.clone().sub(start);
    mesh.position.copy(start).lerp(end, 0.5);
    mesh.scale.y = along.length();
    mesh.quaternion.setFromUnitVectors(up, along.normalize());
    parent.add(mesh);
  }

  // Both arms raised, hands empty and open by the head: hidden until the civilian cowers.
  function handsUp(material: THREE.Material): THREE.Group {
    const arms = new THREE.Group();
    arms.visible = false;
    for (const side of [-1, 1]) {
      const [shoulder, elbow, hand] = [pose.shoulder, pose.elbow, pose.hand].map(([x, y, z]) => new THREE.Vector3(side * x, y, z));
      sleeve(arms, shoulder, elbow, material);
      sleeve(arms, elbow, hand, material);
      const palm = new THREE.Mesh(handGeo, headMat);
      palm.position.copy(hand);
      arms.add(palm);
    }
    return arms;
  }

  function add(civilian: CivilianRecord): void {
    if (views.has(civilian.id)) return;
    const group = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, new THREE.MeshLambertMaterial({ color: COLOURS.calm }));
    body.position.y = fig.bodyY;
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.y = fig.headY;
    const arms = handsUp(body.material);
    group.add(body, head, arms);
    scene.add(group);
    views.set(civilian.id, { civilian, group, body, arms, fall: 0 });
  }

  function remove(civilian: CivilianRecord): void {
    const v = views.get(civilian.id);
    if (!v) return;
    scene.remove(v.group);
    v.body.material.dispose();
    views.delete(civilian.id);
  }

  const scope = createScope();
  for (const c of game.civilians.list) add(c);
  scope.on(events, 'civilian-spawned', ({ civilian }) => add(civilian));
  scope.on(events, 'civilian-removed', ({ civilian }) => remove(civilian));

  return {
    dispose(): void {
      scope.dispose();
      for (const { civilian } of views.values()) remove(civilian);
      for (const resource of [bodyGeo, headGeo, headMat, sleeveGeo, handGeo]) resource.dispose();
    },
    update(frameSeconds: number): void {
      for (const v of views.values()) {
        const c = v.civilian;
        v.group.position.set(c.position.x, c.position.y, c.position.z);
        v.group.rotation.y = c.yaw;
        const color = c.alive && c.role === 'hostage' ? game.config.render.colors.hostage
          : COLOURS[c.state] ?? COLOURS.calm;
        v.body.material.color.setHex(color);
        v.arms.visible = c.alive && c.state === 'cower';
        if (c.alive) {
          v.group.scale.y = c.height / c.def.body.height;   // crouches when cowering
        } else {
          v.fall = Math.min(1, v.fall + frameSeconds * fig.fallSpeed);
          v.group.scale.y = 1;
          v.group.rotation.x = -v.fall * (Math.PI / 2);
          v.group.position.y = c.position.y + fig.fallLift * v.fall;
        }
      }
    },
  };
}
