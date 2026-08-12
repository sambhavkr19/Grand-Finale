import { FormIssueDetail, FormScoreBreakdown } from '../types';

export type BicepCurlIssue =
  | 'INCOMPLETE_CURL'
  | 'INCOMPLETE_EXTENSION'
  | 'ELBOW_SWAY'
  | 'GOOD_FORM';

export const BICEP_CURL_ISSUE_DEFINITIONS: Record<BicepCurlIssue, FormIssueDetail> = {
  INCOMPLETE_CURL: {
    id: 'INCOMPLETE_CURL',
    title: 'Incomplete Curl',
    message: 'Complete the curl at the top (bend elbow fully).',
    severity: 'warning',
  },
  INCOMPLETE_EXTENSION: {
    id: 'INCOMPLETE_EXTENSION',
    title: 'Incomplete Extension',
    message: 'Control the lowering phase and fully extend your arm at the bottom.',
    severity: 'warning',
  },
  ELBOW_SWAY: {
    id: 'ELBOW_SWAY',
    title: 'Upper Arm Sway',
    message: 'Keep your upper arm stable and pinned near your torso.',
    severity: 'warning',
  },
  GOOD_FORM: {
    id: 'GOOD_FORM',
    title: 'Good Form',
    message: 'Great curl! Full range of motion and upper arm control.',
    severity: 'success',
  },
};

export interface BicepCurlThresholds {
  extendedAngle: number;       // >= 150° full extension
  topCurlTarget: number;       // <= 50° full curl contraction
  topWarningThreshold: number; // > 60° min elbow angle triggers warning
  minExtensionTarget: number;  // >= 145° max extension at bottom
  maxAllowedSwayAngle: number; // max 25° upper arm drift from vertical
}

export const DEFAULT_BICEP_CURL_THRESHOLDS: BicepCurlThresholds = {
  extendedAngle: 150,
  topCurlTarget: 50,
  topWarningThreshold: 60,
  minExtensionTarget: 145,
  maxAllowedSwayAngle: 25,
};

export function evaluateBicepCurlForm(
  minElbowAngle: number,
  maxExtensionAngle: number,
  maxElbowSway: number,
  thresholds: BicepCurlThresholds = DEFAULT_BICEP_CURL_THRESHOLDS
): {
  scoreBreakdown: FormScoreBreakdown;
  issues: BicepCurlIssue[];
  issueDetails: FormIssueDetail[];
} {
  // 1. Contraction Score
  let romScore = 100;
  if (minElbowAngle <= thresholds.topCurlTarget) {
    romScore = 100;
  } else if (minElbowAngle <= thresholds.topWarningThreshold) {
    romScore = Math.round(80 + ((60 - minElbowAngle) / 10) * 20);
  } else {
    romScore = Math.max(0, Math.round(80 - (minElbowAngle - 60) * 2));
  }

  // 2. Extension Score
  let extScore = 100;
  if (maxExtensionAngle >= thresholds.minExtensionTarget) {
    extScore = 100;
  } else {
    extScore = Math.max(0, Math.round(100 - (thresholds.minExtensionTarget - maxExtensionAngle) * 3));
  }

  // 3. Stability Score
  let stabilityScore = 100;
  if (maxElbowSway <= 12) {
    stabilityScore = 100;
  } else if (maxElbowSway <= thresholds.maxAllowedSwayAngle) {
    stabilityScore = Math.round(75 + ((thresholds.maxAllowedSwayAngle - maxElbowSway) / 13) * 25);
  } else {
    stabilityScore = Math.max(0, Math.round(75 - (maxElbowSway - thresholds.maxAllowedSwayAngle) * 2.5));
  }

  const totalScore = Math.round(0.45 * romScore + 0.25 * extScore + 0.30 * stabilityScore);

  const issues: BicepCurlIssue[] = [];

  if (minElbowAngle > thresholds.topWarningThreshold) {
    issues.push('INCOMPLETE_CURL');
  }

  if (maxExtensionAngle < thresholds.minExtensionTarget && maxExtensionAngle > 0) {
    issues.push('INCOMPLETE_EXTENSION');
  }

  if (maxElbowSway > thresholds.maxAllowedSwayAngle) {
    issues.push('ELBOW_SWAY');
  }

  if (issues.length === 0) {
    issues.push('GOOD_FORM');
  }

  const issueDetails = issues.map((id) => BICEP_CURL_ISSUE_DEFINITIONS[id]);

  return {
    scoreBreakdown: {
      depthScore: romScore,
      torsoScore: stabilityScore,
      romScore,
      stabilityScore,
      totalScore,
    },
    issues,
    issueDetails,
  };
}
