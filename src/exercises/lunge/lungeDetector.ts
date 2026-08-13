import { calculateAngle2D, calculateAngleWithVertical, calculateKneeValgusScore, smoothValue } from '../../pose/angleUtils';
import { checkSquatBodyVisibility, getMidpoint, POSE_LANDMARKS } from '../../pose/landmarkUtils';
import { DEFAULT_LUNGE_THRESHOLDS, evaluateLungeForm, LungeThresholds } from './lungeRules';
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

export const LUNGE_METADATA: ExerciseMetadata = {
  id: 'lunge',
  name: 'Lunge',
  category: 'Lower Body',
  description: 'Evaluates lunge depth, lead leg knee flex, and torso verticality.',
  instructions: [
    'Stand full length in camera view facing side or front.',
    'Step forward into a lunge posture.',
    'Lower until your front thigh is parallel to the ground.',
    'Push back up smoothly to standing position.',
  ],
  requiredJoints: ['Shoulders', 'Hips', 'Knees', 'Ankles'],
  iconName: 'Activity',
};

export class LungeAnalyzer implements IExerciseAnalyzer {
  public id = 'lunge' as const;
  public metadata = LUNGE_METADATA;

  private thresholds: LungeThresholds = DEFAULT_LUNGE_THRESHOLDS;

  private phase: MovementPhase = 'standing';
  private repCount: number = 0;
  private repHistory: ExerciseRepData[] = [];

  private currentRepMinKneeAngle: number = 180;
  private currentRepMaxTorsoLean: number = 0;
  private currentRepWorstValgus: number = 100;

  private prevLeftKneeAngle: number | null = null;
  private prevRightKneeAngle: number | null = null;
  private prevTorsoLean: number | null = null;
  private prevValgusScore: number | null = null;

  private overallFormScore: number = 100;
  private minFormScoreToCountRep: number = 70;

  public updateThresholds(newThresholds: Record<string, unknown>): void {
    if (typeof newThresholds.minFormScoreToCountRep === 'number') {
      this.minFormScoreToCountRep = newThresholds.minFormScoreToCountRep;
    }
  }

  public reset(): void {
    this.phase = 'standing';
    this.repCount = 0;
    this.repHistory = [];
    this.currentRepMinKneeAngle = 180;
    this.currentRepMaxTorsoLean = 0;
    this.currentRepWorstValgus = 100;
    this.prevLeftKneeAngle = null;
    this.prevRightKneeAngle = null;
    this.prevTorsoLean = null;
    this.prevValgusScore = null;
    this.overallFormScore = 100;
  }

