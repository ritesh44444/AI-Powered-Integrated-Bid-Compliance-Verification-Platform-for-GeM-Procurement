import type { RiskLevel, VerificationCheck } from '../types/compliance';

export function calculateComplianceScore(checks: VerificationCheck[]): number {
  if (checks.length === 0) return 0;
  let totalWeight = 0;
  let earnedWeight = 0;

  for (const check of checks) {
    totalWeight += check.weight;
    if (check.status === 'PASS') {
      earnedWeight += check.weight;
    } else if (check.status === 'WARN') {
      earnedWeight += check.weight * 0.55;
    } else if (check.status === 'PENDING') {
      earnedWeight += check.weight * 0.25;
    }
  }

  if (totalWeight === 0) return 0;
  return Math.round((earnedWeight / totalWeight) * 100);
}

export function classifyRiskLevel(
  score: number,
  checks: VerificationCheck[]
): RiskLevel {
  const failedMandatory = checks.filter(
    (c) =>
      c.status === 'FAIL' &&
      (c.check === 'GSTN' || c.check === 'PAN_MCA21' || c.check === 'EMD')
  ).length;
  const failCount = checks.filter((c) => c.status === 'FAIL').length;

  if (failedMandatory >= 2 || score < 55 || failCount >= 3) {
    return 'CRITICAL';
  }
  if (failedMandatory >= 1 || score < 72 || failCount >= 1) {
    return 'HIGH';
  }
  if (score < 88 || checks.some((c) => c.status === 'WARN' || c.status === 'PENDING')) {
    return 'MEDIUM';
  }
  return 'LOW';
}

export function summarizeChecks(checks: VerificationCheck[]): {
  pass: number;
  warn: number;
  fail: number;
  pending: number;
} {
  return checks.reduce(
    (acc, check) => {
      if (check.status === 'PASS') acc.pass += 1;
      else if (check.status === 'WARN') acc.warn += 1;
      else if (check.status === 'FAIL') acc.fail += 1;
      else acc.pending += 1;
      return acc;
    },
    { pass: 0, warn: 0, fail: 0, pending: 0 }
  );
}
