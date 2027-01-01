// The weapon in hand: fire mode (selector), magazines, cadence, reload. Each shot is a
// hitscan from the eye along the view (including recoil); its permanent recoil is pushed
// into the player's aim via applyAim. Announces everything on the event bus (shot-fired,
// shot-hit / actor-hit, dry-fire, reload-start, reload-done, fire-mode).
//
// Magazines: you carry spare mags with whatever rounds they hold. A reload swaps in the
// fullest spare and keeps the one you took out (if it still has rounds) — no free ammo.
import type { InputAdapter, Vec3 } from '../types/common.ts';
import type { EventBus } from '../types/events.ts';
import type { FireMode, WeaponDef } from '../types/progression.ts';
import type { WorldData } from '../types/world.ts';
import { castShot, type HitscanActor, type HitscanActorHit, type HitscanResult } from './hitscan.ts';
import type { RecoilState } from './recoil.ts';

export interface WeaponAimRay {
  origin: Vec3;
  dir: Vec3;
}

export interface WeaponUpdateContext {
  input: Pick<InputAdapter, 'actionDown' | 'actionPressed'>;
}

export interface WeaponState {
  def: WeaponDef;
  mode: FireMode;
  ammo: number;
  mags: number[];
  cooldown: number;
  reloadLeft: number;
  shotsFired: number;
  reset(): void;
  cancelReload(): void;
  reloading(): boolean;
  reserve(): number;
  update(g: WeaponUpdateContext, dt: number): void;
}

export interface CreateWeaponOptions {
  def: WeaponDef;
  world: Pick<WorldData, 'boxes'>;
  events: EventBus;
  recoil: Pick<RecoilState, 'kick'>;
  aim: () => WeaponAimRay;
  applyAim?: (pitch: number, yaw: number) => void;
  canFire?: () => boolean;
  targets?: () => readonly HitscanActor[];
}

export function createWeapon({
  def,
  world,
  events,
  recoil,
  aim,
  applyAim = () => {},
  canFire = () => true,
  targets = () => [],
}: CreateWeaponOptions): WeaponState {
  const interval = 60 / def.fireRate;

  const w: WeaponState = {
    def,
    mode: def.fireModes[0],
    ammo: def.magazine,
    mags: Array.from({ length: def.spareMags }, () => def.magazine),   // spare mags' rounds
    cooldown: 0,          // seconds until the next shot is allowed
    reloadLeft: 0,        // seconds of reload remaining (0 = not reloading)
    shotsFired: 0,

    // Fresh start: full mag, full spares, default fire mode (restart after death).
    reset(): void {
      w.mode = def.fireModes[0];
      w.ammo = def.magazine;
      w.mags = Array.from({ length: def.spareMags }, () => def.magazine);
      w.cooldown = 0;
      w.reloadLeft = 0;
      w.shotsFired = 0;
    },

    cancelReload(): void {
      if (w.reloadLeft > 0) {
        w.reloadLeft = 0;
        events.emit('reload-cancelled', { weaponId: def.id });
      }
    },

    reloading(): boolean {
      return w.reloadLeft > 0;
    },

    reserve(): number {
      return w.mags.reduce((sum, n) => sum + n, 0);
    },

    update(g: WeaponUpdateContext, dt: number): void {
      const input = g.input;
      // Carry the fractional tick when a shot comes due. Drop it if the tick passes without a shot.
      w.cooldown = w.cooldown > 0 ? w.cooldown - dt : 0;

      if (input.actionPressed('fire-mode') && def.fireModes.length > 1) {
        const i = def.fireModes.indexOf(w.mode);
        w.mode = def.fireModes[(i + 1) % def.fireModes.length];
        events.emit('fire-mode', { weaponId: def.id, mode: w.mode });
      }

      if (w.reloadLeft > 0) {
        w.reloadLeft -= dt;
        if (w.reloadLeft <= 0) finishReload();
        return;
      }

      if (input.actionPressed('reload') && w.ammo < def.magazine && w.mags.some((n) => n > w.ammo) && canFire()) {
        w.reloadLeft = def.reloadSeconds;
        events.emit('reload-start', { weaponId: def.id, seconds: def.reloadSeconds });
        return;
      }

      const trigger = w.mode === 'auto' ? input.actionDown('fire') : input.actionPressed('fire');
      if (!trigger || w.cooldown > 1e-6 || !canFire()) return;   // epsilon: float drift would skip a tick
      if (w.ammo <= 0) {
        if (input.actionPressed('fire')) events.emit('dry-fire', { weaponId: def.id });
        return;
      }
      fire();
    },
  };

  function finishReload(): void {
    w.reloadLeft = 0;
    let best = 0;
    for (let i = 1; i < w.mags.length; i++) if (w.mags[i] > w.mags[best]) best = i;
    const incoming = w.mags[best];
    if (w.ammo > 0) w.mags[best] = w.ammo;   // keep the partial mag
    else w.mags.splice(best, 1);             // empty mag is dropped
    w.ammo = incoming;
    events.emit('reload-done', { weaponId: def.id });
  }

  function fire(): void {
    w.ammo -= 1;
    w.shotsFired += 1;
    w.cooldown += interval;
    const { origin, dir } = aim();
    const noise: 'gunshot' | 'suppressed-shot' = def.suppressed ? 'suppressed-shot' : def.noise;
    const audioCueId = noise === 'suppressed-shot' ? 'suppressed-shot' : def.audioCueId;
    events.emit('shot-fired', { weaponId: def.id, origin, dir, ammo: w.ammo, noise, audioCueId });
    const hit = castShot(world, origin, dir, def.range, targets());
    if (hit && isActorHit(hit)) {
      events.emit('actor-hit', { weaponId: def.id, actorId: hit.actorId, damage: def.damage, point: hit.point, distance: hit.distance });
    } else if (hit) {
      events.emit('shot-hit', { weaponId: def.id, ...hit });
    }
    // The game settles actor-hit damage before observers run. Shot noise and guard reactions
    // follow on shot-resolved, after any casualty has been marked dead.
    events.emit('shot-resolved', { weaponId: def.id, origin, dir, hit, noise });
    const climb = recoil.kick(def.recoil);
    applyAim(climb.pitch, climb.yaw);
  }

  return w;
}

function isActorHit(hit: HitscanResult): hit is HitscanActorHit {
  return hit.kind === 'actor';
}