  public analyzeFrame(landmarks: Landmark[] | null): ExerciseAnalysisResult {
    const savedScore = this.repCount > 0 ? this.overallFormScore : null;
    const lastRep = this.repHistory.length > 0 ? this.repHistory[this.repHistory.length - 1] : undefined;

    if (!landmarks) {
      return {
        exerciseId: 'lunge',
        exerciseName: 'Lunge',
        phase: this.phase,
        repCount: this.repCount,
        liveFormScore: savedScore,
        activeIssues: [],
        primaryFeedback: this.repCount > 0
          ? `Session saved (${this.repCount} reps). Step into frame to continue.`
          : 'Waiting for pose detection...',
        bodyVisible: false,
        visibilityError: 'No pose detected. Step into full view.',
        primaryMetrics: this.getPrimaryMetrics(180, 0),
        lastCompletedRep: lastRep,
        angles: this.getEmptyAngles(),
      };
    }

    const visibilityCheck = checkSquatBodyVisibility(landmarks, 0.45);

    if (!visibilityCheck.isFullyVisible) {
      return {
        exerciseId: 'lunge',
        exerciseName: 'Lunge',
        phase: this.phase,
        repCount: this.repCount,
        liveFormScore: savedScore,
        activeIssues: [],
        primaryFeedback: visibilityCheck.errorMessage || 'Step back into frame for lunge analysis.',
        bodyVisible: false,
        visibilityError: visibilityCheck.errorMessage,
        primaryMetrics: this.getPrimaryMetrics(180, 0),
        lastCompletedRep: lastRep,
        angles: this.getEmptyAngles(),
      };
    }

    const leftHip = landmarks[POSE_LANDMARKS.LEFT_HIP];
    const rightHip = landmarks[POSE_LANDMARKS.RIGHT_HIP];
    const leftKnee = landmarks[POSE_LANDMARKS.LEFT_KNEE];
    const rightKnee = landmarks[POSE_LANDMARKS.RIGHT_KNEE];
    const leftAnkle = landmarks[POSE_LANDMARKS.LEFT_ANKLE];
    const rightAnkle = landmarks[POSE_LANDMARKS.RIGHT_ANKLE];
    const leftShoulder = landmarks[POSE_LANDMARKS.LEFT_SHOULDER];
    const rightShoulder = landmarks[POSE_LANDMARKS.RIGHT_SHOULDER];

    const midHip = getMidpoint(leftHip, rightHip);
    const midShoulder = getMidpoint(leftShoulder, rightShoulder);

    const rawLeftKneeAngle = calculateAngle2D(leftHip, leftKnee, leftAnkle);
    const rawRightKneeAngle = calculateAngle2D(rightHip, rightKnee, rightAnkle);
    const rawTorsoLean = calculateAngleWithVertical(midHip, midShoulder);
    const rawValgusScore = calculateKneeValgusScore(
      leftHip,
      rightHip,
      leftKnee,
      rightKnee,
      leftAnkle,
      rightAnkle
    );

    const alpha = 0.3;
    const leftKneeAngle = smoothValue(rawLeftKneeAngle, this.prevLeftKneeAngle, alpha);
    const rightKneeAngle = smoothValue(rawRightKneeAngle, this.prevRightKneeAngle, alpha);
    const torsoLeanAngle = smoothValue(rawTorsoLean, this.prevTorsoLean, alpha);
    const valgusScore = smoothValue(rawValgusScore, this.prevValgusScore, alpha);

    this.prevLeftKneeAngle = leftKneeAngle;
    this.prevRightKneeAngle = rightKneeAngle;
    this.prevTorsoLean = torsoLeanAngle;
    this.prevValgusScore = valgusScore;

    const primaryKneeAngle = Math.min(leftKneeAngle, rightKneeAngle);
    const leadingLegName = leftKneeAngle < rightKneeAngle ? 'Left Leg' : 'Right Leg';

    // Exercise Isolation Check: Detect if user is doing a bilateral Squat instead of a split Lunge
    const kneeSymmetryDiff = Math.abs(leftKneeAngle - rightKneeAngle);
    const isBilateralSquat = primaryKneeAngle < 140 && kneeSymmetryDiff < 10;

    if (isBilateralSquat && this.phase !== 'standing') {
      this.phase = 'standing';
      this.currentRepMinKneeAngle = 180;
      return {
        exerciseId: 'lunge',
        exerciseName: 'Lunge',
        phase: 'standing',
        repCount: this.repCount,
        liveFormScore: savedScore,
        activeIssues: [{
          id: 'BILATERAL_SQUAT_DETECTED',
          title: 'Exercise Conflict',
          message: 'Bilateral squat detected! Step one leg forward into split stance for Lunges.',
          severity: 'critical',
        }],
        primaryFeedback: 'Bilateral squat detected! Step one leg forward into split stance for Lunges.',
        bodyVisible: true,
        primaryMetrics: this.getPrimaryMetrics(Math.round(primaryKneeAngle), Math.round(torsoLeanAngle), leadingLegName),
        lastCompletedRep: undefined,
        angles: this.getEmptyAngles(),
      };
    }

    if (this.phase !== 'standing') {
      this.currentRepMinKneeAngle = Math.min(this.currentRepMinKneeAngle, primaryKneeAngle);
      this.currentRepMaxTorsoLean = Math.max(this.currentRepMaxTorsoLean, torsoLeanAngle);
      this.currentRepWorstValgus = Math.min(this.currentRepWorstValgus, valgusScore);
    }

    let lastCompletedRep: ExerciseRepData | undefined = undefined;

    // Lunge State Machine: standing -> descending -> bottom -> ascending -> standing
    switch (this.phase) {
      case 'standing':
        if (primaryKneeAngle < 155) {
          this.phase = 'descending';
          this.currentRepMinKneeAngle = primaryKneeAngle;
          this.currentRepMaxTorsoLean = torsoLeanAngle;
          this.currentRepWorstValgus = valgusScore;
        }
        break;

      case 'descending':
        if (primaryKneeAngle <= 120) {
          this.phase = 'bottom';
        } else if (primaryKneeAngle >= 155) {
          this.phase = 'standing';
        }
        break;

      case 'bottom':
        if (primaryKneeAngle > this.currentRepMinKneeAngle + 8) {
          this.phase = 'ascending';
        }
        break;

      case 'ascending':
        // Count rep if reached near standing (>=138) or stepping into new lunge
        if (primaryKneeAngle >= 138 || primaryKneeAngle < this.currentRepMinKneeAngle + 15) {
          const nextPhase: MovementPhase = primaryKneeAngle >= 138 ? 'standing' : 'descending';

          const formEval = evaluateLungeForm(
            this.currentRepMinKneeAngle,
            this.currentRepMaxTorsoLean,
            this.currentRepWorstValgus,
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
                leadKneeAngle: Math.round(this.currentRepMinKneeAngle),
                torsoLean: Math.round(this.currentRepMaxTorsoLean),
                leadLeg: leadingLegName,
              },
            };

            this.repHistory.push(lastCompletedRep);

            const totalScores = this.repHistory.map((r) => r.totalScore);
            this.overallFormScore = Math.round(
              totalScores.reduce((sum, val) => sum + val, 0) / totalScores.length
            );
          } else {
            this.phase = 'standing';
          }

          this.currentRepMinKneeAngle = nextPhase === 'descending' ? primaryKneeAngle : 180;
          this.currentRepMaxTorsoLean = nextPhase === 'descending' ? torsoLeanAngle : 0;
          this.currentRepWorstValgus = nextPhase === 'descending' ? valgusScore : 100;
        }
        break;
    }

    const liveMinKnee = this.phase === 'standing' ? primaryKneeAngle : Math.min(primaryKneeAngle, this.currentRepMinKneeAngle);
    const liveMaxLean = this.phase === 'standing' ? torsoLeanAngle : Math.max(torsoLeanAngle, this.currentRepMaxTorsoLean);

    const liveEvaluation = evaluateLungeForm(
      liveMinKnee,
      liveMaxLean,
      Math.min(valgusScore, this.currentRepWorstValgus),
      this.thresholds
    );

    const liveFormScore: number = this.repCount > 0 ? this.overallFormScore : liveEvaluation.scoreBreakdown.totalScore;

    let primaryFeedback = 'Good lunge posture! Push back up.';
    if (this.repCount === 0 && this.phase === 'standing') {
      primaryFeedback = 'Ready in standing position. Step forward into lunge to evaluate score.';
    } else if (liveEvaluation.issueDetails.length > 0 && liveEvaluation.issues[0] !== 'GOOD_FORM') {
      primaryFeedback = liveEvaluation.issueDetails[0].message;
    }

    const angles: JointAngles = {
      leftKneeAngle: Math.round(leftKneeAngle),
      rightKneeAngle: Math.round(rightKneeAngle),
      primaryKneeAngle: Math.round(primaryKneeAngle),
      torsoLeanAngle: Math.round(torsoLeanAngle),
      kneeValgusScore: Math.round(valgusScore),
      hipHeightRelative: 0,
    };

    return {
      exerciseId: 'lunge',
      exerciseName: 'Lunge',
      phase: this.phase,
      repCount: this.repCount,
      liveFormScore,
      activeIssues: liveEvaluation.issueDetails,
      primaryFeedback,
      bodyVisible: true,
      primaryMetrics: this.getPrimaryMetrics(Math.round(primaryKneeAngle), Math.round(torsoLeanAngle), leadingLegName),
      lastCompletedRep,
      angles,
    };
  }

  public getRepHistory(): ExerciseRepData[] {
    return this.repHistory;
  }

  private getPrimaryMetrics(kneeAngle: number, torsoLean: number, leadLeg?: string): PrimaryMetric[] {
    return [
      { id: 'leadKnee', label: 'Lead Knee', value: `${kneeAngle}°`, target: '≤ 95°' },
      { id: 'torsoLean', label: 'Torso Lean', value: `${torsoLean}°`, target: '≤ 30°' },
      { id: 'leadLeg', label: 'Active Side', value: leadLeg || 'Balanced' },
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
    };
  }
}
