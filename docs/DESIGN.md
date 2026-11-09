# Tactical FPS — Design

A single-player, browser-based tactical shooter. **Ghost Recon meets Ready or Not:**
you scout a compound from the outside, make a plan, then the plan collapses into a
tense close-quarters fight once you're through the door. Stylized low-poly look,
night operations.

Built in Three.js. This doc is the *what* and the *why*. For the *how*, see
ARCHITECTURE.md; for the exact data shapes, CONTRACTS.md; for the build order and who
builds what, MILESTONES.md.

## Pillars (every design decision serves one of these)

1. **Mutual lethality.** One or two hits kills anyone — enemies and the player alike.
   No bullet-sponge health bars, no armor math to balance. High lethality + slow
   movement *is* the genre. It also makes every corner genuinely scary.
2. **Sound drives everything.** Enemies react to noise: footsteps, a kicked door, a
   gunshot. This is the single most important system. If noise didn't matter there'd
   be no reason not to sprint and spray, and the whole tactical layer would collapse.
   Because noise matters, suppressors are valuable, door-opening speed matters, and
   the player thinks two moves ahead.
3. **Slow, deliberate CQB.** Leaning around corners, slicing the pie, checking your
   corners, opening doors carefully. Slow-walk is the default; there is no sprint-and-gun.
4. **Incomplete information.** You never fully know what's in the next room. Interiors
   are hidden until someone walks past a window or you breach. The fear comes from the
   gap between what you scouted and what's actually there.

## The shape of the game

Not a linear story campaign. A **hub**: a roster/armory, a loadout screen, and an ops
board you pick missions from. You run an op, come back with a score, and that score
feeds progression — new gear, new perks, harder ops unlock. Think XCOM's loop without
the base-building, or Tarkov's loop without the MMO. The missions are the game; the
layer around them is what keeps you coming back.

### A single mission, start to finish

1. **Briefing** (flat 2D UI, no 3D). A satellite-style top-down render of the compound,
   the objective, difficulty, and intel (e.g. estimated enemy count). Pick your loadout
   here. Early game that's barely a choice; late game it's a real decision (suppressor
   vs. flashbang depending on the mission).
2. **Drone recon** (3D, looking down). Fly a drone over the compound, spot enemies
   through windows or patrolling outside, and *tag* them — tagged enemies stay marked
   with a diamond through walls for the rest of the mission. You can't see everything;
   interiors stay mostly hidden. You go in with incomplete information on purpose.
3. **Insertion.** Pick an entry point — front door (obvious, exposed), a side breach,
   roof access. Small decision, real consequences. Planning meets reality.
4. **The op.** Slow CQB. Doors you open slowly or kick (kicking is loud — it alerts
   adjacent rooms). Enemies that patrol, hear, investigate, and shoot. Civilians who
   might be in any doorway, which is what creates the half-second of hesitation.
   Mutual lethality means every room entry is tense.
5. **Extraction.** Complete the objective, then get out. On harder ops, reinforcements
   arrive from outside, so the ground you cleared on the way in is dangerous again. This
   forces a tempo shift — move *fast* after playing slow the whole mission.
6. **Debrief.** Score screen: time, accuracy, civilians killed, objective clean or
   messy. Feeds progression currency.

## Mission types (all are *data*, not new code)

The systems — movement, shooting, doors, drone, enemy AI, civilians — are identical
across missions. What changes is the map, the spawns, and the objective. Most classic
mission types fall out of systems we already have:

- **Hostage rescue** — get an NPC to the extraction point alive. *(First mission to build.)*
- **HVT capture/kill** — find one specific enemy; the drone phase becomes identifying
  him among lookalikes.
- **Intel recovery** — grab an item and exfil; rewards stealth (alarms could wipe data).
- **Sabotage** — plant charges on several targets.

Different mission types can even run on the *same* map, so we're not building a new
level for every op.

## Progression (ties the hub together)

