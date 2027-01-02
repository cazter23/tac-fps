import assert from 'node:assert/strict';
import test from 'node:test';
import { contractPool } from '../src/config/contracts.ts';
import { missions } from '../src/config/missions/index.ts';
import { progression } from '../src/config/progression.ts';
import { createEventBus } from '../src/game/events.ts';
import { createRunStats } from '../src/mission/runStats.ts';
import { generateContractBoard } from '../src/progression/contracts.ts';
import { purchaseIntel, restockConsumable, settleContract } from '../src/progression/economy.ts';
import { quoteIntel, resolveIntelPackage } from '../src/progression/intel.ts';
import { createProfile } from '../src/progression/profile.ts';
import { scoreRun } from '../src/progression/scoring.ts';
import { unlockGear } from '../src/progression/unlocks.ts';
import { createDebriefScreen } from '../src/ui/debrief.ts';
import type { AlertLevel, ContractOffer, DebriefResult, Loadout, ProgressionState } from '../src/types/index.ts';
import { asInvalid, stubGlobal } from './helpers/typing.ts';

interface MockElement {
  tag: string;
  children: MockElement[];
  textContent?: string | number;
  className?: string;
  append(...children: MockElement[]): void;
}

const fresh = (): ProgressionState => ({ ...structuredClone(progression.startingProfile), currency: 2500, tierUnlocked: 2 });
const profileWithStock = (): ProgressionState => unlockGear(unlockGear(fresh(), 'flashbang'), 'smoke-grenade');
const offer = (state: ProgressionState, id = 'nightingale'): ContractOffer =>
  generateContractBoard(contractPool, missions, state, () => 0).find(entry => entry.missionId === id)!;
const result = (contract: ContractOffer, fields: Partial<DebriefResult> = {}): DebriefResult => ({
  missionId: contract.missionId, outcome: 'success', timeSeconds: 0, shotsFired: 0, hits: 0, accuracy: 0,
  objectiveClean: true, civiliansKilled: 0, currencyEarned: 350, ...fields,
});
const carry = (...gadgets: string[]): Loadout => ({ primary: 'rifle-basic', secondary: 'pistol-basic', gadgets });

test('successful settlement pays base and performance once and spends only used consumables', () => {
  const before = profileWithStock();
  before.factionTrust.government = 80;
  const contract = offer(before);
  const debrief = result(contract, { consumablesUsed: { flashbang: 1, 'smoke-grenade': 0 } });
  const { profile, invoice } = settleContract(before, debrief, contract, carry('flashbang', 'smoke-grenade'));
  assert.equal(invoice.total, 850);
  assert.equal(invoice.deposit, 125);
  assert.equal(invoice.balanceDue, 725);
  assert.equal(profile.currency, before.currency + 850);
  assert.deepEqual(invoice.consumablesSpent, { flashbang: 1 });
  assert.deepEqual(profile.consumableStock, { flashbang: 0, 'smoke-grenade': 1 });
  assert.deepEqual(profile.completedOps, [{ missionId: contract.missionId, bestScore: 350, cleanClear: true }]);
  assert.equal(invoice.trustChanges.government, 20);
  assert.deepEqual(before.consumableStock, { flashbang: 1, 'smoke-grenade': 1 });
});

test('civilian casualty deductions are itemized, scale from base pay, and protect deposits', () => {
  for (const highTrust of [false, true]) {
    const before = fresh();
    if (highTrust) before.factionTrust.government = 80;
    const contract = offer(before);
    const deposit = highTrust ? 125 : 0;
    for (const [civiliansKilled, penalty] of [[1, 75], [2, 150], [20, 850 - deposit]]) {
      const debrief = result(contract, { civiliansKilled, objectiveClean: false });
      const { profile, invoice } = settleContract(before, debrief, contract, carry());
      assert.equal(invoice.performanceAward, 350);
      assert.equal(invoice.civilianPenalty, penalty);
      assert.equal(invoice.total, 850 - penalty);
      assert.equal(invoice.balanceDue, 850 - penalty - deposit);
      assert.equal(profile.currency, before.currency + invoice.total);
    }
    const failed = result(contract, { outcome: 'failed', civiliansKilled: 20 });
    const { invoice } = settleContract(before, failed, contract, carry());
    assert.equal(invoice.civilianPenalty, 0);
    assert.equal(invoice.total, deposit);
  }
});

