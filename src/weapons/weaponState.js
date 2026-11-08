// The weapon in hand: ammo, fire cadence (auto / semi), reload. Each shot is a hitscan from
// the eye along the view (including recoil), then kicks the recoil. Announces everything on
// the event bus (shot-fired, shot-hit, dry-fire, reload-start, reload-done).
import { castShot } from './hitscan.js';

export function createWeapon({ def, world, events, recoil, aim, canFire = () => true }) {
  const interval = 60 / def.fireRate;

  const w = {
    def,
    ammo: def.magazine,
    cooldown: 0,          // seconds until the next shot is allowed
    reloadLeft: 0,        // seconds of reload remaining (0 = not reloading)
    shotsFired: 0,

    reloading() {
      return w.reloadLeft > 0;
    },

    update(g, dt) {
      const input = g.input;
      w.cooldown = Math.max(0, w.cooldown - dt);

      if (w.reloadLeft > 0) {
        w.reloadLeft -= dt;
        if (w.reloadLeft <= 0) {
          w.reloadLeft = 0;
          w.ammo = def.magazine;
          events.emit('reload-done', { weaponId: def.id });
        }
        return;
      }

      if (input.actionPressed('reload') && w.ammo < def.magazine) {
        w.reloadLeft = def.reloadSeconds;
        events.emit('reload-start', { weaponId: def.id, seconds: def.reloadSeconds });
        return;
      }

      const trigger = def.fireMode === 'auto' ? input.actionDown('fire') : input.actionPressed('fire');
      if (!trigger || w.cooldown > 1e-6 || !canFire()) return;   // epsilon: float drift would skip a tick
      if (w.ammo <= 0) {
        if (input.actionPressed('fire')) events.emit('dry-fire', { weaponId: def.id });
        return;
      }
      fire();
    },
  };

  function fire() {
    w.ammo -= 1;
    w.shotsFired += 1;
    w.cooldown += interval;
    const { origin, dir } = aim();
    events.emit('shot-fired', { weaponId: def.id, origin, dir, ammo: w.ammo });
    const hit = castShot(world, origin, dir, def.range);
    if (hit) events.emit('shot-hit', { weaponId: def.id, ...hit });
    recoil.kick(def.recoil);
  }

  return w;
}
