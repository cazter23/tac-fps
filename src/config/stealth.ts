interface StealthConfig {
  suspiciousCooldownSeconds: number;
  reinforcementWarningLeadSeconds: number;
  handlerLineSeconds: number;
}

export const stealth = {
  suspiciousCooldownSeconds: 20,
  reinforcementWarningLeadSeconds: 5, // the handler warns this long before Alarm reinforcements spawn
  handlerLineSeconds: 5,              // a handler radio line stays on screen this long
} satisfies StealthConfig;
