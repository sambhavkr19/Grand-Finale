import { SquatThresholds } from '../../config/thresholds';
import { FormIssueDetail, FormScoreBreakdown } from '../types';

export type SquatIssue =
  | 'INSUFFICIENT_DEPTH'
  | 'EXCESSIVE_TORSO_LEAN'
  | 'POOR_KNEE_ALIGNMENT'
  | 'GOOD_FORM';

export const SQUAT_ISSUE_DEFINITIONS: Record<SquatIssue, FormIssueDetail> = {
  INSUFFICIENT_DEPTH: {
    id: 'INSUFFICIENT_DEPTH',
    title: 'Insufficient Depth',
    message: 'Go deeper. Aim for thighs parallel to the floor.',
    severity: 'warning',
  },
  EXCESSIVE_TORSO_LEAN: {
    id: 'EXCESSIVE_TORSO_LEAN',
    title: 'Excessive Torso Lean',
    message: 'Keep your chest up and reduce forward lean.',
    severity: 'warning',
  },
  POOR_KNEE_ALIGNMENT: {
    id: 'POOR_KNEE_ALIGNMENT',
    title: 'Knee Inward Collapse',
    message: 'Keep your knees aligned over your toes.',
    severity: 'warning',
  },
  GOOD_FORM: {
    id: 'GOOD_FORM',
    title: 'Good Form',
    message: 'Great execution! Maintain your posture.',
    severity: 'success',
  },
};

export function calculateDepthScore(minKneeAngle: number, thresholds: SquatThresholds): number {
  if (minKneeAngle <= thresholds.idealDepthAngle) {
    return 100;
  } else if (minKneeAngle <= thresholds.bottomKneeAngleTarget) {
    const ratio = (thresholds.bottomKneeAngleTarget - minKneeAngle) / (thresholds.bottomKneeAngleTarget - thresholds.idealDepthAngle);
    return Math.round(85 + ratio * 14);
  } else if (minKneeAngle <= thresholds.depthWarningThreshold) {
    const ratio = (thresholds.depthWarningThreshold - minKneeAngle) / (thresholds.depthWarningThreshold - thresholds.bottomKneeAngleTarget);
    return Math.round(60 + ratio * 24);
  } else {
    const excess = minKneeAngle - thresholds.depthWarningThreshold;
    return Math.max(0, Math.round(60 - excess * 2));
  }
}

export function calculateTorsoScore(maxTorsoLean: number, thresholds: SquatThresholds): number {
  if (maxTorsoLean <= thresholds.idealTorsoLeanMax) {
    return 100;
  } else if (maxTorsoLean <= thresholds.maxAllowedTorsoLean) {
    const range = thresholds.maxAllowedTorsoLean - thresholds.idealTorsoLeanMax;
    const ratio = (thresholds.maxAllowedTorsoLean - maxTorsoLean) / range;
    return Math.round(75 + ratio * 24);
  } else {
    const excess = maxTorsoLean - thresholds.maxAllowedTorsoLean;
    return Math.max(0, Math.round(75 - excess * 3));
  }
}

export function calculateKneeScore(worstValgusScore: number, thresholds: SquatThresholds): number {
  if (worstValgusScore >= thresholds.idealKneeValgusScore) {
    return 100;
  } else if (worstValgusScore >= thresholds.kneeValgusWarningScore) {
    const range = thresholds.idealKneeValgusScore - thresholds.kneeValgusWarningScore;
    const ratio = (worstValgusScore - thresholds.kneeValgusWarningScore) / range;
    return Math.round(70 + ratio * 29);
  } else {
    return Math.max(0, worstValgusScore);
  }
}

export function evaluateSquatForm(
  minKneeAngle: number,
  maxTorsoLean: number,
  worstKneeValgus: number,
  thresholds: SquatThresholds
): {
  scoreBreakdown: FormScoreBreakdown;
  issues: SquatIssue[];
  issueDetails: FormIssueDetail[];
} {
  const depthScore = calculateDepthScore(minKneeAngle, thresholds);
  const torsoScore = calculateTorsoScore(maxTorsoLean, thresholds);
  const kneeAlignmentScore = calculateKneeScore(worstKneeValgus, thresholds);

  const w = thresholds.scoringWeights;
  const totalScore = Math.round(
    depthScore * w.depth + torsoScore * w.torso + kneeAlignmentScore * w.kneeAlignment
  );

  const issues: SquatIssue[] = [];

  if (minKneeAngle > thresholds.depthWarningThreshold) {
    issues.push('INSUFFICIENT_DEPTH');
  }

  if (maxTorsoLean > thresholds.maxAllowedTorsoLean) {
    issues.push('EXCESSIVE_TORSO_LEAN');
  }

  if (worstKneeValgus < thresholds.kneeValgusWarningScore) {
    issues.push('POOR_KNEE_ALIGNMENT');
  }

  if (issues.length === 0) {
    issues.push('GOOD_FORM');
  }

  const issueDetails = issues.map((id) => SQUAT_ISSUE_DEFINITIONS[id]);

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
