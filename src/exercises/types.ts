/**
 * Core type definitions for AI Squat Coach pose estimation and exercise detection.
 */

export interface Landmark {
  x: number; // Normalized [0, 1]
  y: number; // Normalized [0, 1]
  z: number; // World depth estimation
  visibility?: number;
}

export type MovementPhase = 'standing' | 'descending' | 'bottom' | 'ascending';

export type SquatIssue =
  | 'INSUFFICIENT_DEPTH'
  | 'EXCESSIVE_TORSO_LEAN'
  | 'POOR_KNEE_ALIGNMENT'
  | 'GOOD_FORM';

export interface FormIssueDetail {
  id: SquatIssue;
  title: string;
  message: string;
  severity: 'warning' | 'critical' | 'success';
}

export interface JointAngles {
  leftKneeAngle: number;
  rightKneeAngle: number;
  primaryKneeAngle: number; // Active or average knee angle used for state machine
  torsoLeanAngle: number;   // Angle between hip-shoulder line and vertical axis (deg)
  kneeValgusScore: number;  // 0-100 alignment score (100 = perfect alignment, <70 = caving)
  hipHeightRelative: number; // Hip Y relative to Knee Y (negative = hip above knee, positive = hip below knee)
}

export interface FormScoreBreakdown {
  depthScore: number;        // 0 - 100
  torsoScore: number;        // 0 - 100
  kneeAlignmentScore: number;// 0 - 100
  totalScore: number;        // Weighted 0 - 100
}

export interface SquatRepData {
  repNumber: number;
  timestamp: number;
  phase: MovementPhase;
  minKneeAngle: number;
  maxTorsoLean: number;
  worstKneeValgus: number;
  scoreBreakdown: FormScoreBreakdown;
  issues: SquatIssue[];
  feedback: string[];
}

export interface SquatAnalysisResult {
  phase: MovementPhase;
  angles: JointAngles;
  repCount: number;
  liveFormScore: number;
  activeIssues: FormIssueDetail[];
  primaryFeedback: string;
  bodyVisible: boolean;
  visibilityError?: string;
  lastCompletedRep?: SquatRepData;
}
