// BROWSER SIDE: draws civilians (a plain pale figure, shorter when cowering, toppled when dead).
// Reads game state and listens to g.events; never changes the game.
import * as THREE from 'three';

const COLOURS = { calm: 0x6f8f8a, cower: 0x8fb3ad, dead: 0x2c3a38 };

export function createCivilianView(scene, game) {
  const views = new Map();   // civilian.id -> { civilian, group, body, fall }
  const events = game.events;
  const bodyGeo = new THREE.CapsuleGeometry(0.28, 1.1, 4, 10);
  const headGeo = new THREE.SphereGeometry(0.16, 10, 8);
  const headMat = new THREE.MeshLambertMaterial({ color: 0x9b8a76 });
  const pose = game.config.render.civilianSurrender;
  const sleeveGeo = new THREE.CylinderGeometry(pose.armRadius, pose.armRadius, 1, 8);
  const handGeo = new THREE.SphereGeometry(pose.handRadius, 8, 6);
  const up = new THREE.Vector3(0, 1, 0);

  function addSleeve(parent, start, end, material) {
    const sleeve = new THREE.Mesh(sleeveGeo, material);
    const direction = end.clone().sub(start);
    sleeve.position.copy(start).lerp(end, 0.5);
    sleeve.scale.y = direction.length();
    sleeve.quaternion.setFromUnitVectors(up, direction.normalize());
    parent.add(sleeve);
  }

  function add(civilian) {
    if (views.has(civilian.id)) return;
    const group = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, new THREE.MeshLambertMaterial({ color: COLOURS.calm }));
    body.position.y = 0.83;
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.y = 1.5;
    const arms = new THREE.Group();
    arms.name = 'raised-hands';
    arms.visible = false;
    for (const side of [-1, 1]) {
      const [shoulder, elbow, handPosition] = [pose.shoulder, pose.elbow, pose.hand]
        .map(([x, y, z]) => new THREE.Vector3(side * x, y, z));
      addSleeve(arms, shoulder, elbow, body.material);
      addSleeve(arms, elbow, handPosition, body.material);
      const hand = new THREE.Mesh(handGeo, headMat);
      hand.position.copy(handPosition);
      arms.add(hand);
    }
    group.add(body, head, arms);
    scene.add(group);
    views.set(civilian.id, { civilian, group, body, arms, fall: 0 });
  }

  function remove(civilian) {
    const v = views.get(civilian.id);
    if (!v) return;
    scene.remove(v.group);
    v.body.material.dispose();
    views.delete(civilian.id);
  }

  for (const c of game.civilians.list) add(c);
  events.on('civilian-spawned', ({ civilian }) => add(civilian));
  events.on('civilian-removed', ({ civilian }) => remove(civilian));

  return {
    dispose() {
      for (const { civilian } of views.values()) remove(civilian);
      for (const resource of [bodyGeo, headGeo, headMat, sleeveGeo, handGeo]) resource.dispose();
    },
    update(frameSeconds) {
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
          v.fall = Math.min(1, v.fall + frameSeconds * 3);
          v.group.scale.y = 1;
          v.group.rotation.x = -v.fall * (Math.PI / 2);
          v.group.position.y = c.position.y + 0.3 * v.fall;
        }
      }
    },
  };
}
