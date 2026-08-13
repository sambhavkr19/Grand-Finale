import { DEFAULT_SQUAT_THRESHOLDS, SquatThresholds } from '../../config/thresholds';
import { calculateAngle2D, calculateAngleWithVertical, calculateKneeValgusScore, smoothValue } from '../../pose/angleUtils';
import { checkSquatBodyVisibility, getMidpoint, POSE_LANDMARKS } from '../../pose/landmarkUtils';
import { evaluateSquatForm } from './squatRules';
import {
  ExerciseAnalysisResult,
  ExerciseMetadata,
  ExerciseRepData,
  IExerciseAnalyzer,
  JointAngles,
  Landmark,
  MovementPhase,
  PrimaryMetric,
  SquatRepData,
} from '../types';

export const SQUAT_METADATA: ExerciseMetadata = {
  id: 'squat',
  name: 'Squat',
  category: 'Lower Body',
  description: 'Real-time squat depth, torso alignment, and knee stability tracking.',
  instructions: [
    'Stand facing or angled toward the camera with your full body visible.',
    'Keep feet shoulder-width apart.',
    'Lower your hips until thighs are parallel to the floor.',
    'Ascend smoothly back to full standing position.',
  ],
  requiredJoints: ['Shoulders', 'Hips', 'Knees', 'Ankles'],
  iconName: 'Activity',
};

export class SquatAnalyzer implements IExerciseAnalyzer {
  public id = 'squat' as const;
  public metadata = SQUAT_METADATA;

  private thresholds: SquatThresholds = DEFAULT_SQUAT_THRESHOLDS;

  private phase: MovementPhase = 'standing';
  private repCount: number = 0;
  private repHistory: SquatRepData[] = [];

  private currentRepMinKneeAngle: number = 180;
  private currentRepMaxTorsoLean: number = 0;
  private currentRepWorstKneeValgus: number = 100;

  private prevLeftKneeAngle: number | null = null;
  private prevRightKneeAngle: number | null = null;
  private prevTorsoLean: number | null = null;
  private prevValgusScore: number | null = null;

  private overallFormScore: number = 100;
  private lastRejectedFeedback: string | null = null;

  constructor(customThresholds?: Partial<SquatThresholds>) {
    if (customThresholds) {
      this.thresholds = { ...DEFAULT_SQUAT_THRESHOLDS, ...customThresholds };
    }
  }

  public updateThresholds(newThresholds: Partial<SquatThresholds>) {
    this.thresholds = { ...this.thresholds, ...newThresholds };
  }

