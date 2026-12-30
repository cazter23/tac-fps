interface ReconConfig {
  maxTags: number;
  spotSeconds: number;
  identifySeconds: number;
}

export const recon = {
  maxTags: 6,
  spotSeconds: 0.5,
  identifySeconds: 1.5,
} satisfies ReconConfig;
