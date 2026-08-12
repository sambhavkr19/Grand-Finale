import { SquatThresholds } from '../config/thresholds';
import { FormIssueDetail, FormScoreBreakdown, SquatIssue } from './types';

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

/**
 * Calculates depth score (0-100) based on minimum knee angle reached during squat.
 */
export function calculateDepthScore(minKneeAngle: number, thresholds: SquatThresholds): number {
  if (minKneeAngle <= thresholds.idealDepthAngle) {
    return 100; // Perfect depth (below parallel)
  } else if (minKneeAngle <= thresholds.bottomKneeAngleTarget) {
    // Satisfactory depth (90-95 deg) -> 85-99
    const ratio = (thresholds.bottomKneeAngleTarget - minKneeAngle) / (thresholds.bottomKneeAngleTarget - thresholds.idealDepthAngle);
    return Math.round(85 + ratio * 14);
  } else if (minKneeAngle <= thresholds.depthWarningThreshold) {
    // Partial depth (96-100 deg) -> 60-84
    const ratio = (thresholds.depthWarningThreshold - minKneeAngle) / (thresholds.depthWarningThreshold - thresholds.bottomKneeAngleTarget);
    return Math.round(60 + ratio * 24);
  } else {
    // Too shallow (> 100 deg)
    const excess = minKneeAngle - thresholds.depthWarningThreshold;
    return Math.max(0, Math.round(60 - excess * 2));
  }
}

/**
 * Calculates torso score (0-100) based on maximum forward lean angle during squat.
 */
export function calculateTorsoScore(maxTorsoLean: number, thresholds: SquatThresholds): number {
  if (maxTorsoLean <= thresholds.idealTorsoLeanMax) {
    return 100; // Upright chest
  } else if (maxTorsoLean <= thresholds.maxAllowedTorsoLean) {
    // Acceptable lean (25-42 deg) -> 75-99
    const range = thresholds.maxAllowedTorsoLean - thresholds.idealTorsoLeanMax;
    const ratio = (thresholds.maxAllowedTorsoLean - maxTorsoLean) / range;
    return Math.round(75 + ratio * 24);
  } else {
    // Excessive lean (> 42 deg)
    const excess = maxTorsoLean - thresholds.maxAllowedTorsoLean;
    return Math.max(0, Math.round(75 - excess * 3));
  }
}

/**
 * Calculates knee alignment score (0-100).
 */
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

/**
 * Computes weighted total form score (0-100) and detects current form issues.
 */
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

  // Check Depth Issue
  if (minKneeAngle > thresholds.depthWarningThreshold) {
    issues.push('INSUFFICIENT_DEPTH');
  }

  // Check Torso Lean Issue
  if (maxTorsoLean > thresholds.maxAllowedTorsoLean) {
    issues.push('EXCESSIVE_TORSO_LEAN');
  }

  // Check Knee Alignment Issue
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
