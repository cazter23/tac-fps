// BROWSER SIDE: the gun in your hands plus a muzzle flash light. Uses the weapon's model from
// config/assets.js when there is one; until it loads (or if it's missing or fails) a gray
// box stands in, so the game never waits on art. Kicks back on 'shot-fired', dips while
// reloading. Attached to the camera, so it leans with you. Created by main.js;
// update(frameSeconds) once per rendered frame.
import * as THREE from 'three';
import { damp } from '../core/math.js';
import { loadModel } from '../assets/models.js';

export function createViewModel(camera, game, render, assets, signal) {
  const views = Object.values(game.weapons).filter(Boolean)
    .map(weapon => createWeaponView(camera, game, render, assets, weapon, signal));
  return { update: dt => views.forEach(view => view.update(dt)) };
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
  flash.position.set(fit?.muzzle.x ?? 0, fit?.muzzle.y ?? 0, fit?.muzzle.z ?? -size.z / 2);
  group.add(flash);
  camera.add(group);

  if (fit?.model) {
    loadModel(fit.model).then((model) => {
      if (signal?.aborted) return;
      model.rotation.set(fit.rotation.x, fit.rotation.y, fit.rotation.z);
      model.scale.setScalar(fit.scale);
      model.position.set(fit.offset.x, fit.offset.y, fit.offset.z);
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
  let dip = 0;
  let flashLeft = 0;
  game.events.on('shot-fired', ({ weaponId: fired }) => {
    if (fired !== weaponId || game.weapon !== weapon) return;
    kick = cfg.kickBack;
    flashLeft = flashCfg.seconds;
  });

  return {
    update(dt) {
      kick = damp(kick, 0, cfg.kickRecover, dt);
      group.visible = game.weapon === weapon;
      if (!group.visible) {
        dip = 0;
        flashLeft = 0;
      }
      dip = damp(dip, weapon.reloading() ? cfg.reloadDip : 0, cfg.dipRate, dt);
      group.position.set(cfg.offset.x, cfg.offset.y - dip, cfg.offset.z + kick);
      flash.intensity = flashLeft > 0 ? flashCfg.intensity : 0;
      flashLeft -= dt;
    },
  };
}
