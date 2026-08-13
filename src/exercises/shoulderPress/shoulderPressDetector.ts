import { calculateAngle2D, smoothValue } from '../../pose/angleUtils';
import { checkExerciseBodyVisibility, POSE_LANDMARKS } from '../../pose/landmarkUtils';
import { DEFAULT_SHOULDER_PRESS_THRESHOLDS, evaluateShoulderPressForm, ShoulderPressThresholds } from './shoulderPressRules';
import {
  ExerciseAnalysisResult,
  ExerciseMetadata,
  ExerciseRepData,
  IExerciseAnalyzer,
  JointAngles,
  Landmark,
  MovementPhase,
  PrimaryMetric,
} from '../types';

export const SHOULDER_PRESS_METADATA: ExerciseMetadata = {
  id: 'shoulderPress',
  name: 'Shoulder Press',
  category: 'Upper Body',
  description: 'Tracks overhead press lock-out, arm symmetry, and controlled descent.',
  instructions: [
    'Stand or sit upright facing the camera.',
    'Start with elbows bent and wrists racked near shoulder height.',
    'Press arms straight overhead until elbows reach full extension.',
    'Lower controlled back down to shoulder level.',
  ],
  requiredJoints: ['Shoulders', 'Elbows', 'Wrists', 'Hips'],
  iconName: 'Activity',
};

export class ShoulderPressAnalyzer implements IExerciseAnalyzer {
  public id = 'shoulderPress' as const;
  public metadata = SHOULDER_PRESS_METADATA;

  private thresholds: ShoulderPressThresholds = DEFAULT_SHOULDER_PRESS_THRESHOLDS;

  private phase: MovementPhase = 'starting position';
  private repCount: number = 0;
  private repHistory: ExerciseRepData[] = [];

  private currentRepMaxElbowAngle: number = 0;
  private currentRepMinElbowAngle: number = 180;
  private currentRepMaxSymmetryDiff: number = 0;

  private prevLeftElbowAngle: number | null = null;
  private prevRightElbowAngle: number | null = null;

  private overallFormScore: number = 100;
  private minFormScoreToCountRep: number = 70;

  public updateThresholds(newThresholds: Record<string, unknown>): void {
    if (typeof newThresholds.minFormScoreToCountRep === 'number') {
      this.minFormScoreToCountRep = newThresholds.minFormScoreToCountRep;
    }
  }

  public reset(): void {
    this.phase = 'starting position';
    this.repCount = 0;
    this.repHistory = [];
    this.currentRepMaxElbowAngle = 0;
    this.currentRepMinElbowAngle = 180;
    this.currentRepMaxSymmetryDiff = 0;
    this.prevLeftElbowAngle = null;
    this.prevRightElbowAngle = null;
    this.overallFormScore = 100;
  }

