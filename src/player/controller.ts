// First-person controller: walk / slow-walk, crouch, lean, vault, and the camera pose.
// Pure logic (no Three.js): reads actions from g.input, collides with world boxes, and
// keeps last tick's values so the renderer can interpolate with alpha.
import { clamp, damp, lerp, smoothstep, forwardFromYaw, rightFromYaw } from '../core/math.ts';
import { raycast, supportHeight, fitsAt, pushOut } from '../world/collision.ts';
import type {
  EventBus,
  InputAdapter,
  PlayerCameraPose,
  PlayerSpawn,
  PlayerStance,
  PlayerState,
  PlayerStats,
  Settings,
  Vec3,
  WorldData,
  XZ,
} from '../types/index.ts';

export interface PlayerControllerOptions {
  world: Pick<WorldData, 'boxes' | 'stairs'>;
  stats: PlayerStats;
  spawn: PlayerSpawn;
}

export function createPlayerController({ world, stats, spawn }: PlayerControllerOptions): PlayerState {
  const pos: Vec3 = { x: spawn.x, y: spawn.y ?? 0, z: spawn.z };
  const vel: Vec3 = { x: 0, y: 0, z: 0 };
  const prev = { x: pos.x, y: pos.y, z: pos.z, eye: stats.body.standEye, lean: 0, leanReach: 0, stepLift: 0 };

  let invertY = false;
  let leanMode: 'hold' | 'toggle' = 'hold';
  let leanToggle = 0;

  const p: PlayerState = {
    stats,
    pos,
    vel,
    prev,
    yaw: spawn.yaw ?? 0,
    pitch: 0,
    crouched: false,
    wantCrouch: false,
    onGround: true,
    eye: stats.body.standEye,  // eye height above the feet (smoothed between stances)
    lean: 0,                    // −1 (full left) .. 1 (full right), smoothed
    leanReach: 0,               // actual sideways eye offset in metres after wall clamping
    stepLift: 0,                // eye offset that hides the snap of a step (see moveVertical, stairSlope)
    vault: null,                // active vault motion, or null
    speed: 0,                   // measured horizontal speed, m/s

    height(): number {
      return p.crouched ? stats.body.crouchHeight : stats.body.standHeight;
    },

    applySettings(settings: Pick<Settings, 'mouseSensitivity' | 'invertY' | 'crouchMode' | 'leanMode'>): void {
      stats.look.sensitivity = settings.mouseSensitivity;
      invertY = settings.invertY;
      const crouchToggle = settings.crouchMode === 'toggle';
      if (stats.body.crouchToggle !== crouchToggle) p.wantCrouch = false;
      stats.body.crouchToggle = crouchToggle;
      if (leanMode !== settings.leanMode) leanToggle = 0;
      leanMode = settings.leanMode;
    },

    // Mouse look, applied per frame (not per tick) for the lowest latency.
    addLook(dxPixels: number, dyPixels: number): void {
      const s = stats.look;
      p.yaw -= dxPixels * s.sensitivity;
      p.pitch = clamp(p.pitch - dyPixels * s.sensitivity * (invertY ? -1 : 1), -s.pitchLimit, s.pitchLimit);
    },

    // Moves the aim itself, in radians (permanent recoil climb).
    addAim(dPitch: number, dYaw: number): void {
      p.yaw += dYaw;
      p.pitch = clamp(p.pitch + dPitch, -stats.look.pitchLimit, stats.look.pitchLimit);
    },

    // Back to a spawn point, standing, nothing in motion (restart after death).
    respawn(at: PlayerSpawn): void {
      pos.x = at.x; pos.y = at.y ?? 0; pos.z = at.z;
      vel.x = vel.y = vel.z = 0;
      prev.x = pos.x; prev.y = pos.y; prev.z = pos.z;
      p.yaw = at.yaw ?? 0;
      p.pitch = 0;
      p.crouched = false;
      p.wantCrouch = false;
      p.onGround = true;
      p.eye = prev.eye = stats.body.standEye;
      leanToggle = 0;
      p.lean = prev.lean = 0;
      p.leanReach = prev.leanReach = 0;
      p.stepLift = prev.stepLift = 0;
      p.vault = null;
      p.speed = 0;
    },

    update(g: { input: InputAdapter; events: EventBus }, dt: number): void {
      const input = g.input;
      prev.x = pos.x; prev.y = pos.y; prev.z = pos.z;
      prev.eye = p.eye; prev.lean = p.lean; prev.leanReach = p.leanReach; prev.stepLift = p.stepLift;

      updateStance(input);

      if (p.vault) {
        stepVault(dt);
      } else {
        if (input.actionPressed('vault') && p.onGround) tryVault(g);
        if (!p.vault) {
          moveHorizontal(input, dt);
          moveVertical(dt);
        }
      }

      const dx = pos.x - prev.x;
      const dz = pos.z - prev.z;
      p.speed = Math.hypot(dx, dz) / dt;

      const b = stats.body;
      p.eye = damp(p.eye, p.crouched ? b.crouchEye : b.standEye, b.eyeRate, dt);
      p.stepLift = damp(p.stepLift, p.vault ? 0 : stairSlope(), stats.move.stepSmoothRate, dt);
      updateLean(input, dt);
    },

    // Where the camera is, interpolated between the last two ticks.
    // Yaw/pitch are not interpolated: look is applied per frame.
    cameraPose(alpha = 1): PlayerCameraPose {
      const right = rightFromYaw(p.yaw);
      const lean = lerp(prev.lean, p.lean, alpha);
      const reach = lerp(prev.leanReach, p.leanReach, alpha);
      return {
        x: lerp(prev.x, pos.x, alpha) + right.x * reach,
        y: lerp(prev.y, pos.y, alpha) + lerp(prev.eye, p.eye, alpha) + lerp(prev.stepLift, p.stepLift, alpha)
          - Math.abs(lean) * stats.lean.drop,
        z: lerp(prev.z, pos.z, alpha) + right.z * reach,
        yaw: p.yaw,
        pitch: p.pitch,
        roll: -lean * stats.lean.roll,
      };
    },

    stance(): PlayerStance {
      if (p.vault) return 'vaulting';
      return p.crouched ? 'crouched' : 'standing';
    },
  };

  function updateStance(input: InputAdapter): void {
    const b = stats.body;
    if (b.crouchToggle) {
      if (input.actionPressed('crouch')) p.wantCrouch = !p.wantCrouch;
    } else {
      p.wantCrouch = input.actionDown('crouch');
    }
    if (p.vault?.crouch || p.wantCrouch) {
      p.crouched = true;
    } else if (p.crouched && fitsAt(world, pos.x, pos.y, pos.z, b.radius, b.standHeight)) {
      p.crouched = false;   // stand only where there's headroom
    }
  }

  function moveHorizontal(input: InputAdapter, dt: number): void {
    const m = stats.move;
    let { x: ax, z: az } = input.moveAxis();
    const len = Math.hypot(ax, az);
    if (len > 1) { ax /= len; az /= len; }

    const speed = (input.actionDown('slow-walk') ? m.slowWalkSpeed : m.walkSpeed) * (p.crouched ? m.crouchSpeedScale : 1);
    const fwd = forwardFromYaw(p.yaw);
    const right = rightFromYaw(p.yaw);
    const wishX = (right.x * ax + fwd.x * az) * speed;
    const wishZ = (right.z * ax + fwd.z * az) * speed;

    const dvx = wishX - vel.x;
    const dvz = wishZ - vel.z;
    const dv = Math.hypot(dvx, dvz);
    const rate = (wishX !== 0 || wishZ !== 0) ? m.accel : m.decel;
    const maxStep = rate * dt;
    const k = dv > maxStep ? maxStep / dv : 1;
    vel.x += dvx * k;
    vel.z += dvz * k;

    pos.x += vel.x * dt;
    pos.z += vel.z * dt;
    pushOut(world, pos, stats.body.radius, pos.y + m.stepHeight, pos.y + p.height());
  }

  // Gravity and the ground. A step up to `stepHeight` is walked up; walking off one that low is
  // followed down without leaving the ground, so stairs are a walk in both directions (footsteps
  // keep sounding, you can still vault). The feet snap; `stepLift` lets the eye catch up smoothly.
  function moveVertical(dt: number): void {
    const m = stats.move;
    const from = pos.y;
    const wasOnGround = p.onGround;
    vel.y -= m.gravity * dt;
    pos.y += vel.y * dt;
    let ground = supportHeight(world, pos.x, pos.z, stats.body.radius, pos.y + m.stepHeight);
    if (ground > from + 1e-6 && !fitsAt(world, pos.x, ground, pos.z, stats.body.radius, p.height())) {
      // No headroom to step up under a low ceiling: push back out of the step obstacle so the
      // body neither clips into the ceiling nor phases through the step box.
      pushOut(world, pos, stats.body.radius, from + 1e-6, from + p.height());
      ground = supportHeight(world, pos.x, pos.z, stats.body.radius, from + 1e-6);
    }
    if (pos.y <= ground || (wasOnGround && ground >= from - m.stepHeight - 1e-6)) {
      pos.y = ground;
      vel.y = 0;
      p.onGround = true;
      if (wasOnGround) p.stepLift = clamp(p.stepLift - (ground - from), -m.stepHeight * 2, m.stepHeight * 2);
    } else {
      p.onGround = false;
    }
  }

  // On a flight of stairs the feet climb in risers but the eye should climb the slope. This is
  // how far the slope (the line through the back of each tread) is from the feet right now, or 0
  // off the stairs. `stepLift` chases it, so the view rises evenly at any pace.
  function stairSlope(): number {
    if (!p.onGround) return 0;
    const r = stats.body.radius;
    for (const s of world.stairs ?? []) {
      const across = s.axis === 'x' ? 'z' : 'x';
      if (Math.abs(pos[across] - s.centre) > s.width / 2) continue;
      const d = (pos[s.axis] - s.lower[s.axis]) * s.up;        // metres up the run from the lower landing
      if (d < -r || d > s.run + r) continue;
      const offset = s.lowerY + s.rise * clamp(d / s.run, 0, 1) - pos.y;
      if (Math.abs(offset) <= stats.move.stepHeight * 2) return offset;
    }
    return 0;
  }

  function updateLean(input: InputAdapter, dt: number): void {
    const l = stats.lean;
    if (leanMode === 'toggle' && !p.vault) {
      const pressed = Number(input.actionPressed('lean-right')) - Number(input.actionPressed('lean-left'));
      if (pressed) leanToggle = leanToggle === pressed ? 0 : pressed;
    }
    const held = Number(input.actionDown('lean-right')) - Number(input.actionDown('lean-left'));
    const want = p.vault ? 0 : leanMode === 'toggle' ? leanToggle : held;
    p.lean = damp(p.lean, want, l.rate, dt);
    if (Math.abs(p.lean) < 1e-3) {
      p.leanReach = 0;
      return;
    }
    // Don't let the eye pass through a wall you're leaning into.
    const side = Math.sign(p.lean);
    const right = rightFromYaw(p.yaw);
    const eye: Vec3 = { x: pos.x, y: pos.y + p.eye, z: pos.z };
    const hit = raycast(world, eye, { x: right.x * side, y: 0, z: right.z * side }, l.offset + l.wallMargin);
    const maxReach = hit ? Math.max(0, hit.t - l.wallMargin) : l.offset;
    p.leanReach = side * Math.min(Math.abs(p.lean) * l.offset, maxReach);
  }

  // Vault: a low obstacle just ahead. Thin ones (low walls, window sills) you go over;
  // deep ones (crates) you climb onto. If only a crouch fits through (a window), you
  // vault crouched.
  function tryVault(g: { input: InputAdapter; events: EventBus }): void {
    const v = stats.vault;
    const b = stats.body;
    const r = b.radius;
    const fwd = forwardFromYaw(p.yaw);
    const dir: Vec3 = { x: fwd.x, y: 0, z: fwd.z };
    const hit = raycast(world, { x: pos.x, y: pos.y + v.minHeight - 0.05, z: pos.z }, dir, r + v.reach);
    if (!hit) return;
    const top = hit.box.max.y;
    const rise = top - pos.y;
    if (rise < v.minHeight || rise > v.maxHeight) return;

    const along = (d: number): XZ => ({ x: pos.x + fwd.x * d, z: pos.z + fwd.z * d });
    const depth = (hit.tFar ?? hit.t) - hit.t;
    const mid = along(hit.t + depth / 2);
    const standOver = fitsAt(world, mid.x, top, mid.z, r, b.standHeight);
    const crouchOver = standOver || fitsAt(world, mid.x, top, mid.z, r, b.crouchHeight);
    if (!crouchOver) return;

    const tryLand = (spot: XZ, y: number): { crouch: boolean } | null => {
      if (y === -Infinity) return null;
      if (standOver && fitsAt(world, spot.x, y, spot.z, r, b.standHeight)) return { crouch: false };
      if (fitsAt(world, spot.x, y, spot.z, r, b.crouchHeight)) return { crouch: true };
      return null;
    };

    let to: Vec3 | null = null;
    let crouch = false;
    let airborne = false;   // the vault ends above the ground (a deep drop over a railing)
    if (depth <= v.overMaxDepth) {
      const spot = along(hit.t + depth + r + 0.05);
      const y = supportHeight(world, spot.x, spot.z, r, top);
      // Over a railing you may go into a drop a storey deep: the vault lowers you `maxDrop` and
      // you fall the rest. Anything else refuses a drop deeper than `maxDrop`.
      const deepest = hit.box.kind === 'railing' ? v.railMaxDrop : v.maxDrop;
      const landY = Math.max(y, top - v.maxDrop);
      const land = top - y <= deepest ? tryLand(spot, landY) : null;
      if (land) { to = { x: spot.x, y: landY, z: spot.z }; crouch = land.crouch; airborne = landY > y; }
    }
    // Climb onto it instead (not onto cover authored as not standable, such as a vehicle).
    if (!to && hit.box.standable !== false) {
      const spot = along(hit.t + r + 0.05);
      const y = supportHeight(world, spot.x, spot.z, r, top);
      const land = Math.abs(y - top) < 1e-3 ? tryLand(spot, y) : null;
      if (land) { to = { x: spot.x, y, z: spot.z }; crouch = land.crouch; }
    }
    if (!to) return;

    const from: Vec3 = { ...pos };
    const height = crouch ? b.crouchHeight : b.standHeight;
    // Lift clear of the sill before crossing. A lintel can force the crossing
    // down to the obstacle top, even when there is room for the usual clearance.
    const travel = Math.hypot(to.x - from.x, to.z - from.z);
    const steps = Math.ceil(travel / (r / 2));
    function clearsAt(y: number): boolean {
      if (!fitsAt(world, from.x, from.y, from.z, r, height + y - from.y)
        || !fitsAt(world, to!.x, to!.y, to!.z, r, height + y - to!.y)) return false;
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        if (!fitsAt(world, lerp(from.x, to!.x, t), y, lerp(from.z, to!.z, t), r, height)) return false;
      }
      return true;
    }
    const crossY = clearsAt(top + v.arc) ? top + v.arc : top;
    if (crossY === top && !clearsAt(top)) return;
    const lift = crossY - from.y;
    const drop = crossY - to.y;
    const distance = lift + travel + drop;
    p.vault = { t: 0, from, to, crossY, liftEnd: lift / distance, crossEnd: (lift + travel) / distance, crouch, airborne };
    if (p.vault.crouch) p.crouched = true;
    vel.x = 0; vel.y = 0; vel.z = 0;
    g.events.emit('player-vault', { from: p.vault.from, to });
  }

  function stepVault(dt: number): void {
    const vt = p.vault;
    if (!vt) return;
    vt.t = Math.min(1, vt.t + dt / stats.vault.duration);
    const travel = smoothstep(clamp((vt.t - vt.liftEnd) / (vt.crossEnd - vt.liftEnd), 0, 1));
    const x = lerp(vt.from.x, vt.to.x, travel);
    const z = lerp(vt.from.z, vt.to.z, travel);
    let y = vt.crossY;
    if (vt.t < vt.liftEnd) y = lerp(vt.from.y, y, smoothstep(vt.t / vt.liftEnd));
    else if (vt.t > vt.crossEnd) y = lerp(y, vt.to.y, smoothstep((vt.t - vt.crossEnd) / (1 - vt.crossEnd)));
    // A swinging door or other dynamic blocker can enter the prechecked route.
    if (!fitsAt(world, x, y, z, stats.body.radius, p.height())) {
      p.vault = null;
      p.onGround = false;
      return;
    }
    Object.assign(pos, { x, y, z });
    if (vt.t >= 1) {
      pos.y = vt.to.y;
      p.vault = null;
      p.onGround = !vt.airborne;
      // Crouched only if you were already, or if there's no headroom where you landed.
      if (!p.wantCrouch && fitsAt(world, pos.x, pos.y, pos.z, stats.body.radius, stats.body.standHeight)) p.crouched = false;
    }
  }

  return p;
}
