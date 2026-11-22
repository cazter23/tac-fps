// The weapon in hand: fire mode (selector), magazines, cadence, reload. Each shot is a
// hitscan from the eye along the view (including recoil); its permanent recoil is pushed
// into the player's aim via applyAim. Announces everything on the event bus (shot-fired,
// shot-hit / actor-hit, dry-fire, reload-start, reload-done, fire-mode).
//
// Magazines: you carry spare mags with whatever rounds they hold. A reload swaps in the
// fullest spare and keeps the one you took out (if it still has rounds) — no free ammo.
import { castShot } from './hitscan.js';

export function createWeapon({ def, world, events, recoil, aim, applyAim = () => {}, canFire = () => true, targets = () => [] }) {
  const interval = 60 / def.fireRate;

  const w = {
    def,
    mode: def.fireModes[0],
    ammo: def.magazine,
    mags: Array.from({ length: def.spareMags }, () => def.magazine),   // spare mags' rounds
    cooldown: 0,          // seconds until the next shot is allowed
    reloadLeft: 0,        // seconds of reload remaining (0 = not reloading)
    shotsFired: 0,

    // Fresh start: full mag, full spares, default fire mode (restart after death).
    reset() {
      w.mode = def.fireModes[0];
      w.ammo = def.magazine;
      w.mags = Array.from({ length: def.spareMags }, () => def.magazine);
      w.cooldown = 0;
      w.reloadLeft = 0;
      w.shotsFired = 0;
    },

    cancelReload() {
      w.reloadLeft = 0;
    },

    reloading() {
      return w.reloadLeft > 0;
    },

    reserve() {
      return w.mags.reduce((sum, n) => sum + n, 0);
    },

    update(g, dt) {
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

      if (input.actionPressed('reload') && w.ammo < def.magazine && w.mags.some((n) => n > w.ammo)) {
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

  function finishReload() {
    w.reloadLeft = 0;
    let best = 0;
    for (let i = 1; i < w.mags.length; i++) if (w.mags[i] > w.mags[best]) best = i;
    const incoming = w.mags[best];
    if (w.ammo > 0) w.mags[best] = w.ammo;   // keep the partial mag
    else w.mags.splice(best, 1);             // empty mag is dropped
    w.ammo = incoming;
    events.emit('reload-done', { weaponId: def.id });
  }

  function fire() {
    w.ammo -= 1;
    w.shotsFired += 1;
    w.cooldown += interval;
    const { origin, dir } = aim();
    events.emit('shot-fired', { weaponId: def.id, origin, dir, ammo: w.ammo });
    const hit = castShot(world, origin, dir, def.range, targets());
    if (hit?.kind === 'actor') {
      events.emit('actor-hit', { weaponId: def.id, actorId: hit.actorId, damage: def.damage, point: hit.point, distance: hit.distance });
    } else if (hit) {
      events.emit('shot-hit', { weaponId: def.id, ...hit });
    }
    // After the damage: the noise (weapons/noise.js) and the guards' reactions come from this, so
    // a guard the shot just killed can't hear it.
    events.emit('shot-resolved', { weaponId: def.id, origin, dir, hit });
    const climb = recoil.kick(def.recoil);
    applyAim(climb.pitch, climb.yaw);
  }

  return w;
}
