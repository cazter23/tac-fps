import type { KeyBindings } from './common.ts';
import type { AlertLevel, MissionIntelTruth, MissionOutcome, ObjectiveDef, PatrolWaypoint } from './mission.ts';

export type FactionId = 'government' | 'corporate' | 'underworld';
export type IntelQuality = 'reliable' | 'incomplete' | 'unreliable';
export type IntelKind = 'guards' | 'patrols' | 'floor-plan' | 'objective';

export interface PatrolSchedule {
  guardId: string;
  patrolRoute: PatrolWaypoint[];
  checkIn?: { intervalSeconds: number };
}

export interface IntelPackage {
  id: string;
  contractId: string;
  faction: FactionId;
  kind: IntelKind;
  price: number;
  estimatedEnemies?: number;
  patrolSchedules?: PatrolSchedule[];
  floorPlanId?: string;
  targetLocation?: string;
}

export type ContractPaymentMode = 'on-delivery' | 'deposit';

export interface ContractSupport {
  kind: string;
  target?: string;
  targets?: string[];
  seconds?: number;
}

export interface ContractOffer {
  id: string;
  client: string;
  faction: FactionId;
  missionId: string;
  minimumTrust?: number;
  pay: { base: number; deposit?: number };
  terms: {
    summary: string;
    payment: ContractPaymentMode;
    payoutRisk: boolean | number;
  };
  settlement?: {
    deduction: number;
    withholdCleanBonus: boolean;
  };
  intelQuality: IntelQuality;
  support: ContractSupport[];
  pinned?: boolean;
}

export interface ContractOfferSeed extends Omit<ContractOffer, 'terms' | 'intelQuality' | 'support'> {
  support?: ContractSupport[];
}

export interface OperationRequirements {
  ops?: number;
  cleanClears?: number;
}

export type GearKind = 'consumable' | 'permanent' | 'exotic';

export interface GearDef {
  name: string;
  description: string;
  cost: number;
  tier: number;
  loadoutCost: number;
  kind: GearKind;
  restockCost?: number;
  operationRequirements?: OperationRequirements;
  faction?: FactionId;
  minimumTrust?: number;
}

export interface PerkDef {
  name: string;
  description: string;
  cost: number;
  tier: number;
  flags?: Record<string, boolean | string>;
  statMultipliers?: Record<string, Record<string, number>>;
  operationRequirements?: OperationRequirements;
}

export type FireMode = 'semi' | 'auto';

export interface RecoilDef {
  pitch: number;
  ramp: number;
  maxScale: number;
  yawJitter: number;
  yawDrift: number;
  recover: number;
  recoverDelay: number;
  recoverRate: number;
  stringReset: number;
}

export interface WeaponDef {
  id: string;
  name: string;
  damage: number;
  fireRate: number;
  fireModes: FireMode[];
  magazine: number;
  spareMags: number;
  reloadSeconds: number;
  range: number;
  suppressed: boolean;
  noise: 'gunshot' | 'suppressed-shot';
  audioCueId: string;
  recoil: RecoilDef;
}

export type GunsmithSlot = 'optic' | 'muzzle' | 'underbarrel' | 'magazine' | 'stock';
export type GunsmithSlots = Partial<Record<GunsmithSlot, string>>;

export interface AttachmentDef {
  id: string;
  name: string;
  slot: GunsmithSlot;
  modifiers: Record<string, number>;
}

export interface OperatorGearSlots {
  head?: string;
  eyes?: string;
  torso?: string;
  rig?: string;
  belt?: string;
  feet?: string;
  backpack?: string;
}

export interface Loadout {
  primary: string;
  secondary: string;
  gadgets: string[];
  operatorGear?: OperatorGearSlots;
  attachments?: {
    primary?: GunsmithSlots;
    secondary?: GunsmithSlots;
  };
  perks?: string[];
}

export interface LoadoutValidation {
  errors: string[];
  cost: number;
  budget: number | undefined;
  gadgetsUsed: number;
  gadgetSlots: number | undefined;
}