- **Gear unlocks** — start with a basic rifle + pistol; earn suppressors, optics,
  breaching charges, flashbangs, a shotgun for doors. Each slightly changes approach.
- **Perks, not stat boosts** — avoid "your accuracy goes up," which undermines the
  skill feel and mutual lethality. Prefer perks that change *options*: "hold your breath
  for steadier aim," "door kicks stun slightly longer." Earned, not auto-win.
- **Difficulty tiers** — early ops are small compounds, few enemies, daytime optional.
  Later ops are bigger, night-only, more enemies, civilians everywhere, time pressure.

## Controls

- **WASD** — move
- **Mouse** — look
- **Left click** — fire
- **R** — reload (magazine-based: the partial mag goes back in your pouch)
- **B** — fire selector, semi ↔ auto (rifles start on semi)
- **Shift (hold)** — slow-walk / move quiet (this is the tactical default pace, not sprint)
- **Q / E** — lean left / right
- **F** — interact / open door (slow)
- **(kick key — hold F or a dedicated key)** — kick door (fast, loud)
- **C** — crouch
- **Space** — vault

## Detection and stealth (open design, not built yet)

Today (M2) an enemy that sees you waits one fixed `reactionSeconds` (0.4 s) and then shoots, so a
guard who has not noticed you still kills you in about 0.6 s. That fixed delay is a **stand-in for
an awareness meter**, and the stealth milestone should replace it, not stack on top of it. The seam
is already there: `enemies/ai/perception.js` → `createReactionTimer` fills while the player is
seen, and `enemyView.js` already shows the "spotting" state.

Ideas to settle when stealth is designed (none are decided):
- **Readiness changes the fuse.** Unaware (idle) guards take long to commit (1–2 s), guards that
  just heard something take less (~0.4 s, today's value), engaged guards fire at once. Corners stay
  scary because an alert guard is still fast; an unaware one can be caught.
- **Fill rate depends on exposure.** Slower at long range, when crouched or slow-walking, at the
  edge of the vision cone, or when only the head is exposed (a lean peek); faster close up, upright
  and in the open. Light level fits here too (night ops).
- **Surprise.** Killing an unaware guard inside its fuse means it never reacts. Noise (gunshot,
  kick) pushes guards in range to the short fuse; `suppressed-shot` (5 m) is the quiet option.
- **First-shot warm-up.** The first shot after committing is less accurate than the rest, so
  fast deaths are likely but not certain.
- **Feedback.** The player needs to learn they are being noticed (HUD cue, guard body language,
  or sound). The state colours on guards are a debug aid, not the answer.
- **Not decided:** do guards raise an alarm or call others, takedowns / melee, how detection
  interacts with civilians.

Until then, raise `reactionSeconds` in `config/enemies.js` when playtesting corners, or use god
mode (F4). Don't tune it for final feel.

## Scope discipline (what keeps this project alive)

- **Solo first.** AI squadmates are the single hardest system in the genre (pathing
  through doors, not blocking you, not shooting through you, reacting to commands).
  Get the core loop feeling great solo. *Later*, add ONE squadmate with three commands:
  follow, hold, stack up on this door. If that works, scale up.
- **Civilians yes, compliance/arrests no (for now).** Civilians add hesitation cheaply
  (an enemy with the gun removed, who panics or cowers; hitting one fails/tanks the op).
  Yelling commands, surrenders, fake surrenders, restraining — a whole web of AI states.
  Great v2 feature; a trap if built before the core is fun.
- **No strategic meta-layer yet.** World map, persistent squad, consequences carrying
  between missions — that's a second game on top of the first. Not until the core loop
  is proven fun.

## Art direction

Stylized low-poly, not realism. Easier to generate, better browser performance, and it
looks genuinely good with decent lighting. **Night ops by default:** darkness hides
rough edges in models and textures, and a night-vision toggle (green-tinted
post-processing + a little noise) is the highest atmosphere-per-line-of-code feature in
the whole game.
