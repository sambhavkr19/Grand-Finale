import { calculateAngle2D, smoothValue } from '../../pose/angleUtils';
import { checkExerciseBodyVisibility, getMidpoint, POSE_LANDMARKS } from '../../pose/landmarkUtils';
import { DEFAULT_PUSHUP_THRESHOLDS, evaluatePushupForm, PushupThresholds } from './pushupRules';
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

export const PUSHUP_METADATA: ExerciseMetadata = {
  id: 'pushup',
  name: 'Push-up',
  category: 'Upper Body',
  description: 'Tracks push-up depth, elbow angle, and plank body alignment in real time.',
  instructions: [
    'Position yourself in a plank posture facing or side-on to the camera.',
    'Keep your shoulders, hips, and ankles in a straight line.',
    'Lower your chest until elbows reach 90 degrees or less.',
    'Push back up smoothly to complete extension.',
  ],
  requiredJoints: ['Shoulders', 'Elbows', 'Wrists', 'Hips'],
  iconName: 'Activity',
};

export class PushupAnalyzer implements IExerciseAnalyzer {
  public id = 'pushup' as const;
  public metadata = PUSHUP_METADATA;

  private thresholds: PushupThresholds = DEFAULT_PUSHUP_THRESHOLDS;
  private minFormScoreToCountRep: number = 70;

  public updateThresholds(newThresholds: Record<string, unknown>): void {
    if (typeof newThresholds.minFormScoreToCountRep === 'number') {
      this.minFormScoreToCountRep = newThresholds.minFormScoreToCountRep;
    }
  }

  private phase: MovementPhase = 'top';
  private repCount: number = 0;
  private repHistory: ExerciseRepData[] = [];

  private currentRepMinElbowAngle: number = 180;
  private currentRepWorstBodyDev: number = 0;
  private currentRepSagging: boolean = false;
  private currentRepPiking: boolean = false;

  private prevLeftElbowAngle: number | null = null;
  private prevRightElbowAngle: number | null = null;
  private prevBodyAlignment: number | null = null;

  private overallFormScore: number = 100;
  private lastRejectedFeedback: string | null = null;

  public reset(): void {
    this.phase = 'top';
    this.repCount = 0;
    this.repHistory = [];
    this.currentRepMinElbowAngle = 180;
    this.currentRepWorstBodyDev = 0;
    this.currentRepSagging = false;
    this.currentRepPiking = false;
    this.prevLeftElbowAngle = null;
    this.prevRightElbowAngle = null;
    this.prevBodyAlignment = null;
    this.overallFormScore = 100;
  }

