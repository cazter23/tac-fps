import type { Box, Footprint, Vec3, XZ } from './common.ts';

export type Axis = 'x' | 'z';
export type HingeSide = 'min' | 'max';

export type AmbientEmitter =
  | { id: string; kind: 'generator' | 'tv'; position: Vec3; radius: number; gain?: number }
  | { id: string; kind: 'rain' | 'wind'; floor: number; footprint: Footprint; gain?: number };

export interface Opening {
  at: number;
  width: number;
  height: number;
  sill?: number;
}

export interface WallDef {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  height: number;
  thickness: number;
  openings?: Opening[];
}

export interface InteriorWallDef {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  openings?: Opening[];
}

export interface BuildingDef {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  wall: number;
  roof: boolean;
  openings?: {
    north?: Opening[];
    south?: Opening[];
    east?: Opening[];
    west?: Opening[];
  };
  interior?: InteriorWallDef[];
}

export interface MapBoxDef {
  x: number;
  z: number;
  y?: number;
  width: number;
  depth: number;
  height: number;
  kind: string;
}

export interface DoorDef {
  id: string;
  x: number;
  z: number;
  y?: number;
  width: number;
  height: number;
  thickness: number;
  axis: Axis;
  hinge?: HingeSide;
  floor?: number;
  metadata?: Pick<Box, 'roomIds' | 'materialTag' | 'portalId'>;
}

export interface MapData {
  id: string;
  name: string;
  size: number;
  playerSpawn: { x: number; y?: number; z: number; yaw: number };
  walls?: WallDef[];
  buildings?: BuildingDef[];
  boxes?: MapBoxDef[];
  ambientEmitters?: AmbientEmitter[];
  doors?: DoorDef[];
}

export interface MapFloor {
  floor: number;
  y: number;
}

export interface MapGraphRoom {
  id: string;
  floor: number;
  footprint: Footprint;
  ceilingHeight: number;
  tags: string[];
  allowSingleEntry?: string;
}

export interface MapGraphAnchor {
  roomId: string;
  position: Vec3;
}

export interface NamedMapGraphAnchor extends MapGraphAnchor {
  id: string;
  role?: 'hostage';
}

export interface WallGap {
  id: string;
  rooms: [string, string];
  at: number;
  width: number;
  top: number;
}

export type MapGraphConnection =
  | (WallGap & { kind: 'door'; hinge: HingeSide })
  | (WallGap & { kind: 'opening' })
  | (WallGap & { kind: 'window'; sill: number })
  | { id: string; kind: 'stairs'; lower: MapGraphAnchor; upper: MapGraphAnchor; width: number };

export interface MapGraphCover {
  id: string;
  roomId: string;
  footprint: Footprint;
  height: number;
  standable: boolean;
}

export interface MapGraph {
  id: string;
  name: string;
  wallThickness: number;
  floors: MapFloor[];
  rooms: MapGraphRoom[];
  connections: MapGraphConnection[];
  cover: MapGraphCover[];
  anchors: NamedMapGraphAnchor[];
  ambientEmitters: AmbientEmitter[];
}

export interface StairInfo {
  id: string;
  axis: Axis;
  from: number;
  to: number;
  centre: number;
  width: number;
  up: number;
  run: number;
  rise: number;
  lowerY: number;
  upperY: number;
  steps: number;
  riser: number;
  tread: number;
  pitchDegrees: number;
  lower: Vec3;
  upper: Vec3;
  lowerRoomId: string;
  upperRoomId: string;
  lowerFloor: number;
  upperFloor: number;
  shaft: Footprint;
}

export interface WorldBuildTuning {
  groundThickness: number;
  groundMargin: number;
  minSlabThickness: number;
  roofThickness: number;
  doorThickness: number;
  spatialCellSize: number;
  floorAtSlack: number;
  stairs: {
    headroom: number;
  };
  railing: {
    height: number;
    thickness: number;
  };
}

export interface WorldTopology {
  roomsById: ReadonlyMap<string, MapGraphRoom>;
  portals: MapGraphConnection[];
  roomAt(pos: Vec3): MapGraphRoom | null;
}