  public reset(): void {
    this.phase = 'standing';
    this.repCount = 0;
    this.repHistory = [];
    this.currentRepMinKneeAngle = 180;
    this.currentRepMaxTorsoLean = 0;
    this.currentRepWorstKneeValgus = 100;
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
        exerciseId: 'squat',
        exerciseName: 'Squat',
        phase: this.phase,
        repCount: this.repCount,
        liveFormScore: savedScore,
        activeIssues: [],
        primaryFeedback: this.repCount > 0
          ? `Session saved (${this.repCount} reps). Step into frame to continue.`
          : 'Waiting for pose detection...',
        bodyVisible: false,
        visibilityError: 'No pose detected. Step into camera view.',
        primaryMetrics: this.getPrimaryMetrics(this.getEmptyAngles()),
        lastCompletedRep: lastRep,
        angles: this.getEmptyAngles(),
      };
    }

    const visibilityCheck = checkSquatBodyVisibility(
      landmarks,
      this.thresholds.minLandmarkVisibility
    );

    if (!visibilityCheck.isFullyVisible) {
      return {
        exerciseId: 'squat',
        exerciseName: 'Squat',
        phase: this.phase,
        repCount: this.repCount,
        liveFormScore: savedScore,
        activeIssues: [],
        primaryFeedback: visibilityCheck.errorMessage || 'Please move back so full body is visible.',
        bodyVisible: false,
        visibilityError: visibilityCheck.errorMessage,
        primaryMetrics: this.getPrimaryMetrics(this.getEmptyAngles()),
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

    const alpha = this.thresholds.smoothingFactor;
    const leftKneeAngle = smoothValue(rawLeftKneeAngle, this.prevLeftKneeAngle, alpha);
    const rightKneeAngle = smoothValue(rawRightKneeAngle, this.prevRightKneeAngle, alpha);
    const torsoLeanAngle = smoothValue(rawTorsoLean, this.prevTorsoLean, alpha);
    const kneeValgusScore = smoothValue(rawValgusScore, this.prevValgusScore, alpha);

    this.prevLeftKneeAngle = leftKneeAngle;
    this.prevRightKneeAngle = rightKneeAngle;
    this.prevTorsoLean = torsoLeanAngle;
    this.prevValgusScore = kneeValgusScore;

    const primaryKneeAngle = Math.min(leftKneeAngle, rightKneeAngle);
    const hipHeightRelative = midHip.y - ((leftKnee.y + rightKnee.y) / 2);

    const angles: JointAngles = {
      leftKneeAngle: Math.round(leftKneeAngle),
      rightKneeAngle: Math.round(rightKneeAngle),
      primaryKneeAngle: Math.round(primaryKneeAngle),
      torsoLeanAngle: Math.round(torsoLeanAngle),
      kneeValgusScore: Math.round(kneeValgusScore),
      hipHeightRelative,
    };

    // Exercise Isolation Check: Detect if user is lying on floor in horizontal plank/push-up position
    const isHorizontalPlank =
      midShoulder.y > midHip.y - 0.04 && Math.abs(midShoulder.x - midHip.x) > 0.25;

    if (isHorizontalPlank) {
      this.phase = 'standing';
      return {
        exerciseId: 'squat',
        exerciseName: 'Squat',
        phase: 'standing',
        repCount: this.repCount,
        liveFormScore: savedScore ?? 100,
        activeIssues: [{
          id: 'FLOOR_POSITION_DETECTED',
          title: 'Exercise Conflict',
          message: 'Floor position detected! Stand upright for Squats.',
          severity: 'critical',
        }],
        primaryFeedback: 'Floor position detected! Stand upright for Squats.',
        bodyVisible: true,
        primaryMetrics: this.getPrimaryMetrics(angles),
        lastCompletedRep: undefined,
        angles,
      };
    }

    if (this.phase !== 'standing') {
      this.currentRepMinKneeAngle = Math.min(this.currentRepMinKneeAngle, primaryKneeAngle);
      this.currentRepMaxTorsoLean = Math.max(this.currentRepMaxTorsoLean, torsoLeanAngle);
      this.currentRepWorstKneeValgus = Math.min(this.currentRepWorstKneeValgus, kneeValgusScore);
    }

    let lastCompletedRep: SquatRepData | undefined = undefined;

    // Squat State Machine: standing -> descending -> bottom -> ascending -> standing
    switch (this.phase) {
      case 'standing':
        if (primaryKneeAngle < 158) {
          this.phase = 'descending';
          this.currentRepMinKneeAngle = primaryKneeAngle;
          this.currentRepMaxTorsoLean = torsoLeanAngle;
          this.currentRepWorstKneeValgus = kneeValgusScore;
        }
        break;

      case 'descending':
        if (primaryKneeAngle <= 135) {
          this.phase = 'bottom';
        } else if (primaryKneeAngle >= 160) {
          this.phase = 'standing';
        }
        break;

      case 'bottom':
        if (primaryKneeAngle > this.currentRepMinKneeAngle + 6 || primaryKneeAngle >= 140) {
          this.phase = 'ascending';
        }
        break;

      case 'ascending':
        // Count rep if reached near standing (>=142) or if starting a new descending rep after reaching depth
        if (primaryKneeAngle >= 142 || primaryKneeAngle < this.currentRepMinKneeAngle + 15) {
          const nextPhase: MovementPhase = primaryKneeAngle >= 142 ? 'standing' : 'descending';
          this.phase = nextPhase;

          const formEval = evaluateSquatForm(
            this.currentRepMinKneeAngle,
            this.currentRepMaxTorsoLean,
            this.currentRepWorstKneeValgus,
            this.thresholds
          );

          const totalScore = formEval.scoreBreakdown.totalScore;
          const minRequired = this.thresholds.minFormScoreToCountRep ?? 70;

          if (totalScore >= minRequired) {
            this.repCount += 1;

            lastCompletedRep = {
              repNumber: this.repCount,
              timestamp: Date.now(),
              phase: nextPhase,
              totalScore,
              minKneeAngle: Math.round(this.currentRepMinKneeAngle),
              maxTorsoLean: Math.round(this.currentRepMaxTorsoLean),
              worstKneeValgus: Math.round(this.currentRepWorstKneeValgus),
              scoreBreakdown: formEval.scoreBreakdown,
              issues: formEval.issues,
              feedback: formEval.issueDetails.map((i) => i.message),
              metricsSummary: {
                minKneeAngle: Math.round(this.currentRepMinKneeAngle),
                maxTorsoLean: Math.round(this.currentRepMaxTorsoLean),
                kneeValgusScore: Math.round(this.currentRepWorstKneeValgus),
              },
            };

            this.repHistory.push(lastCompletedRep);

            const totalScores = this.repHistory.map((r) => r.totalScore);
            this.overallFormScore = Math.round(
              totalScores.reduce((sum, val) => sum + val, 0) / totalScores.length
            );
          } else {
            this.lastRejectedFeedback = `Squat score (${totalScore}%) is below your required ${minRequired}% threshold. Rep not counted — improve form!`;
          }

          this.currentRepMinKneeAngle = nextPhase === 'descending' ? primaryKneeAngle : 180;
          this.currentRepMaxTorsoLean = nextPhase === 'descending' ? torsoLeanAngle : 0;
          this.currentRepWorstKneeValgus = nextPhase === 'descending' ? kneeValgusScore : 100;
        }
        break;
    }

    const liveEvalMinKnee = this.phase === 'standing' ? primaryKneeAngle : Math.min(primaryKneeAngle, this.currentRepMinKneeAngle);
    const liveEvalMaxLean = this.phase === 'standing' ? torsoLeanAngle : Math.max(torsoLeanAngle, this.currentRepMaxTorsoLean);
    const liveEvalWorstValgus = this.phase === 'standing' ? kneeValgusScore : Math.min(kneeValgusScore, this.currentRepWorstKneeValgus);

    const liveEvaluation = evaluateSquatForm(
      liveEvalMinKnee,
      liveEvalMaxLean,
      liveEvalWorstValgus,
      this.thresholds
    );

    const liveFormScore: number = this.repCount > 0 ? this.overallFormScore : liveEvaluation.scoreBreakdown.totalScore;

    let primaryFeedback = 'Good form. Maintain posture.';
    if (this.repCount === 0 && this.phase === 'standing') {
      primaryFeedback = 'Ready in standing position. Perform a squat rep to calculate form score.';
    } else if (liveEvaluation.issueDetails.length > 0 && liveEvaluation.issues[0] !== 'GOOD_FORM') {
      primaryFeedback = liveEvaluation.issueDetails[0].message;
    }

    return {
      exerciseId: 'squat',
      exerciseName: 'Squat',
      phase: this.phase,
      repCount: this.repCount,
      liveFormScore,
      activeIssues: liveEvaluation.issueDetails,
      primaryFeedback,
      bodyVisible: true,
      primaryMetrics: this.getPrimaryMetrics(angles),
      lastCompletedRep,
      angles,
    };
  }

  public getRepHistory(): ExerciseRepData[] {
    return this.repHistory;
  }

  private getPrimaryMetrics(angles: JointAngles): PrimaryMetric[] {
    return [
      { id: 'kneeAngle', label: 'Knee Angle', value: `${angles.primaryKneeAngle}°`, target: '≤ 95°' },
      { id: 'torsoLean', label: 'Torso Lean', value: `${angles.torsoLeanAngle}°`, target: '≤ 42°' },
      { id: 'kneeAlign', label: 'Knee Align', value: angles.kneeValgusScore, target: '≥ 70' },
    ];
  }

  private getEmptyAngles(): JointAngles {
    return {
      leftKneeAngle: 0,
      rightKneeAngle: 0,
      primaryKneeAngle: 0,
      torsoLeanAngle: 0,
      kneeValgusScore: 100,
      hipHeightRelative: 0,
    };
  }
}
