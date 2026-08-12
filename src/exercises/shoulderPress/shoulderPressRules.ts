import { FormIssueDetail, FormScoreBreakdown } from '../types';

export type ShoulderPressIssue =
  | 'INCOMPLETE_OVERHEAD_LOCKOUT'
  | 'INCOMPLETE_LOWERING'
  | 'ARM_ASYMMETRY'
  | 'GOOD_FORM';

export const SHOULDER_PRESS_ISSUE_DEFINITIONS: Record<ShoulderPressIssue, FormIssueDetail> = {
  INCOMPLETE_OVERHEAD_LOCKOUT: {
    id: 'INCOMPLETE_OVERHEAD_LOCKOUT',
    title: 'Incomplete Overhead Lockout',
    message: 'Press fully overhead until arms are extended overhead.',
    severity: 'warning',
  },
  INCOMPLETE_LOWERING: {
    id: 'INCOMPLETE_LOWERING',
    title: 'Incomplete Lowering',
    message: 'Control the lowering phase all the way back to shoulder height.',
    severity: 'warning',
  },
  ARM_ASYMMETRY: {
    id: 'ARM_ASYMMETRY',
    title: 'Arm Press Asymmetry',
    message: 'Try to keep both arms pressing and extending symmetrically.',
    severity: 'warning',
  },
  GOOD_FORM: {
    id: 'GOOD_FORM',
    title: 'Good Form',
    message: 'Great shoulder press! Full overhead extension and arm symmetry.',
    severity: 'success',
  },
};

export interface ShoulderPressThresholds {
  startElbowAngle: number;       // <= 100° racked position at shoulders
  overheadLockoutTarget: number; // >= 155° overhead extension
  lockoutWarningThreshold: number; // < 145° max extension triggers lockout warning
  maxAllowedSymmetryDiff: number; // max 22° difference between left & right arm extension
}

export const DEFAULT_SHOULDER_PRESS_THRESHOLDS: ShoulderPressThresholds = {
  startElbowAngle: 100,
  overheadLockoutTarget: 155,
  lockoutWarningThreshold: 145,
  maxAllowedSymmetryDiff: 22,
};

export function evaluateShoulderPressForm(
  maxElbowAngle: number,
  minElbowAngle: number,
  maxSymmetryDiff: number,
  thresholds: ShoulderPressThresholds = DEFAULT_SHOULDER_PRESS_THRESHOLDS
): {
  scoreBreakdown: FormScoreBreakdown;
  issues: ShoulderPressIssue[];
  issueDetails: FormIssueDetail[];
} {
  // 1. Lockout ROM Score
  let romScore = 100;
  if (maxElbowAngle >= thresholds.overheadLockoutTarget) {
    romScore = 100;
  } else if (maxElbowAngle >= thresholds.lockoutWarningThreshold) {
    romScore = Math.round(75 + ((maxElbowAngle - 145) / 10) * 25);
  } else {
    romScore = Math.max(0, Math.round(75 - (145 - maxElbowAngle) * 3));
  }

  // 2. Symmetry Score
  let symmetryScore = 100;
  if (maxSymmetryDiff <= 10) {
    symmetryScore = 100;
  } else if (maxSymmetryDiff <= thresholds.maxAllowedSymmetryDiff) {
    symmetryScore = Math.round(75 + ((22 - maxSymmetryDiff) / 12) * 25);
  } else {
    symmetryScore = Math.max(0, Math.round(75 - (maxSymmetryDiff - 22) * 3));
  }

  // 3. Lowering Descent Score
  let loweringScore = 100;
  if (minElbowAngle <= 105) {
    loweringScore = 100;
  } else {
    loweringScore = Math.max(0, Math.round(100 - (minElbowAngle - 105) * 2.5));
  }

  const totalScore = Math.round(0.50 * romScore + 0.30 * symmetryScore + 0.20 * loweringScore);

  const issues: ShoulderPressIssue[] = [];

  if (maxElbowAngle < thresholds.lockoutWarningThreshold && maxElbowAngle > 0) {
    issues.push('INCOMPLETE_OVERHEAD_LOCKOUT');
  }

  if (maxSymmetryDiff > thresholds.maxAllowedSymmetryDiff) {
    issues.push('ARM_ASYMMETRY');
  }

  if (minElbowAngle > 115) {
    issues.push('INCOMPLETE_LOWERING');
  }

  if (issues.length === 0) {
    issues.push('GOOD_FORM');
  }

  const issueDetails = issues.map((id) => SHOULDER_PRESS_ISSUE_DEFINITIONS[id]);

  return {
    scoreBreakdown: {
      depthScore: romScore,
      torsoScore: loweringScore,
      symmetryScore,
      totalScore,
    },
    issues,
    issueDetails,
  };
}