export interface WorldData {
  map: MapData | MapGraph;
  readonly boxes: Box[];
  readonly staticBoxes: Box[];
  dynamicBoxes: Box[];
  topology?: WorldTopology;
  size: number;
  floors: MapFloor[];
  doors: DoorDef[];
  stairs: StairInfo[];
  spawn: { x: number; y?: number; z: number; yaw: number };
  facing(position: XZ | Vec3): number;
}

export interface DoorRecord {
  id: string;
  x: number;
  z: number;
  y: number;
  width: number;
  height: number;
  thickness: number;
  axis: Axis;
  box: Box;
  along: XZ;
  normal: XZ;
  hinge: XZ;
  dir: number;
  open: boolean;
  angle: number;
  speed: number;
  boxes: Box[];
}

export interface DoorActionOptions {
  by?: string;
  from?: XZ;
}

export interface DoorActorBody {
  x: number;
  z: number;
  r: number;
  y0: number;
  y1: number;
}

export interface DoorTargetPlayer {
  pos: Vec3;
  eye: number;
  yaw: number;
  pitch?: number;
  height(): number;
  cameraPose?(alpha?: number): Vec3;
}

export interface DoorTuning {
  openSeconds: number;
  kickSeconds: number;
  maxAngleDegrees: number;
  passableAngleDegrees: number;
  segments: number;
}

export interface DoorSystem {
  list: DoorRecord[];
  target(player: DoorTargetPlayer): DoorRecord | null;
  byId(id: string): DoorRecord | undefined;
  isPassable(door: DoorRecord): boolean;
  maxAngle: number;
  reset(): void;
  open(door: DoorRecord, opts?: DoorActionOptions): void;
  close(door: DoorRecord, opts?: Pick<DoorActionOptions, 'by'>): void;
  kick(door: DoorRecord, opts?: DoorActionOptions): void;
  update(_g: unknown, dt: number): void;
}

export interface NavPoint {
  x: number;
  y?: number;
  z: number;
}

export interface NavWaypoint {
  x: number;
  y: number;
  z: number;
}

export interface NavFindPathOptions {
  snap?: number;
  openDoors?: boolean;
}

export type NavLocation =
  | { layer: number; y: number; flight?: undefined; d?: undefined }
  | { flight: number; d: number; y: number; layer?: undefined };

export interface NavGrid {
  cell: number;
  radius: number;
  findPath(from: NavPoint, to: NavPoint, opts?: NavFindPathOptions): NavWaypoint[] | null;
  walkable(a: NavPoint, b: NavPoint): boolean;
  locate(p: NavPoint): NavLocation;
  groundBelow(p: NavPoint): number;
  nearestFree(x: number, z: number, rings?: number, y?: number): [number, number] | null;
  isFree(x: number, z: number, y?: number): boolean;
}

export interface DerivedWallSegment {
  floor: number;
  axis: Axis;
  at: number;
  from: number;
  to: number;
  minY: number;
  maxY: number;
  thickness: number;
  roomIds: string[];
  part: 'wall' | 'sill' | 'lintel';
  portalId?: string;
}

export type DerivedPortal =
  | {
      id: string;
      kind: 'door' | 'opening' | 'window';
      rooms: [string, string];
      floor: number;
      axis: Axis;
      at: number;
      from: number;
      to: number;
      minY: number;
      maxY: number;
      width: number;
      thickness: number;
      hinge?: HingeSide;
    }
  | {
      id: string;
      kind: 'stairs';
      lower: MapGraphAnchor;
      upper: MapGraphAnchor;
      width: number;
    };

export type PlanShape =
  | { type: 'exterior' | 'room' | 'cover'; id?: string; footprint: Footprint }
  | {
      type: 'wall' | 'door' | 'opening' | 'window' | 'stairs-up' | 'stairs-down';
      id?: string;
      from: XZ;
      to: XZ;
    }
  | { type: 'insertion' | 'extraction'; id?: string; position: XZ; label?: string };
