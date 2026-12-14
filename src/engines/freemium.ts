export interface SwanGoTierLimits {
  maxWorkspaces: number;
  maxMembersPerWorkspace: number;
  maxShareTtlHours: number;
  maxDecisionAlphaTracked: number;
  reportsMonthlyLimit: number;
  dailyAiCopilotTurns: number;
  fullCorrelationMatrix: boolean;
  multiScenarioStressAndDca: boolean;
  reviewerAccuracyAnalytics: boolean;
  visionReceiptOcr: boolean;
  monteCarloDeepLab: boolean;
}

/**
 * SwanGo v2 is 100% Free, Open-Source (Apache-2.0), and Zero-Cloud.
 * Every analytical, quantitative, and on-device AI capability is unlocked for all users.
 */
export function getSwanGoTierLimits(_tier: "free" | "pro" = "free", _isAdmin = false): SwanGoTierLimits {
  return {
    maxWorkspaces: 999,
    maxMembersPerWorkspace: 999,
    maxShareTtlHours: 720,
    maxDecisionAlphaTracked: 9999,
    reportsMonthlyLimit: 9999,
    dailyAiCopilotTurns: 9999,
    fullCorrelationMatrix: true,
    multiScenarioStressAndDca: true,
    reviewerAccuracyAnalytics: true,
    visionReceiptOcr: true,
    monteCarloDeepLab: true,
  };
}