test('the debrief separates time and accuracy from the invoice and itemizes the casualty deduction', t => {
  const before = fresh();
  const contract = offer(before);

  stubGlobal(t, 'document', {
    createElement: (tag: string): MockElement => ({
      tag, children: [],
      append(...children: MockElement[]) { this.children.push(...children); },
    }),
  });
  const displayedRows = (list: MockElement): Record<string, string | number | undefined> => Object.fromEntries(
    list.children.map(({ children: [label, value] }) => [String(label.textContent), value.textContent]),
  );
  const rows: Array<[number, number, number, string, string]> = [
    [400, 0, 0, '6m 40s', '0%'],
    [150, 0, 0, '2m 30s', '0%'],
    [400, 10, 8, '6m 40s', '80%'],
  ];
  for (const [timeSeconds, shotsFired, hits, duration, accuracy] of rows) {
    const debrief = scoreRun({
      missionId: contract.missionId, timeSeconds, shotsFired, hits, civiliansKilled: 1,
      objectives: [{
        id: 'obj-1', type: 'extract', target: 'extract', optional: false, state: 'complete',
        completeOn: { event: 'entity-reached' },
      }],
    });
    const settlement = settleContract(before, debrief, contract, carry());
    const screen = createDebriefScreen(debrief, settlement, [], {}, {} as unknown as HTMLElement) as unknown as MockElement;
    const statsIndex = screen.children.findIndex(node => node.textContent === 'Run statistics');
    const invoiceIndex = screen.children.findIndex(node => node.textContent === 'Contract invoice');
    assert.ok(statsIndex >= 0 && statsIndex < invoiceIndex);
    const stats = displayedRows(screen.children[statsIndex + 1]);
    const invoice = displayedRows(screen.children[invoiceIndex + 1]);
    assert.equal(stats['Time in operation'], duration);
    assert.equal(stats.Accuracy, accuracy);
    assert.equal(invoice['Performance award'], 200);
    assert.equal(invoice['Civilian casualty penalty'], '-75');
    assert.equal(invoice['Credits earned'], 625);
  }
});

const scoringCases: Array<[string, AlertLevel, boolean, number, number, number, number, number, number, number]> = [
  ['no-shot strict ghost', 'unaware', false, 0, 600, 0, 300, 200, 0, 1000],
  ['strict ghost who kills every guard unseen', 'unaware', true, 0, 240, 9, 300, 200, 0, 1000],
  ['Suspicious with no kills', 'suspicious', false, 0, 600, 0, 300, 125, 0, 925],
  ['Alarm', 'alarm', true, 0, 240, 15, 300, 0, 0, 800],
  ['Alarm with a civilian casualty', 'alarm', true, 1, 240, 15, 200, 0, 75, 625],
];

