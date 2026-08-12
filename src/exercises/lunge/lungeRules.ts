import { FormIssueDetail, FormScoreBreakdown } from '../types';

export type LungeIssue =
  | 'INSUFFICIENT_DEPTH'
  | 'EXCESSIVE_TORSO_LEAN'
  | 'POOR_KNEE_ALIGNMENT'
  | 'GOOD_FORM';

export const LUNGE_ISSUE_DEFINITIONS: Record<LungeIssue, FormIssueDetail> = {
  INSUFFICIENT_DEPTH: {
    id: 'INSUFFICIENT_DEPTH',
    title: 'Insufficient Depth',
    message: 'Increase your lunge depth until your front knee reaches 90 degrees.',
    severity: 'warning',
  },
  EXCESSIVE_TORSO_LEAN: {
    id: 'EXCESSIVE_TORSO_LEAN',
    title: 'Torso Instability',
    message: 'Keep your torso stable and upright throughout the lunge.',
    severity: 'warning',
  },
  POOR_KNEE_ALIGNMENT: {
    id: 'POOR_KNEE_ALIGNMENT',
    title: 'Knee Alignment',
    message: 'Maintain better knee alignment tracking over your toes.',
    severity: 'warning',
  },
  GOOD_FORM: {
    id: 'GOOD_FORM',
    title: 'Good Form',
    message: 'Great lunge form! Strong balance and depth.',
    severity: 'success',
  },
};

export interface LungeThresholds {
  standingKneeAngle: number;    // >= 155° standing
  descendingKneeAngle: number;  // < 145° descent initiation
  bottomKneeTarget: number;     // <= 95° lead knee depth
  depthWarningThreshold: number; // > 100° min knee angle triggers warning
  maxTorsoLean: number;         // > 30° forward torso lean warning
}

export const DEFAULT_LUNGE_THRESHOLDS: LungeThresholds = {
  standingKneeAngle: 155,
  descendingKneeAngle: 145,
  bottomKneeTarget: 95,
  depthWarningThreshold: 100,
  maxTorsoLean: 30,
};

export function evaluateLungeForm(
  minKneeAngle: number,
  maxTorsoLean: number,
  kneeValgusScore: number,
  thresholds: LungeThresholds = DEFAULT_LUNGE_THRESHOLDS
): {
  scoreBreakdown: FormScoreBreakdown;
  issues: LungeIssue[];
  issueDetails: FormIssueDetail[];
} {
  // 1. Depth Score
  let depthScore = 100;
  if (minKneeAngle <= 88) {
    depthScore = 100;
  } else if (minKneeAngle <= thresholds.bottomKneeTarget) {
    depthScore = Math.round(85 + ((95 - minKneeAngle) / 7) * 15);
  } else if (minKneeAngle <= thresholds.depthWarningThreshold) {
    depthScore = Math.round(60 + ((100 - minKneeAngle) / 5) * 25);
  } else {
    depthScore = Math.max(0, Math.round(60 - (minKneeAngle - 100) * 2));
  }

  // 2. Torso Stability Score
  let torsoScore = 100;
  if (maxTorsoLean <= 18) {
    torsoScore = 100;
  } else if (maxTorsoLean <= thresholds.maxTorsoLean) {
    torsoScore = Math.round(75 + ((30 - maxTorsoLean) / 12) * 25);
  } else {
    torsoScore = Math.max(0, Math.round(75 - (maxTorsoLean - 30) * 2.5));
  }

  // 3. Knee Alignment Score
  const kneeAlignmentScore = Math.min(100, Math.max(0, kneeValgusScore));

  const totalScore = Math.round(0.50 * depthScore + 0.30 * torsoScore + 0.20 * kneeAlignmentScore);

  const issues: LungeIssue[] = [];

  if (minKneeAngle > thresholds.depthWarningThreshold) {
    issues.push('INSUFFICIENT_DEPTH');
  }

  if (maxTorsoLean > thresholds.maxTorsoLean) {
    issues.push('EXCESSIVE_TORSO_LEAN');
  }

  if (kneeValgusScore < 70) {
    issues.push('POOR_KNEE_ALIGNMENT');
  }

  if (issues.length === 0) {
    issues.push('GOOD_FORM');
  }

  const issueDetails = issues.map((id) => LUNGE_ISSUE_DEFINITIONS[id]);

  return {
    scoreBreakdown: {
      depthScore,
      torsoScore,
      kneeAlignmentScore,
      totalScore,
    },
    issues,
    issueDetails,
  };
}
