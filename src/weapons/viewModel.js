// BROWSER SIDE: the gun in your hands (a gray box for M1) plus a muzzle flash light.
// Kicks back on 'shot-fired', dips while reloading. Attached to the camera, so it leans
// with you. Created by main.js; update(frameSeconds) once per rendered frame.
import * as THREE from 'three';
import { damp } from '../core/math.js';

export function createViewModel(camera, game, render) {
  const cfg = render.viewModel;
  const flashCfg = render.muzzleFlash;

  const group = new THREE.Group();
  const gun = new THREE.Mesh(
    new THREE.BoxGeometry(cfg.size.x, cfg.size.y, cfg.size.z),
    new THREE.MeshLambertMaterial({ color: cfg.color }),
  );
  group.add(gun);
  const flash = new THREE.PointLight(flashCfg.color, 0, flashCfg.distance);
  flash.position.set(0, 0, -cfg.size.z / 2 - 0.05);
  group.add(flash);
  camera.add(group);

  let kick = 0;
  let dip = 0;
  let flashLeft = 0;
  game.events.on('shot-fired', () => {
    kick = cfg.kickBack;
    flashLeft = flashCfg.seconds;
  });

  return {
    update(dt) {
      kick = damp(kick, 0, cfg.kickRecover, dt);
      dip = damp(dip, game.weapon.reloading() ? cfg.reloadDip : 0, cfg.dipRate, dt);
      group.position.set(cfg.offset.x, cfg.offset.y - dip, cfg.offset.z + kick);
      flash.intensity = flashLeft > 0 ? flashCfg.intensity : 0;
      flashLeft -= dt;
    },
  };
}
