// Headless game helper for tests: builds the real game with no browser and steps it.
import type { InputAdapter } from '../../src/types/common.ts';
import type { BuildingDef, DoorDef, MapBoxDef, MapData, WallDef } from '../../src/types/world.ts';
import { createGame, type Game, type GameOptions } from '../../src/game/createGame.ts';
import { axisFromActions } from '../../src/core/input.ts';

export interface ScriptedInput extends InputAdapter {
  hold(action: string): void;
  release(action: string): void;
  releaseAll(): void;
  tap(action: string): void;
}

export type TestMapBox = Omit<MapBoxDef, 'kind'> & { kind?: string };

export interface TestMapOptions {
  walls?: WallDef[];
  buildings?: BuildingDef[];
  boxes?: TestMapBox[];
  doors?: DoorDef[];
  spawn?: MapData['playerSpawn'];
}

export function makeHeadlessGame(options?: GameOptions): Game {
  return createGame(options);
}

// Run `ticks` fixed steps.
export function step<T extends Pick<Game, 'dt' | 'update'>>(g: T, ticks = 1): T {
  for (let i = 0; i < ticks; i++) g.update(g.dt);
  return g;
}

// Run for `seconds` of simulated time.
export function run<T extends Pick<Game, 'dt' | 'update'>>(g: T, seconds: number): T {
  return step(g, Math.round(seconds / g.dt));
}

// Scripted input with the same interface as core/input.ts, by action name:
//   input.hold('move-forward'); input.release('move-forward'); input.tap('vault');
export function createScriptedInput(): ScriptedInput {
  const held = new Set<string>();
  const pressed = new Set<string>();
  const actionDown = (a: string): boolean => held.has(a) || pressed.has(a);
  return {
    enabled: true,
    hold(a: string): void {
      if (!held.has(a)) pressed.add(a);
      held.add(a);
    },
    release(a: string): void {
      held.delete(a);
    },
    releaseAll(): void {
      held.clear();
      pressed.clear();
    },
    tap(a: string): void {
      pressed.add(a);
    },
    actionDown,
    actionPressed: (a: string): boolean => pressed.has(a),
    moveAxis: () => axisFromActions(actionDown),
    endTick(): void {
      pressed.clear();
    },
  };
}

// A minimal map for tests: flat ground, spawn at the origin facing −Z, plus whatever you add.
export function testMap({
  walls = [],
  buildings = [],
  boxes = [],
  doors,
  spawn = { x: 0, z: 0, yaw: 0 },
}: TestMapOptions = {}): MapData {
  const normalizedBoxes: MapBoxDef[] = boxes.map((b) => ({ ...b, kind: b.kind ?? 'prop' }));
  return {
    id: 'test',
    name: 'Test',
    size: 60,
    playerSpawn: spawn,
    walls,
    buildings,
    boxes: normalizedBoxes,
    ...(doors ? { doors } : {}),
  };
}