for (const [name, peakAlert, killGuards, civiliansKilled, timeSeconds, shotsFired, performance, stealth, penalty, total] of scoringCases) {
  test('scores and settles a successful ' + name, () => {
    const before = fresh();
    const contract = offer(before);
    const mission = missions[contract.missionId];
    const bus = createEventBus();
    let now = 0;
    const stats = createRunStats(bus, { missionId: mission.id, objectives: mission.objectives, now: () => now });

    if (peakAlert !== 'unaware') bus.emit('alert-changed', { level: peakAlert, previous: 'unaware', cause: 'test' });
    for (let shot = 0; shot < shotsFired; shot++) {
      bus.emit('shot-fired', { weaponId: 'rifle-basic', origin: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: -1 }, ammo: 29 });
    }
    if (killGuards) {
      for (const { id } of mission.enemySpawns) {
        bus.emit('actor-hit', { actorId: id!, damage: 100, point: { x: 0, y: 0, z: 0 } });
        bus.emit('entity-died', { entity: id!, kind: 'enemy' });
      }
    }
    if (civiliansKilled) {
      bus.emit('actor-hit', { actorId: 'civilian-1', damage: 100, point: { x: 0, y: 0, z: 0 } });
      bus.emit('entity-died', { entity: 'civilian-1', kind: 'civilian' });
    }
    for (const { id } of mission.objectives) bus.emit('objective-changed', { id, state: 'complete' });
    now = timeSeconds;
    bus.emit('mission-ended', { outcome: 'success' });

    const debrief = scoreRun(stats.snapshot);
    const { invoice } = settleContract(before, debrief, contract, carry());
    assert.equal(debrief.ghost, peakAlert !== 'alarm');
    assert.equal(debrief.strictGhost, peakAlert === 'unaware');
    assert.equal(invoice.performanceAward, performance);
    assert.equal(invoice.stealthBonus, stealth);
    assert.equal(invoice.civilianPenalty, penalty);
    assert.equal(invoice.total, total);
  });
}

test('ordinary failure pays zero and spends all carried consumables while keeping permanent gear', () => {
  const before = unlockGear(profileWithStock(), 'rangefinder');
  const contract = offer(before);
  const { profile, invoice } = settleContract(before,
    result(contract, { outcome: 'failed', consumablesUsed: { flashbang: 0 } }),
    contract, carry('flashbang', 'rangefinder'));
  assert.equal(profile.currency, before.currency);
  assert.equal(invoice.total, 0);
  assert.deepEqual(profile.consumableStock, { flashbang: 0, 'smoke-grenade': 1 });
  assert.deepEqual(profile.unlockedGear, before.unlockedGear);
  assert.deepEqual(profile.completedOps, []);
  assert.deepEqual(invoice.trustChanges, { government: -5, corporate: 0, underworld: 0 });
});

test('high-trust failure keeps the deposit and carried exotics are permanently lost', () => {
  const before = profileWithStock();
  before.factionTrust.underworld = 80;
  const owned = unlockGear(before, 'arc-prototype');
  const contract = offer(owned, 'ledger');
  const { profile, invoice } = settleContract(owned, result(contract, { outcome: 'failed' }),
    contract, carry('flashbang', 'arc-prototype'));
  assert.equal(invoice.total, 200);
  assert.equal(invoice.balanceDue, 0);
  assert.equal(profile.currency, owned.currency + 200);
  assert.equal(profile.factionTrust.underworld, 75);
  assert.equal(profile.consumableStock.flashbang, 0);
  assert.deepEqual(invoice.lostExotics, ['arc-prototype']);
  assert.ok(!profile.unlockedGear.includes('arc-prototype'));
  assert.strictEqual(unlockGear(profile, 'arc-prototype'), profile);
  assert.strictEqual(unlockGear(before, 'not-a-gear-id'), before);
});

test('settlement spends used quantities on success and all carried quantities on failure', () => {
  const before = restockConsumable(profileWithStock(), 'flashbang', 3);
  const contract = offer(before);
  const packed = carry('flashbang', 'flashbang', 'flashbang');
  const usage = { consumablesUsed: { flashbang: 2 } };
  const success = settleContract(before, result(contract, usage), contract, packed);
  const failure = settleContract(before, result(contract, { ...usage, outcome: 'failed' }), contract, packed);
  assert.deepEqual(success.invoice.consumablesSpent, { flashbang: 2 });
  assert.equal(success.profile.consumableStock.flashbang, 2);
  assert.deepEqual(failure.invoice.consumablesSpent, { flashbang: 3 });
  assert.equal(failure.profile.consumableStock.flashbang, 1);
  assert.equal(before.consumableStock.flashbang, 4);
  assert.throws(() => settleContract(before, result(contract, { consumablesUsed: { flashbang: 4 } }),
    contract, packed), /exceeds deployed loadout/);
  assert.throws(() => settleContract(before, result(contract), contract,
    carry('flashbang', 'flashbang', 'flashbang', 'flashbang', 'flashbang')), /stock/);
  const withExotic = unlockGear({ ...before, factionTrust: { ...before.factionTrust, underworld: 80 } }, 'arc-prototype');
  assert.throws(() => settleContract(withExotic, result(contract), contract, carry('arc-prototype', 'arc-prototype')),
    /only be carried once/);
});

