// BROWSER SIDE: the gun in your hands plus a muzzle flash light. Uses the weapon's model from
// config/assets.js when there is one; until it loads (or if it's missing or fails) a gray
// box stands in, so the game never waits on art. Kicks back on 'shot-fired', dips while
// reloading. Attached to the camera, so it leans with you. Created by main.js;
// update(frameSeconds) once per rendered frame.
import * as THREE from 'three';
import { damp } from '../core/math.js';
import { loadModel } from '../assets/models.js';
import { addHands } from './viewModelHands.js';

export function createViewModel(camera, game, render, assets, signal) {
  const cfg = render.viewModel;
  const views = new Map(Object.values(game.weapons).filter(Boolean)
    .map(weapon => [weapon, createWeaponView(camera, game, render, assets, weapon, signal)]));
  let shown = game.weapon;
  let switchLower = 0;
  let lowered = 0;

  return {
    update(dt) {
      const step = dt / cfg.switchTravelSeconds;
      if (shown !== game.weapon) {
        switchLower = Math.min(1, Math.max(switchLower, lowered) + step);
        if (switchLower === 1) shown = game.weapon;
      } else {
        switchLower = Math.max(0, switchLower - step);
      }

      const duration = shown.def.reloadSeconds;
      const travel = Math.min(cfg.reloadTravelSeconds, duration / 2);
      const reloadLower = shown.reloading()
        ? Math.min(1, (duration - shown.reloadLeft) / travel, shown.reloadLeft / travel)
        : 0;
      lowered = Math.max(switchLower, reloadLower);
      const dip = cfg.lowerDistance * THREE.MathUtils.smoothstep(lowered, 0, 1);
      for (const [weapon, view] of views) view.update(dt, weapon === shown, dip);
    },
  };
}

function createWeaponView(camera, game, render, assets, weapon, signal) {
  const cfg = render.viewModel;
  const flashCfg = render.muzzleFlash;
  const weaponId = weapon.def.id;
  const fit = assets.weapons[weaponId];

  const size = fit?.standInSize ?? cfg.size;
  const group = new THREE.Group();
  const standIn = new THREE.Mesh(
    new THREE.BoxGeometry(size.x, size.y, size.z),
    new THREE.MeshLambertMaterial({ color: cfg.color }),
  );
  group.add(standIn);
  const flash = new THREE.PointLight(flashCfg.color, 0, flashCfg.distance);
  flash.position.z = -size.z / 2;
  group.add(flash);
  camera.add(group);

  if (fit?.model) {
    loadModel(fit.model).then((model) => {
      if (signal?.aborted) return;
      model.rotation.set(fit.rotation.x, fit.rotation.y, fit.rotation.z);
      model.scale.setScalar(fit.scale);
      model.position.set(fit.offset.x, fit.offset.y, fit.offset.z);
      if (fit.hands) addHands(model, fit.hands, cfg.hands);
      model.traverse((o) => { o.frustumCulled = false; });   // it's always in view; skip bounds checks
      group.remove(standIn);
      standIn.geometry.dispose();
      standIn.material.dispose();
      group.add(model);
      // Flash at the model's 'muzzle' node if it has one, else at the configured point.
      model.updateMatrixWorld(true);
      const muzzle = model.getObjectByName('muzzle');
      if (muzzle) {
        group.updateMatrixWorld(true);
        flash.position.copy(group.worldToLocal(muzzle.getWorldPosition(new THREE.Vector3())));
      } else {
        flash.position.set(fit.muzzle.x, fit.muzzle.y, fit.muzzle.z);
      }
    }).catch((err) => {
      console.warn(`[viewModel] couldn't load ${fit.model} for ${weaponId}; using the gray box.`, err);
    });
  }

  let kick = 0;
  let flashLeft = 0;
  game.events.on('shot-fired', ({ weaponId: fired }) => {
    if (fired !== weaponId || game.weapon !== weapon) return;
    kick = cfg.kickBack;
    flashLeft = flashCfg.seconds;
  });

  return {
    update(dt, visible, dip) {
      kick = damp(kick, 0, cfg.kickRecover, dt);
      group.visible = visible;
      group.position.set(cfg.offset.x, cfg.offset.y - dip, cfg.offset.z + kick);
      flash.intensity = visible && game.weapon === weapon && flashLeft > 0 ? flashCfg.intensity : 0;
      flashLeft -= dt;
    },
  };
}
