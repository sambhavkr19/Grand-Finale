import { FormIssueDetail, FormScoreBreakdown } from '../types';

export type PushupIssue =
  | 'INSUFFICIENT_DEPTH'
  | 'BODY_ALIGNMENT_SAG'
  | 'BODY_ALIGNMENT_PIKE'
  | 'GOOD_FORM';

export const PUSHUP_ISSUE_DEFINITIONS: Record<PushupIssue, FormIssueDetail> = {
  INSUFFICIENT_DEPTH: {
    id: 'INSUFFICIENT_DEPTH',
    title: 'Insufficient Depth',
    message: 'Lower your body further toward the floor.',
    severity: 'warning',
  },
  BODY_ALIGNMENT_SAG: {
    id: 'BODY_ALIGNMENT_SAG',
    title: 'Hips Sagging',
    message: 'Keep your body aligned in a straight plank line.',
    severity: 'warning',
  },
  BODY_ALIGNMENT_PIKE: {
    id: 'BODY_ALIGNMENT_PIKE',
    title: 'Hips Piking',
    message: 'Lower your hips to maintain a straight plank position.',
    severity: 'warning',
  },
  GOOD_FORM: {
    id: 'GOOD_FORM',
    title: 'Good Form',
    message: 'Great push-up form! Controlled depth and alignment.',
    severity: 'success',
  },
};

export interface PushupThresholds {
  topElbowAngle: number;       // >= 150° top plank lockout
  bottomElbowTarget: number;   // <= 90° chest to floor
  depthWarningThreshold: number; // > 95° min elbow angle triggers warning
  idealBodyAngle: number;      // 180° ideal shoulder-hip-ankle line
  maxBodyAngleDev: number;     // max 18° deviation before sag/pike issue
}

export const DEFAULT_PUSHUP_THRESHOLDS: PushupThresholds = {
  topElbowAngle: 150,
  bottomElbowTarget: 90,
  depthWarningThreshold: 95,
  idealBodyAngle: 180,
  maxBodyAngleDev: 18,
};

export function evaluatePushupForm(
  minElbowAngle: number,
  worstBodyAlignmentDev: number,
  isSagging: boolean,
  isPiking: boolean,
  thresholds: PushupThresholds = DEFAULT_PUSHUP_THRESHOLDS
): {
  scoreBreakdown: FormScoreBreakdown;
  issues: PushupIssue[];
  issueDetails: FormIssueDetail[];
} {
  // 1. Depth Score (0 - 100)
  let depthScore = 100;
  if (minElbowAngle <= 80) {
    depthScore = 100;
  } else if (minElbowAngle <= thresholds.bottomElbowTarget) {
    depthScore = Math.round(85 + ((90 - minElbowAngle) / 10) * 15);
  } else if (minElbowAngle <= thresholds.depthWarningThreshold) {
    depthScore = Math.round(65 + ((95 - minElbowAngle) / 5) * 20);
  } else {
    depthScore = Math.max(0, Math.round(65 - (minElbowAngle - 95) * 2.5));
  }

  // 2. Body Alignment Score (0 - 100)
  let torsoScore = 100;
  if (worstBodyAlignmentDev <= 10) {
    torsoScore = 100;
  } else if (worstBodyAlignmentDev <= thresholds.maxBodyAngleDev) {
    torsoScore = Math.round(75 + ((thresholds.maxBodyAngleDev - worstBodyAlignmentDev) / 8) * 25);
  } else {
    torsoScore = Math.max(0, Math.round(75 - (worstBodyAlignmentDev - thresholds.maxBodyAngleDev) * 3));
  }

  const totalScore = Math.round(0.55 * depthScore + 0.45 * torsoScore);

  const issues: PushupIssue[] = [];

  if (minElbowAngle > thresholds.depthWarningThreshold) {
    issues.push('INSUFFICIENT_DEPTH');
  }

  if (worstBodyAlignmentDev > thresholds.maxBodyAngleDev) {
    if (isSagging) {
      issues.push('BODY_ALIGNMENT_SAG');
    } else if (isPiking) {
      issues.push('BODY_ALIGNMENT_PIKE');
    }
  }

  if (issues.length === 0) {
    issues.push('GOOD_FORM');
  }

  const issueDetails = issues.map((id) => PUSHUP_ISSUE_DEFINITIONS[id]);

  return {
    scoreBreakdown: {
      depthScore,
      torsoScore,
      totalScore,
    },
    issues,
    issueDetails,
  };
}
