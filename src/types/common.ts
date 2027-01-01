export interface Vec2 {
  x: number;
  y: number;
}

export interface XZ {
  x: number;
  z: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Footprint {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}

export type BoxKind = 'ground' | 'floor' | 'wall' | 'interior' | 'roof' | 'prop' | 'door' | 'stairs' | 'railing' | string;

export interface Box {
  min: Vec3;
  max: Vec3;
  kind: BoxKind;
  standable?: boolean;
  id?: string;
  roomIds?: string[];
  materialTag?: string;
  propId?: string;
  portalId?: string;
}

export interface RayHit {
  t: number;
  tFar?: number;
  point: Vec3;
  normal: Vec3;
  box: Box;
}

export interface WorldShotHit {
  kind: BoxKind;
  point: Vec3;
  normal: Vec3;
  distance: number;
}

export interface ActorShotHit {
  kind: 'actor';
  actorId: string;
  point: Vec3;
  distance: number;
}

export type ShotCastHit = WorldShotHit | ActorShotHit;

export type FireMode = 'semi' | 'auto';

export type Rng = () => number;

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export type KeyBindings = Record<string, string[]>;

export interface InputAdapter {
  enabled: boolean;
  actionDown(action: string): boolean;
  actionPressed(action: string): boolean;
  moveAxis(): XZ;
  endTick(): void;
  consumeLook?(): Vec2;
  setBindings?(next: KeyBindings): void;
  releaseAll?(): void;
}