test('settlement rejects invalid use, unavailable stock, and mismatched missions', () => {
  const before = profileWithStock();
  const contract = offer(before);
  const invalidUsages: Array<Record<string, number>> = [
    { flashbang: 2 },
    { 'smoke-grenade': 1 },
    { flashbang: -1 },
    { flashbang: 0.5 },
    asInvalid<Record<string, number>>([]),
  ];
  for (const consumablesUsed of invalidUsages) {
    assert.throws(() => settleContract(before, result(contract, { consumablesUsed }), contract, carry('flashbang')), RangeError);
  }
  assert.throws(() => settleContract({ ...before, consumableStock: {} }, result(contract), contract, carry('flashbang')), /stock/);
  assert.throws(() => settleContract(before, result(contract, { missionId: 'other' }), contract, carry()), /differ/);
});

test('restocks, gated gear, and intel purchases charge only when eligible', () => {
  const before = profileWithStock();
  assert.strictEqual(unlockGear(before, 'arc-prototype'), before);
  const restocked = restockConsumable(before, 'flashbang', 2);
  assert.equal(restocked.currency, before.currency - 2 * progression.gear.flashbang.restockCost);
  assert.equal(restocked.consumableStock.flashbang, 3);
  assert.strictEqual(restockConsumable(before, 'flashbang', 0), before);
  assert.strictEqual(restockConsumable(before, 'breaching-charge'), before);

  const contract = offer(restocked, 'ledger');
  const [quote, patrolQuote] = quoteIntel(contract, restocked.factionTrust.underworld);
  const packet = resolveIntelPackage(missions.ledger, quote, 40, () => 0);
  const patrols = resolveIntelPackage(missions.ledger, patrolQuote, 40, () => 0);
  const broke = { ...restocked, currency: 0 };
  assert.strictEqual(purchaseIntel(broke, contract, packet), broke);
  assert.strictEqual(restockConsumable(broke, 'flashbang'), broke);
  const bought = purchaseIntel(restocked, contract, packet);
  assert.equal(bought.currency, restocked.currency - quote.price);
  assert.strictEqual(purchaseIntel(bought, contract, packet), bought);
  const withPatrols = purchaseIntel(bought, contract, patrols);
  assert.equal(withPatrols.currency, bought.currency - patrolQuote.price);
  assert.deepEqual(withPatrols.purchasedIntel[contract.id], [packet, patrols]);
  assert.strictEqual(purchaseIntel(withPatrols, contract, { ...patrols, price: 0 }), withPatrols);
  assert.strictEqual(purchaseIntel(restocked, contract, { ...patrols, price: 0 }), restocked);
  const { profile, invoice } = settleContract(withPatrols, result(contract), contract, carry());
  assert.equal(invoice.intelCost, quote.price + patrolQuote.price);
  assert.equal(invoice.net, invoice.total - quote.price - patrolQuote.price);
  assert.equal(profile.currency, restocked.currency + invoice.net);
  assert.deepEqual(profile.purchasedIntel, {});
});

