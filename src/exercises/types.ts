/**
 * Core type definitions for AI Posture Coach reusable exercise framework.
 */

export interface Landmark {
  x: number; // Normalized [0, 1]
  y: number; // Normalized [0, 1]
  z: number; // World depth estimation
  visibility?: number;
}

export type ExerciseId =
  | 'squat'
  | 'pushup'
  | 'bicepCurl'
  | 'lunge'
  | 'shoulderPress'
  | 'treePose'
  | 'warrior2'
  | 'downwardDog'
  | 'cobraPose'
  | 'chairPose'
  | 'trianglePose';

export type MovementPhase =
  // Squat & Lunge
  | 'standing'
  | 'descending'
  | 'bottom'
  | 'ascending'
  // Push-up
  | 'top'
  // Bicep Curl
  | 'arm extended'
  | 'curling'
  | 'lowering'
  // Shoulder Press
  | 'starting position'
  | 'pressing'
  | 'overhead'
  // Yoga & Balance Poses
  | 'entering pose'
  | 'holding pose'
  | 'pose held'
  | 'releasing';

export interface FormIssueDetail {
  id: string;
  title: string;
  message: string;
  severity: 'warning' | 'critical' | 'success';
}

export interface PrimaryMetric {
  id: string;
  label: string;
  value: number | string;
  target?: string;
  unit?: string;
}

export interface ExerciseRepData {
  repNumber: number;
  timestamp: number;
  phase: string;
  totalScore: number;
  issues: string[];
  feedback: string[];
  metricsSummary: Record<string, number | string>;
}

export interface ExerciseMetadata {
  id: ExerciseId;
  name: string;
  category: 'Lower Body' | 'Upper Body' | 'Core' | 'Yoga & Balance';
  description: string;
  instructions: string[];
  requiredJoints: string[];
  iconName: string;
}

export interface JointAngles {
  leftKneeAngle: number;
  rightKneeAngle: number;
  primaryKneeAngle: number;
  torsoLeanAngle: number;
  kneeValgusScore: number;
  hipHeightRelative: number;
  // Dynamic joint angles for other exercises
  leftElbowAngle?: number;
  rightElbowAngle?: number;
  primaryElbowAngle?: number;
  bodyAlignmentAngle?: number;
  armSymmetry?: number;
}

export interface FormScoreBreakdown {
  depthScore: number;
  torsoScore: number;
  kneeAlignmentScore?: number;
  stabilityScore?: number;
  symmetryScore?: number;
  romScore?: number;
  totalScore: number;
}

// Backwards-compatible squat rep alias
export interface SquatRepData extends ExerciseRepData {
  minKneeAngle: number;
  maxTorsoLean: number;
  worstKneeValgus: number;
  scoreBreakdown: FormScoreBreakdown;
}

export interface ExerciseAnalysisResult {
  exerciseId: ExerciseId;
  exerciseName: string;
  phase: MovementPhase;
  repCount: number;
  liveFormScore: number | null;
  activeIssues: FormIssueDetail[];
  primaryFeedback: string;
  bodyVisible: boolean;
  visibilityError?: string;
  primaryMetrics: PrimaryMetric[];
  lastCompletedRep?: ExerciseRepData;
  angles: JointAngles;
}

export interface IExerciseAnalyzer {
  id: ExerciseId;
  metadata: ExerciseMetadata;
  reset(): void;
  analyzeFrame(landmarks: Landmark[] | null): ExerciseAnalysisResult;
  getRepHistory(): ExerciseRepData[];
  updateThresholds?(thresholds: Record<string, unknown>): void;
}
