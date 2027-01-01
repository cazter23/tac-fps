// BROWSER SIDE: the gun in your hands plus a muzzle flash light. Uses the weapon's model from
// config/assets.ts when there is one; until it loads (or if it's missing or fails) a gray
// box stands in, so the game never waits on art. Kicks back on 'shot-fired', dips while
// reloading. Attached to the camera, so it leans with you. Created by browser/sceneRuntime.ts;
// update(frameSeconds) once per rendered frame.
import * as THREE from 'three';
import type { Vec3 } from '../types/common.ts';
import type { EventBus } from '../types/events.ts';
import { damp } from '../core/math.ts';
import { disposeOwnedResources, loadModel } from '../assets/models.ts';
import { createScope } from '../game/events.ts';
import { addHands, type HandPose, type ViewModelHandsConfig } from './viewModelHands.ts';
import type { WeaponState } from './weaponState.ts';

export interface ViewModelConfig {
  offset: Vec3;
  size: Vec3;
  color: number;
  kickBack: number;
  kickRecover: number;
  lowerDistance: number;
  reloadTravelSeconds: number;
  switchTravelSeconds: number;
  hands: ViewModelHandsConfig;
}

export interface MuzzleFlashConfig {
  color: number;
  intensity: number;
  distance: number;
  seconds: number;
}

export interface ViewModelRenderConfig {
  viewModel: ViewModelConfig;
  muzzleFlash: MuzzleFlashConfig;
}

export interface WeaponAssetFit {
  model: string | null;
  scale: number;
  rotation: Vec3;
  offset: Vec3;
  muzzle: Vec3;
  hands?: Record<string, HandPose>;
  standInSize?: Vec3;
}

export interface ViewModelAssetsConfig {
  weapons: Record<string, WeaponAssetFit | undefined>;
}

export type ViewModelWeapon = Pick<WeaponState, 'def' | 'reloading' | 'reloadLeft'>;

export interface ViewModelGame {
  weapons: Record<string, ViewModelWeapon | null | undefined>;
  weapon: ViewModelWeapon;
  events: EventBus;
}

export interface ViewModel {
  update(dt: number): void;
  dispose(): void;
}

interface SingleWeaponView {
  update(dt: number, visible: boolean, dip: number): void;
  dispose(): void;
}

export function createViewModel(
  camera: THREE.Object3D,
  game: ViewModelGame,
  render: ViewModelRenderConfig,
  assets: ViewModelAssetsConfig,
  signal?: AbortSignal,
  loadWeaponModel: (path: string) => Promise<THREE.Object3D> = loadModel,
): ViewModel {
  const cfg = render.viewModel;
  const views = new Map<ViewModelWeapon, SingleWeaponView>(
    Object.values(game.weapons)
      .filter((weapon): weapon is ViewModelWeapon => Boolean(weapon))
      .map(weapon => [weapon, createWeaponView(camera, game, render, assets, weapon, signal, loadWeaponModel)]),
  );
  let shown = game.weapon;
  let target = game.weapon;
  let lastPolledWeapon = game.weapon;
  let switchLower = 0;
  let lowered = 0;

  const findWeapon = (id: string): ViewModelWeapon | undefined => {
    if (game.weapon.def.id === id && views.has(game.weapon)) return game.weapon;
    const bySlot = game.weapons[id];
    if (bySlot && views.has(bySlot)) return bySlot;
    for (const weapon of views.keys()) {
      if (weapon.def.id === id) return weapon;
    }
    return undefined;
  };

  const scope = createScope();
  scope.on(game.events, 'weapon-switched', ({ to }) => {
    target = findWeapon(to) ?? game.weapon;
    lastPolledWeapon = game.weapon;
    if (shown !== target) {
      switchLower = Math.max(switchLower, lowered);
    }
  });

  return {
    update(dt: number): void {
      if (game.weapon !== lastPolledWeapon) {
        lastPolledWeapon = game.weapon;
        target = game.weapon;
      }
      const step = dt / cfg.switchTravelSeconds;
      if (shown !== target) {
        switchLower = Math.min(1, Math.max(switchLower, lowered) + step);
        if (switchLower === 1) shown = target;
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
    dispose(): void {
      scope.dispose();
      for (const view of views.values()) view.dispose();
    },
  };
}

function createWeaponView(
  camera: THREE.Object3D,
  game: ViewModelGame,
  render: ViewModelRenderConfig,
  assets: ViewModelAssetsConfig,
  weapon: ViewModelWeapon,
  signal?: AbortSignal,
  loadWeaponModel: (path: string) => Promise<THREE.Object3D> = loadModel,
): SingleWeaponView {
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

  let disposed = false;

  if (fit?.model) {
    loadWeaponModel(fit.model).then((model) => {
      if (disposed || signal?.aborted) return;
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
      if (disposed || signal?.aborted) return;
      console.warn(`[viewModel] couldn't load ${fit.model} for ${weaponId}; using the gray box.`, err);
    });
  }

  let kick = 0;
  let flashLeft = 0;
  const scope = createScope();
  scope.on(game.events, 'shot-fired', ({ weaponId: fired }) => {
    if (fired !== weaponId || game.weapon !== weapon) return;
    kick = cfg.kickBack;
    flashLeft = flashCfg.seconds;
  });

  return {
    update(dt: number, visible: boolean, dip: number): void {
      kick = damp(kick, 0, cfg.kickRecover, dt);
      group.visible = visible;
      group.position.set(cfg.offset.x, cfg.offset.y - dip, cfg.offset.z + kick);
      flash.intensity = visible && game.weapon === weapon && flashLeft > 0 ? flashCfg.intensity : 0;
      flashLeft -= dt;
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      scope.dispose();
      disposeOwnedResources(group);
      group.clear();
      camera.remove(group);
    },
  };
}