test('invoice honors the frozen base deduction or clean-bonus withholding', () => {
  const before = fresh();
  before.factionTrust.underworld = 39;
  const short = offer(before, 'ledger');
  assert.equal(settleContract(before, result(short), short, carry()).invoice.payoutDeduction, 200);
  const withhold = generateContractBoard(contractPool, missions, before, () => 0.3)
    .find(entry => entry.missionId === 'ledger')!;
  assert.equal(settleContract(before, result(withhold), withhold, carry()).invoice.cleanBonusWithheld, 100);
  assert.equal(settleContract(before, result(withhold, { objectiveClean: false }),
    withhold, carry()).invoice.cleanBonusWithheld, 0);
});

test('legacy owners receive one unit and saved empty stock never refills on load', () => {
  let value: string | null = JSON.stringify({
    ...fresh(), version: 2, unlockedGear: [...fresh().unlockedGear, 'flashbang'], consumableStock: undefined,
  });
  const store = createProfile({ getItem: () => value, setItem: (_key, json) => { value = json; } });
  const migrated = store.load();
  assert.deepEqual(migrated.consumableStock, { flashbang: 1 });
  const contract = offer(migrated);
  const failed = settleContract(migrated, result(contract, { outcome: 'failed' }), contract, carry('flashbang')).profile;
  store.save(failed);
  assert.deepEqual(store.load().consumableStock, { flashbang: 0 });
  assert.deepEqual(store.importJson(store.exportJson()), failed);
});

const stealthCases: Array<[string, Partial<DebriefResult>, number]> = [
  ['ghost only', { ghost: true, kills: 1 }, 0.25],
  ['strict ghost', { ghost: true, strictGhost: true, kills: 1 }, 0.40],
  ['non-lethal only', { nonLethalTakedowns: 1 }, 0.15],
  ['ghost plus non-lethal', { ghost: true, nonLethalTakedowns: 1 }, 0.40],
  ['strict ghost plus non-lethal', { strictGhost: true, nonLethalTakedowns: 1 }, 0.55],
  ['ghost with zero takedowns', { ghost: true }, 0.25],
  ['non-lethal takedown with a civilian casualty', { nonLethalTakedowns: 1, civiliansKilled: 1 }, 0],
  ['failed run', { outcome: 'failed', strictGhost: true, nonLethalTakedowns: 1 }, 0],
];

for (const [name, fields, fraction] of stealthCases) {
  test('settlement pays the expected stealth bonus for ' + name, () => {
    const before = fresh();
    const contract = offer(before);
    const debrief = result(contract, { kills: 0, nonLethalTakedowns: 0, ...fields });
    const { profile, invoice } = settleContract(before, debrief, contract, carry());
    const bonus = Math.round(contract.pay.base * fraction);
    const ordinaryPay = debrief.outcome === 'success' ? contract.pay.base + debrief.currencyEarned : 0;
    assert.equal(invoice.stealthBonus, bonus);
    const casualtyPenalty = fields.civiliansKilled === 1 ? 75 : 0;
    assert.equal(invoice.civilianPenalty, casualtyPenalty);
    assert.equal(invoice.total, ordinaryPay + bonus - casualtyPenalty);
    assert.equal(profile.currency, before.currency + ordinaryPay + bonus - casualtyPenalty);
  });
}

test('only a designated elimination kill is exempt from the non-lethal rule', () => {
  const before = fresh();
  const mission = missions['hvt-01'];
  const contract = { ...offer(before), missionId: mission.id };
  const stats = {
    missionId: mission.id, timeSeconds: 200, shotsFired: 1, hits: 1, civiliansKilled: 0,
    objectives: mission.objectives.map(objective => ({ ...objective, state: 'complete' as const })),
    nonLethalTakedowns: 1,
  };
  const killCases: Array<[string[], number]> = [
    [['commander'], Math.round(contract.pay.base * 0.15)],
    [['commander', 'gate-guard'], 0],
  ];
  for (const [killedEntities, expected] of killCases) {
    const debrief = scoreRun({ ...stats, kills: killedEntities.length, killedEntities });
    const { invoice } = settleContract(before, debrief, contract, carry());
    assert.deepEqual(debrief.killedEntities, killedEntities);
    assert.equal(invoice.stealthBonus, expected);
  }
});