  public analyzeFrame(landmarks: Landmark[] | null): ExerciseAnalysisResult {
    const savedScore = this.repCount > 0 ? this.overallFormScore : null;
    const lastRep = this.repHistory.length > 0 ? this.repHistory[this.repHistory.length - 1] : undefined;

    if (!landmarks) {
      return {
        exerciseId: 'pushup',
        exerciseName: 'Push-up',
        phase: this.phase,
        repCount: this.repCount,
        liveFormScore: savedScore,
        activeIssues: [],
        primaryFeedback: this.repCount > 0
          ? `Session saved (${this.repCount} reps). Step into frame to continue.`
          : 'Waiting for pose detection...',
        bodyVisible: false,
        visibilityError: 'No pose detected. Ensure your upper body and hips are in frame.',
        primaryMetrics: this.getPrimaryMetrics(180, 180),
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

    const visibilityCheck = checkExerciseBodyVisibility(landmarks, requiredJoints, 0.45, 'Push-up');

    if (!visibilityCheck.isFullyVisible) {
      return {
        exerciseId: 'pushup',
        exerciseName: 'Push-up',
        phase: this.phase,
        repCount: this.repCount,
        liveFormScore: savedScore,
        activeIssues: [],
        primaryFeedback: visibilityCheck.errorMessage || 'Position upper body and hips in camera frame.',
        bodyVisible: false,
        visibilityError: visibilityCheck.errorMessage,
        primaryMetrics: this.getPrimaryMetrics(180, 180),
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
    const leftHip = landmarks[POSE_LANDMARKS.LEFT_HIP];
    const rightHip = landmarks[POSE_LANDMARKS.RIGHT_HIP];
    const leftAnkle = landmarks[POSE_LANDMARKS.LEFT_ANKLE];
    const rightAnkle = landmarks[POSE_LANDMARKS.RIGHT_ANKLE];

    const midShoulder = getMidpoint(leftShoulder, rightShoulder);
    const midHip = getMidpoint(leftHip, rightHip);

    const rawLeftElbowAngle = calculateAngle2D(leftShoulder, leftElbow, leftWrist);
    const rawRightElbowAngle = calculateAngle2D(rightShoulder, rightElbow, rightWrist);

    let rawBodyAlignmentAngle = 180;
    if (leftAnkle && rightAnkle && (leftAnkle.visibility ?? 1) > 0.3 && (rightAnkle.visibility ?? 1) > 0.3) {
      const midAnkle = getMidpoint(leftAnkle, rightAnkle);
      rawBodyAlignmentAngle = calculateAngle2D(midShoulder, midHip, midAnkle);
    } else {
      const hipSlope = (midHip.y - midShoulder.y);
      rawBodyAlignmentAngle = 180 - Math.min(30, Math.abs(hipSlope * 40));
    }

    const alpha = 0.3;
    const leftElbowAngle = smoothValue(rawLeftElbowAngle, this.prevLeftElbowAngle, alpha);
    const rightElbowAngle = smoothValue(rawRightElbowAngle, this.prevRightElbowAngle, alpha);
    const bodyAlignmentAngle = smoothValue(rawBodyAlignmentAngle, this.prevBodyAlignment, alpha);

    this.prevLeftElbowAngle = leftElbowAngle;
    this.prevRightElbowAngle = rightElbowAngle;
    this.prevBodyAlignment = bodyAlignmentAngle;

    const primaryElbowAngle = Math.min(leftElbowAngle, rightElbowAngle);
    const bodyAlignmentDev = Math.abs(180 - bodyAlignmentAngle);

    // Exercise Isolation Check: Detect if user is Standing Upright (Bicep Curl / Press / Squat) instead of Plank Position
    const isStandingUpright = (midHip.y - midShoulder.y) > 0.22 && Math.abs(midShoulder.x - midHip.x) < 0.15;
    if (isStandingUpright) {
      this.phase = 'top';
      this.currentRepMinElbowAngle = 180;
      return {
        exerciseId: 'pushup',
        exerciseName: 'Push-up',
        phase: 'top',
        repCount: this.repCount,
        liveFormScore: savedScore,
        activeIssues: [{
          id: 'STANDING_POSTURE_DETECTED',
          title: 'Exercise Conflict',
          message: 'Standing posture detected! Get into plank position on floor for Push-ups.',
          severity: 'critical',
        }],
        primaryFeedback: 'Standing posture detected! Get into plank position on floor for Push-ups.',
        bodyVisible: true,
        primaryMetrics: this.getPrimaryMetrics(Math.round(primaryElbowAngle), Math.round(bodyAlignmentAngle)),
        lastCompletedRep: undefined,
        angles: this.getEmptyAngles(),
      };
    }

    const isSagging = midHip.y > midShoulder.y + 0.12 && bodyAlignmentDev > 15;
    const isPiking = midHip.y < midShoulder.y - 0.12 && bodyAlignmentDev > 15;

    if (this.phase !== 'top') {
      this.currentRepMinElbowAngle = Math.min(this.currentRepMinElbowAngle, primaryElbowAngle);
      this.currentRepWorstBodyDev = Math.max(this.currentRepWorstBodyDev, bodyAlignmentDev);
      if (isSagging) this.currentRepSagging = true;
      if (isPiking) this.currentRepPiking = true;
    }

    let lastCompletedRep: ExerciseRepData | undefined = undefined;

    // Push-up State Machine: top -> descending -> bottom -> ascending -> top
    switch (this.phase) {
      case 'top':
        if (primaryElbowAngle < 150) {
          this.phase = 'descending';
          this.currentRepMinElbowAngle = primaryElbowAngle;
          this.currentRepWorstBodyDev = bodyAlignmentDev;
          this.currentRepSagging = isSagging;
          this.currentRepPiking = isPiking;
        }
        break;

      case 'descending':
        if (primaryElbowAngle <= 120) {
          this.phase = 'bottom';
        } else if (primaryElbowAngle >= 152) {
          this.phase = 'top';
        }
        break;

      case 'bottom':
        if (primaryElbowAngle > this.currentRepMinElbowAngle + 8) {
          this.phase = 'ascending';
        }
        break;

      case 'ascending':
        // Count rep if reached top extension (>=135) or starting new descending pushup
        if (primaryElbowAngle >= 135 || primaryElbowAngle < this.currentRepMinElbowAngle + 15) {
          const nextPhase: MovementPhase = primaryElbowAngle >= 135 ? 'top' : 'descending';
          this.phase = nextPhase;

          const formEval = evaluatePushupForm(
            this.currentRepMinElbowAngle,
            this.currentRepWorstBodyDev,
            this.currentRepSagging,
            this.currentRepPiking,
            this.thresholds
          );

          const totalScore = formEval.scoreBreakdown.totalScore;

          if (totalScore >= this.minFormScoreToCountRep) {
            this.repCount += 1;

            lastCompletedRep = {
              repNumber: this.repCount,
              timestamp: Date.now(),
              phase: nextPhase,
              totalScore,
              issues: formEval.issues,
              feedback: formEval.issueDetails.map((i) => i.message),
              metricsSummary: {
                minElbowAngle: Math.round(this.currentRepMinElbowAngle),
                bodyAlignmentDev: Math.round(this.currentRepWorstBodyDev),
              },
            };

            this.repHistory.push(lastCompletedRep);

            const totalScores = this.repHistory.map((r) => r.totalScore);
            this.overallFormScore = Math.round(
              totalScores.reduce((sum, val) => sum + val, 0) / totalScores.length
            );
          } else {
            this.lastRejectedFeedback = `Push-up score (${totalScore}%) is below your required ${this.minFormScoreToCountRep}% threshold. Rep not counted — improve depth/plank form!`;
          }

          this.currentRepMinElbowAngle = nextPhase === 'descending' ? primaryElbowAngle : 180;
          this.currentRepWorstBodyDev = nextPhase === 'descending' ? bodyAlignmentDev : 0;
          this.currentRepSagging = false;
          this.currentRepPiking = false;
        }
        break;
    }

    const liveMinElbow = this.phase === 'top' ? primaryElbowAngle : Math.min(primaryElbowAngle, this.currentRepMinElbowAngle);
    const liveWorstDev = this.phase === 'top' ? bodyAlignmentDev : Math.max(bodyAlignmentDev, this.currentRepWorstBodyDev);

    const liveEvaluation = evaluatePushupForm(
      liveMinElbow,
      liveWorstDev,
      isSagging || this.currentRepSagging,
      isPiking || this.currentRepPiking,
      this.thresholds
    );

    const liveFormScore: number = this.repCount > 0 ? this.overallFormScore : liveEvaluation.scoreBreakdown.totalScore;

    let primaryFeedback = 'Good push-up form. Keep pushing!';
    if (this.repCount === 0 && this.phase === 'top') {
      primaryFeedback = 'Ready in top plank position. Lower chest to calculate form score.';
    } else if (liveEvaluation.issueDetails.length > 0 && liveEvaluation.issues[0] !== 'GOOD_FORM') {
      primaryFeedback = liveEvaluation.issueDetails[0].message;
    }

    const angles: JointAngles = {
      leftKneeAngle: 180,
      rightKneeAngle: 180,
      primaryKneeAngle: 180,
      torsoLeanAngle: Math.round(bodyAlignmentDev),
      kneeValgusScore: 100,
      hipHeightRelative: 0,
      leftElbowAngle: Math.round(leftElbowAngle),
      rightElbowAngle: Math.round(rightElbowAngle),
      primaryElbowAngle: Math.round(primaryElbowAngle),
      bodyAlignmentAngle: Math.round(bodyAlignmentAngle),
    };

    return {
      exerciseId: 'pushup',
      exerciseName: 'Push-up',
      phase: this.phase,
      repCount: this.repCount,
      liveFormScore,
      activeIssues: liveEvaluation.issueDetails,
      primaryFeedback,
      bodyVisible: true,
      primaryMetrics: this.getPrimaryMetrics(Math.round(primaryElbowAngle), Math.round(bodyAlignmentAngle)),
      lastCompletedRep,
      angles,
    };
  }

  public getRepHistory(): ExerciseRepData[] {
    return this.repHistory;
  }

  private getPrimaryMetrics(elbowAngle: number, alignmentAngle: number): PrimaryMetric[] {
    return [
      { id: 'elbowAngle', label: 'Elbow Angle', value: `${elbowAngle}°`, target: '≤ 90°' },
      { id: 'bodyAlign', label: 'Body Line', value: `${alignmentAngle}°`, target: '180°' },
      { id: 'depth', label: 'Chest Depth', value: elbowAngle <= 90 ? 'Full' : 'Partial', target: 'Full' },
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
      bodyAlignmentAngle: 180,
    };
  }
}
