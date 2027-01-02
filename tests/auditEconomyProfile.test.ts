import assert from 'node:assert/strict';
import test from 'node:test';
import { contractPool } from '../src/config/contracts.ts';
import { missions } from '../src/config/missions/index.ts';
import { progression } from '../src/config/progression.ts';
import { generateContractBoard } from '../src/progression/contracts.ts';
import { purchaseIntel, settleContract } from '../src/progression/economy.ts';
import { createProfile } from '../src/progression/profile.ts';
import type {
  ContractInvoice,
  ContractOffer,
  DebriefResult,
  IntelKind,
  IntelPackage,
  Loadout,
  ProgressionState,
  StorageAdapter,
} from '../src/types/index.ts';
import { asInvalid } from './helpers/typing.ts';

const storageKey = progression.storageKey;
const fresh = (): ProgressionState => ({ ...structuredClone(progression.startingProfile), currency: 2500, tierUnlocked: 2 });
const offer = (state: ProgressionState, id = 'nightingale'): ContractOffer =>
  generateContractBoard(contractPool, missions, state, () => 0).find(entry => entry.missionId === id)!;
const carry = (...gadgets: string[]): Loadout => ({ primary: 'rifle-basic', secondary: 'pistol-basic', gadgets });

function memoryStorage(): StorageAdapter & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value); },
  };
}

type TestInvoice = ContractInvoice & { id: string };

const invoice = (id: string): TestInvoice => ({
  basePay: 0, deposit: 0, balanceDue: 100, total: 100, intelCost: 0, net: 100,
  performanceAward: 100, stealthBonus: 0, payoutDeduction: 0, cleanBonusWithheld: 0,
  civilianPenalty: 0, trustChanges: {}, consumablesSpent: {}, lostExotics: [], id,
});

test('purchaseIntel returns the profile unchanged when a packet kind has no matching quote', () => {
  const before = fresh();
  const contract = offer(before);
  let kindReads = 0;
  const packet: IntelPackage = {
    id: contract.id + '-intel-guards',
    contractId: contract.id,
    faction: contract.faction,
    price: 0,
    // Mirrors isIntelPackage validation and the duplicate-purchase check, then reports a kind with no quote.
    get kind(): IntelKind {
      kindReads += 1;
      return kindReads <= 4 ? 'guards' : asInvalid<IntelKind>('unavailable-kind');
    },
  };
  assert.doesNotThrow(() => {
    const after = purchaseIntel(before, contract, packet);
    assert.strictEqual(after, before);
  });
  assert.ok(kindReads > 4, 'expected purchaseIntel to reach the quote lookup');
});

test('settleContract settles contracts without optional settlement terms', () => {
  const before = fresh();
  const { settlement: _settlement, ...rest } = offer(before);
  const contract: ContractOffer = rest;
  assert.equal(contract.settlement, undefined);
  const result: DebriefResult = {
    missionId: contract.missionId, outcome: 'success', timeSeconds: 0, shotsFired: 0, hits: 0, accuracy: 0,
    objectiveClean: true, civiliansKilled: 0, currencyEarned: 350,
  };
  const { invoice: settled } = settleContract(before, result, contract, carry());
  assert.equal(settled.payoutDeduction, 0);
  assert.equal(settled.cleanBonusWithheld, 0);
});

test('profile.reset clears previously saved settlement receipts', () => {
  const storage = memoryStorage();
  const profile = createProfile(storage);
  profile.saveSettlement(profile.load(), 'dep-1', invoice('dep-1'));
  assert.deepEqual(profile.settlementReceipt('dep-1'), invoice('dep-1'));
  profile.reset();
  assert.equal(profile.settlementReceipt('dep-1'), null);
  assert.deepEqual(profile.load(), progression.startingProfile);
});

test('profile.saveSettlement bounds stored receipts and retains the newest', () => {
  const storage = memoryStorage();
  const profile = createProfile(storage);
  const max = progression.maxSettlementReceipts;
  for (let i = 0; i < max + 5; i++) {
    profile.saveSettlement(profile.load(), `dep-${i}`, invoice(`dep-${i}`));
  }
  const saved = JSON.parse(storage.getItem(storageKey)!) as { settlementReceipts: Record<string, unknown> };
  const keys = Object.keys(saved.settlementReceipts);
  assert.equal(keys.length, max);
  for (let i = 0; i < 5; i++) {
    assert.equal(profile.settlementReceipt(`dep-${i}`), null);
  }
  assert.equal(keys[0], 'dep-5');
  assert.equal(keys.at(-1), `dep-${max + 4}`);
  assert.deepEqual(profile.settlementReceipt(`dep-${max + 4}`), invoice(`dep-${max + 4}`));
});
