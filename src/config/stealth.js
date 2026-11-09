export const stealth = {
  suspiciousCooldownSeconds: 20,
};

export const missionAlertRules = {
  nightingale: [{ level: 'alarm', effect: 'reinforcements', delaySeconds: 30 }],
  lullaby: [{ level: 'alarm', effect: 'target-flees', target: 'commander' }],
  ledger: [{ level: 'alarm', effect: 'intel-wiped', target: 'radio-ledger' }],
};
