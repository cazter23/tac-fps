// BROWSER SIDE: draws enemies (a low-poly body, head and a rifle that reads at night) plus
// their tracers and muzzle flashes. Reads game state and listens to g.events; never changes the game.
// Body colour shows the AI state while we tune: grey idle/patrol, amber alert/investigating,
// white-hot while it is spotting you, red engaged. Corpses lie down and stay.
import * as THREE from 'three';
import type { EnemyManager, EnemyRecord, EnemyState, EventBus } from '../types/index.ts';
import { createScope } from '../game/events.ts';

type Triple = [number, number, number];

export interface GuardRifleRenderConfig {
  color: number;
  emissive: number;
  offset: Triple;
  readyYaw: number;
  readyPitch: number;
  muzzleZ: number;
  parts: { size: Triple; offset: Triple }[];
}

export interface EnemyViewGame {
  events: EventBus;
  enemies: Pick<EnemyManager, 'list'>;
  config: {
    render: {
      guardRifle: GuardRifleRenderConfig;
    };
  };
}

interface EnemyViewEntry {
  enemy: EnemyRecord;
  group: THREE.Group;
  body: THREE.Mesh<THREE.CapsuleGeometry, THREE.MeshLambertMaterial>;
  gun: THREE.Group;
  flash: THREE.PointLight;
  flashLeft: number;
  fall: number;
}

interface TracerEntry {
  line: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  left: number;
}

const STATE_COLOURS: Record<EnemyState, number> = {
  idle: 0x58606a,
  patrol: 0x66707a,
  alert: 0xd6a02a,
  investigate: 0xd6a02a,
  search: 0xb08a3a,
  return: 0x66707a,
  engage: 0xc8372d,
  dead: 0x2c2f33,
};
const SPOTTING = 0xe8e2c8;
const TRACER_SECONDS = 0.07;
const FLASH_SECONDS = 0.05;

export function createEnemyView(scene: THREE.Scene, game: EnemyViewGame): { dispose(): void; update(frameSeconds: number): void } {
  const views = new Map<string, EnemyViewEntry>();   // enemy.id -> { enemy, group, body, flash, fall }
  const tracers: TracerEntry[] = [];        // { line, left }
  const events = game.events;

  const bodyGeo = new THREE.CapsuleGeometry(0.3, 1.2, 4, 10);   // 1.8 m in total
  const headGeo = new THREE.SphereGeometry(0.17, 10, 8);
  const rifle = game.config.render.guardRifle;
  const rifleGeos = rifle.parts.map(({ size }) => new THREE.BoxGeometry(...size));
  const gunMat = new THREE.MeshLambertMaterial({ color: rifle.color, emissive: rifle.emissive });
  const headMat = new THREE.MeshLambertMaterial({ color: 0x8a7a66 });
  const tracerMat = new THREE.LineBasicMaterial({ color: 0xffd27a });

  function add(enemy: EnemyRecord): void {
    if (views.has(enemy.id)) return;
    const group = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, new THREE.MeshLambertMaterial({ color: STATE_COLOURS.idle }));
    body.position.y = 0.9;
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.y = 1.62;
    const gun = new THREE.Group();
    gun.rotation.order = 'YXZ';   // turn, then tip the muzzle down
    gun.position.set(...rifle.offset);
    rifle.parts.forEach(({ offset }, i) => {
      const part = new THREE.Mesh(rifleGeos[i], gunMat);
      part.position.set(...offset);
      gun.add(part);
    });
    const flash = new THREE.PointLight(0xffc870, 0, 6);
    flash.position.z = rifle.muzzleZ;
    gun.add(flash);
    group.add(body, head, gun);
    scene.add(group);
    views.set(enemy.id, { enemy, group, body, gun, flash, flashLeft: 0, fall: 0 });
  }

  function remove(enemy: EnemyRecord): void {
    const v = views.get(enemy.id);
    if (!v) return;
    scene.remove(v.group);
    v.body.material.dispose();
    views.delete(enemy.id);
  }

  const scope = createScope();
  for (const e of game.enemies.list) add(e);
  scope.on(events, 'enemy-spawned', ({ enemy }) => add(enemy));
  scope.on(events, 'enemy-removed', ({ enemy }) => remove(enemy));

  scope.on(events, 'enemy-shot', ({ enemyId, origin, end }) => {
    const v = views.get(enemyId);
    if (v) { v.flash.intensity = 6; v.flashLeft = FLASH_SECONDS; }
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(origin.x, origin.y - 0.2, origin.z),
      new THREE.Vector3(end.x, end.y, end.z),
    ]);
    const line = new THREE.Line(geo, tracerMat);
    line.frustumCulled = false;
    scene.add(line);
    tracers.push({ line, left: TRACER_SECONDS });
  });
  function removeTracer(index: number): void {
    const { line } = tracers[index];
    scene.remove(line);
    line.geometry.dispose();
    tracers.splice(index, 1);
  }
  scope.on(events, 'player-respawned', () => {
    while (tracers.length) removeTracer(tracers.length - 1);
  });

  return {
    dispose(): void {
      scope.dispose();
      for (const { enemy } of views.values()) remove(enemy);
      while (tracers.length) removeTracer(tracers.length - 1);
      for (const resource of [bodyGeo, headGeo, ...rifleGeos, gunMat, headMat, tracerMat]) resource.dispose();
    },
    update(frameSeconds: number): void {
      for (const v of views.values()) {
        const e = v.enemy;
        v.group.position.set(e.position.x, e.position.y, e.position.z);
        v.group.rotation.y = e.yaw;
        const levelled = e.alive && e.state === 'engage';   // levelled only to shoot
        v.gun.rotation.y = levelled ? 0 : rifle.readyYaw;
        v.gun.rotation.x = levelled ? 0 : rifle.readyPitch;
        const spotting = e.alive && e.state !== 'engage' && e.reaction.started();
        v.body.material.color.setHex(spotting ? SPOTTING : (STATE_COLOURS[e.state] ?? STATE_COLOURS.idle));
        if (!e.alive) {
          v.fall = Math.min(1, v.fall + frameSeconds * 3);
          v.group.rotation.x = -v.fall * (Math.PI / 2);          // topple backwards
          v.group.position.y = e.position.y + 0.3 * v.fall;
        }
        if (v.flashLeft > 0) {
          v.flashLeft -= frameSeconds;
          if (v.flashLeft <= 0) v.flash.intensity = 0;
        }
      }
      for (let i = tracers.length - 1; i >= 0; i--) {
        tracers[i].left -= frameSeconds;
        if (tracers[i].left <= 0) removeTracer(i);
      }
    },
  };
}