  public analyzeFrame(landmarks: Landmark[] | null): ExerciseAnalysisResult {
    const savedScore = this.repCount > 0 ? this.overallFormScore : null;
    const lastRep = this.repHistory.length > 0 ? this.repHistory[this.repHistory.length - 1] : undefined;

    if (!landmarks) {
      return {
        exerciseId: 'shoulderPress',
        exerciseName: 'Shoulder Press',
        phase: this.phase,
        repCount: this.repCount,
        liveFormScore: savedScore,
        activeIssues: [],
        primaryFeedback: this.repCount > 0
          ? `Session saved (${this.repCount} reps). Step into frame to continue.`
          : 'Waiting for pose detection...',
        bodyVisible: false,
        visibilityError: 'No pose detected. Ensure your upper body and arms are in frame.',
        primaryMetrics: this.getPrimaryMetrics(0, 0),
        lastCompletedRep: lastRep,
        angles: this.getEmptyAngles(),
      };
    }

    const requiredJoints = [
      { idx: POSE_LANDMARKS.LEFT_SHOULDER, name: 'Left Shoulder' },
      { idx: POSE_LANDMARKS.RIGHT_SHOULDER, name: 'Right Shoulder' },
      { idx: POSE_LANDMARKS.LEFT_ELBOW, name: 'Left Elbow' },
      { idx: POSE_LANDMARKS.RIGHT_ELBOW, name: 'Right Elbow' },
      { idx: POSE_LANDMARKS.LEFT_WRIST, name: 'Left Wrist' },
      { idx: POSE_LANDMARKS.RIGHT_WRIST, name: 'Right Wrist' },
      { idx: POSE_LANDMARKS.LEFT_HIP, name: 'Left Hip' },
      { idx: POSE_LANDMARKS.RIGHT_HIP, name: 'Right Hip' },
    ];

    const visibilityCheck = checkExerciseBodyVisibility(landmarks, requiredJoints, 0.45, 'Shoulder Press');

    if (!visibilityCheck.isFullyVisible) {
      return {
        exerciseId: 'shoulderPress',
        exerciseName: 'Shoulder Press',
        phase: this.phase,
        repCount: this.repCount,
        liveFormScore: savedScore,
        activeIssues: [],
        primaryFeedback: visibilityCheck.errorMessage || 'Position upper body and arms in camera frame.',
        bodyVisible: false,
        visibilityError: visibilityCheck.errorMessage,
        primaryMetrics: this.getPrimaryMetrics(0, 0),
        lastCompletedRep: lastRep,
        angles: this.getEmptyAngles(),
      };
    }

    const leftShoulder = landmarks[POSE_LANDMARKS.LEFT_SHOULDER];
    const rightShoulder = landmarks[POSE_LANDMARKS.RIGHT_SHOULDER];
    const leftElbow = landmarks[POSE_LANDMARKS.LEFT_ELBOW];
    const rightElbow = landmarks[POSE_LANDMARKS.RIGHT_ELBOW];
    const leftWrist = landmarks[POSE_LANDMARKS.LEFT_WRIST];
    const rightWrist = landmarks[POSE_LANDMARKS.RIGHT_WRIST];

    const rawLeftElbowAngle = calculateAngle2D(leftShoulder, leftElbow, leftWrist);
    const rawRightElbowAngle = calculateAngle2D(rightShoulder, rightElbow, rightWrist);

    const alpha = 0.3;
    const leftElbowAngle = smoothValue(rawLeftElbowAngle, this.prevLeftElbowAngle, alpha);
    const rightElbowAngle = smoothValue(rawRightElbowAngle, this.prevRightElbowAngle, alpha);

    this.prevLeftElbowAngle = leftElbowAngle;
    this.prevRightElbowAngle = rightElbowAngle;

    const primaryElbowAngle = (leftElbowAngle + rightElbowAngle) / 2;
    const armSymmetryDiff = Math.abs(leftElbowAngle - rightElbowAngle);

    const wristsAboveShoulders = ((leftWrist.y + rightWrist.y) / 2) < ((leftShoulder.y + rightShoulder.y) / 2);

    // Exercise Isolation Check: Detect if user is doing low-wrist Bicep Curls instead of Shoulder Press
    const isLowWristCurl = !wristsAboveShoulders && primaryElbowAngle < 120;
    if (isLowWristCurl && this.phase !== 'starting position') {
      this.phase = 'starting position';
      this.currentRepMaxElbowAngle = 0;
      this.currentRepMinElbowAngle = 180;
      return {
        exerciseId: 'shoulderPress',
        exerciseName: 'Shoulder Press',
        phase: 'starting position',
        repCount: this.repCount,
        liveFormScore: savedScore,
        activeIssues: [{
          id: 'BICEP_CURL_DETECTED',
          title: 'Exercise Conflict',
          message: 'Bicep curl detected! Press hands overhead above shoulders for Shoulder Press.',
          severity: 'critical',
        }],
        primaryFeedback: 'Bicep curl detected! Press hands overhead above shoulders for Shoulder Press.',
        bodyVisible: true,
        primaryMetrics: this.getPrimaryMetrics(Math.round(primaryElbowAngle), Math.round(armSymmetryDiff)),
        lastCompletedRep: undefined,
        angles: this.getEmptyAngles(),
      };
    }

    if (this.phase !== 'starting position') {
      this.currentRepMaxElbowAngle = Math.max(this.currentRepMaxElbowAngle, primaryElbowAngle);
      this.currentRepMinElbowAngle = Math.min(this.currentRepMinElbowAngle, primaryElbowAngle);
      this.currentRepMaxSymmetryDiff = Math.max(this.currentRepMaxSymmetryDiff, armSymmetryDiff);
    }

    let lastCompletedRep: ExerciseRepData | undefined = undefined;

    // Shoulder Press State Machine: starting position -> pressing -> overhead -> lowering -> starting position
    switch (this.phase) {
      case 'starting position':
        if (primaryElbowAngle > 105 || wristsAboveShoulders) {
          this.phase = 'pressing';
          this.currentRepMaxElbowAngle = primaryElbowAngle;
          this.currentRepMinElbowAngle = primaryElbowAngle;
          this.currentRepMaxSymmetryDiff = armSymmetryDiff;
        }
        break;

      case 'pressing':
        if (primaryElbowAngle >= 145) {
          this.phase = 'overhead';
        } else if (primaryElbowAngle <= 95 && !wristsAboveShoulders) {
          this.phase = 'starting position';
        }
        break;

      case 'overhead':
        if (primaryElbowAngle < this.currentRepMaxElbowAngle - 10) {
          this.phase = 'lowering';
        }
        break;

      case 'lowering':
        // Count rep if returned to racked position (<=125) or pressing up into new rep
        if (primaryElbowAngle <= 125 || primaryElbowAngle > this.currentRepMinElbowAngle + 20) {
          const nextPhase: MovementPhase = primaryElbowAngle <= 125 ? 'starting position' : 'pressing';

          const formEval = evaluateShoulderPressForm(
            this.currentRepMaxElbowAngle,
            this.currentRepMinElbowAngle,
            this.currentRepMaxSymmetryDiff,
            this.thresholds
          );

          if (formEval.scoreBreakdown.totalScore >= this.minFormScoreToCountRep) {
            this.phase = nextPhase;
            this.repCount += 1;

            lastCompletedRep = {
              repNumber: this.repCount,
              timestamp: Date.now(),
              phase: nextPhase,
              totalScore: formEval.scoreBreakdown.totalScore,
              issues: formEval.issues,
              feedback: formEval.issueDetails.map((i) => i.message),
              metricsSummary: {
                maxExtension: Math.round(this.currentRepMaxElbowAngle),
                symmetryDiff: Math.round(this.currentRepMaxSymmetryDiff),
              },
            };

            this.repHistory.push(lastCompletedRep);

            const totalScores = this.repHistory.map((r) => r.totalScore);
            this.overallFormScore = Math.round(
              totalScores.reduce((sum, val) => sum + val, 0) / totalScores.length
            );
          } else {
            this.phase = 'starting position';
          }

          this.currentRepMaxElbowAngle = nextPhase === 'pressing' ? primaryElbowAngle : 0;
          this.currentRepMinElbowAngle = nextPhase === 'pressing' ? primaryElbowAngle : 180;
          this.currentRepMaxSymmetryDiff = nextPhase === 'pressing' ? armSymmetryDiff : 0;
        }
        break;
    }

    const liveMaxElbow = this.phase === 'starting position' ? primaryElbowAngle : Math.max(primaryElbowAngle, this.currentRepMaxElbowAngle);
    const liveMinElbow = this.phase === 'starting position' ? primaryElbowAngle : Math.min(primaryElbowAngle, this.currentRepMinElbowAngle);

    const liveEvaluation = evaluateShoulderPressForm(
      liveMaxElbow,
      liveMinElbow,
      Math.max(armSymmetryDiff, this.currentRepMaxSymmetryDiff),
      this.thresholds
    );

    const liveFormScore: number = this.repCount > 0 ? this.overallFormScore : liveEvaluation.scoreBreakdown.totalScore;

    let primaryFeedback = 'Good press! Keep both arms pressing together.';
    if (this.repCount === 0 && this.phase === 'starting position') {
      primaryFeedback = 'Ready in racked position. Press overhead to calculate form score.';
    } else if (liveEvaluation.issueDetails.length > 0 && liveEvaluation.issues[0] !== 'GOOD_FORM') {
      primaryFeedback = liveEvaluation.issueDetails[0].message;
    }

    const angles: JointAngles = {
      leftKneeAngle: 180,
      rightKneeAngle: 180,
      primaryKneeAngle: 180,
      torsoLeanAngle: 0,
      kneeValgusScore: 100,
      hipHeightRelative: 0,
      leftElbowAngle: Math.round(leftElbowAngle),
      rightElbowAngle: Math.round(rightElbowAngle),
      primaryElbowAngle: Math.round(primaryElbowAngle),
      armSymmetry: Math.round(armSymmetryDiff),
    };

    return {
      exerciseId: 'shoulderPress',
      exerciseName: 'Shoulder Press',
      phase: this.phase,
      repCount: this.repCount,
      liveFormScore,
      activeIssues: liveEvaluation.issueDetails,
      primaryFeedback,
      bodyVisible: true,
      primaryMetrics: this.getPrimaryMetrics(Math.round(primaryElbowAngle), Math.round(armSymmetryDiff)),
      lastCompletedRep,
      angles,
    };
  }

  public getRepHistory(): ExerciseRepData[] {
    return this.repHistory;
  }

  private getPrimaryMetrics(elbowAngle: number, symmetryDiff: number): PrimaryMetric[] {
    return [
      { id: 'lockoutAngle', label: 'Extension', value: `${elbowAngle}°`, target: '≥ 155°' },
      { id: 'symmetry', label: 'Arm Symmetry', value: `${symmetryDiff}°`, target: '≤ 22°' },
      { id: 'range', label: 'Overhead Range', value: elbowAngle >= 150 ? 'Full' : 'Partial', target: 'Full' },
    ];
  }

  private getEmptyAngles(): JointAngles {
    return {
      leftKneeAngle: 180,
      rightKneeAngle: 180,
      primaryKneeAngle: 180,
      torsoLeanAngle: 0,
      kneeValgusScore: 100,
      hipHeightRelative: 0,
      leftElbowAngle: 180,
      rightElbowAngle: 180,
      primaryElbowAngle: 180,
      armSymmetry: 0,
    };
  }
}