export type StanceInputMode = 'hold' | 'toggle';

export interface Settings {
  mouseSensitivity: number;
  invertY: boolean;
  fov: number;
  volume: number;
  effectsVolume: number;
  ambienceVolume: number;
  leanMode: StanceInputMode;
  crouchMode: StanceInputMode;
  keybindings: KeyBindings;
}

export interface BindingConflict {
  code: string;
  actions: string[];
}

export interface RunStatsSnapshot {
  missionId: string;
  outcome?: MissionOutcome;
  timeSeconds: number;
  shotsFired: number;
  hits: number;
  civiliansKilled: number;
  collateralCivilians?: number;
  kills?: number;
  killedEntities?: string[];
  nonLethalTakedowns?: number;
  peakAlert?: AlertLevel;
  objectives: ObjectiveDef[];
  consumablesUsed?: Record<string, number>;
}

export interface DebriefResult {
  missionId: string;
  outcome: MissionOutcome;
  timeSeconds: number;
  shotsFired: number;
  hits: number;
  accuracy: number;
  civiliansKilled: number;
  collateralCivilians?: number;
  objectiveClean: boolean;
  currencyEarned: number;
  consumablesUsed?: Record<string, number>;
  kills?: number;
  killedEntities?: string[];
  nonTargetKills?: number;
  nonLethalTakedowns?: number;
  peakAlert?: AlertLevel;
  ghost?: boolean;
  strictGhost?: boolean;
}

export interface ContractInvoiceSummary {
  deposit: number;
  balanceDue: number;
  total: number;
  intelCost: number;
  net: number;
}

export interface BriefingTruth extends MissionIntelTruth {
  estimatedEnemies: number;
  patrolSchedules: PatrolSchedule[];
}

export interface ContractInvoice extends ContractInvoiceSummary {
  basePay: number;
  performanceAward: number;
  stealthBonus: number;
  payoutDeduction: number;
  cleanBonusWithheld: number;
  civilianPenalty: number;
  trustChanges: Partial<Record<FactionId, number>>;
  consumablesSpent: Record<string, number>;
  lostExotics: string[];
}

export interface Settlement {
  profile: ProgressionState;
  invoice: ContractInvoice;
}

export type ContractStyle = 'ghost' | 'loud' | 'quiet' | 'unknown';

export interface ContractHistoryEntry {
  contractId: string;
  missionId: string;
  client: string;
  faction: FactionId;
  outcome: MissionOutcome;
  style: ContractStyle;
  civiliansKilled: number;
  newTier: number | null;
  invoice: ContractInvoiceSummary;
}

export interface CompletedOp {
  missionId: string;
  bestScore: number;
  cleanClear: boolean;
}

export interface CareerStats {
  runs: number;
  ghostClears: number;
  peakAlert: AlertLevel | null;
  quietRuns: number;
  loudRuns: number;
  kills: number;
  nonLethalTakedowns: number;
  civiliansKilled: number;
  codename: string | null;
}

export type CareerCounterKey = {
  [K in keyof CareerStats]: CareerStats[K] extends number ? K : never;
}[keyof CareerStats];

export interface ProgressionState {
  version: number;
  reputation: number;
  factionTrust: Record<FactionId, number>;
  currency: number;
  consumableStock: Record<string, number>;
  lostExotics: string[];
  purchasedIntel: Record<string, IntelPackage[]>;
  intelArchive: IntelPackage[];
  preferredLoadout: Loadout | null;
  contractHistory: ContractHistoryEntry[];
  career: CareerStats;
  unlockedGear: string[];
  unlockedPerks: string[];
  completedOps: CompletedOp[];
  tierUnlocked: number;
}

export interface DeploymentStart {
  contract: ContractOffer;
  insertionId: string;
  loadout: Loadout;
  briefing: IntelPackage[];
  truth: BriefingTruth;
}

export interface DeploymentRecord extends DeploymentStart {
  id: string;
  missionId: string;
  result?: DebriefResult;
}
