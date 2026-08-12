import { calculateAngle2D, calculateAngleWithVertical, smoothValue } from '../../pose/angleUtils';
import { checkExerciseBodyVisibility, POSE_LANDMARKS } from '../../pose/landmarkUtils';
import { BicepCurlThresholds, DEFAULT_BICEP_CURL_THRESHOLDS, evaluateBicepCurlForm } from './bicepCurlRules';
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

export const BICEP_CURL_METADATA: ExerciseMetadata = {
  id: 'bicepCurl',
  name: 'Bicep Curl',
  category: 'Upper Body',
  description: 'Monitors elbow flexion range of motion, top contraction, and upper arm stability.',
  instructions: [
    'Stand upright facing or slightly angled toward the camera.',
    'Keep upper arms fixed against your ribcage.',
    'Curl elbows until wrists approach shoulder level.',
    'Lower smoothly back to full arm extension.',
  ],
  requiredJoints: ['Shoulders', 'Elbows', 'Wrists', 'Hips'],
  iconName: 'Activity',
};

export class BicepCurlAnalyzer implements IExerciseAnalyzer {
  public id = 'bicepCurl' as const;
  public metadata = BICEP_CURL_METADATA;

  private thresholds: BicepCurlThresholds = DEFAULT_BICEP_CURL_THRESHOLDS;

  private phase: MovementPhase = 'arm extended';
  private repCount: number = 0;
  private repHistory: ExerciseRepData[] = [];

  private currentRepMinElbowAngle: number = 180;
  private currentRepMaxExtension: number = 0;
  private currentRepMaxSway: number = 0;

  private prevLeftElbowAngle: number | null = null;
  private prevRightElbowAngle: number | null = null;
  private prevSway: number | null = null;

  private overallFormScore: number = 100;

  public reset(): void {
    this.phase = 'arm extended';
    this.repCount = 0;
    this.repHistory = [];
    this.currentRepMinElbowAngle = 180;
    this.currentRepMaxExtension = 0;
    this.currentRepMaxSway = 0;
    this.prevLeftElbowAngle = null;
    this.prevRightElbowAngle = null;
    this.prevSway = null;
    this.overallFormScore = 100;
  }

  public analyzeFrame(landmarks: Landmark[] | null): ExerciseAnalysisResult {
    const savedScore = this.repCount > 0 ? this.overallFormScore : null;
    const lastRep = this.repHistory.length > 0 ? this.repHistory[this.repHistory.length - 1] : undefined;

    if (!landmarks) {
      return {
        exerciseId: 'bicepCurl',
        exerciseName: 'Bicep Curl',
        phase: this.phase,
        repCount: this.repCount,
        liveFormScore: savedScore,
        activeIssues: [],
        primaryFeedback: this.repCount > 0
          ? `Session saved (${this.repCount} reps). Step into frame to continue.`
          : 'Waiting for pose detection...',
        bodyVisible: false,
        visibilityError: 'No pose detected. Ensure your upper body and arms are in frame.',
        primaryMetrics: this.getPrimaryMetrics(180, 0),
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

    const visibilityCheck = checkExerciseBodyVisibility(landmarks, requiredJoints, 0.45, 'Bicep Curl');

    if (!visibilityCheck.isFullyVisible) {
      return {
        exerciseId: 'bicepCurl',
        exerciseName: 'Bicep Curl',
        phase: this.phase,
        repCount: this.repCount,
        liveFormScore: savedScore,
        activeIssues: [],
        primaryFeedback: visibilityCheck.errorMessage || 'Position upper body and arms in camera frame.',
        bodyVisible: false,
        visibilityError: visibilityCheck.errorMessage,
        primaryMetrics: this.getPrimaryMetrics(180, 0),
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
    const leftHipLM = landmarks[POSE_LANDMARKS.LEFT_HIP];
    const rightHipLM = landmarks[POSE_LANDMARKS.RIGHT_HIP];

    const rawLeftElbowAngle = calculateAngle2D(leftShoulder, leftElbow, leftWrist);
    const rawRightElbowAngle = calculateAngle2D(rightShoulder, rightElbow, rightWrist);

    const leftArmSway = calculateAngleWithVertical(leftHipLM, leftShoulder);
    const rightArmSway = calculateAngleWithVertical(rightHipLM, rightShoulder);
    const rawSway = Math.max(leftArmSway, rightArmSway);

    const alpha = 0.3;
    const leftElbowAngle = smoothValue(rawLeftElbowAngle, this.prevLeftElbowAngle, alpha);
    const rightElbowAngle = smoothValue(rawRightElbowAngle, this.prevRightElbowAngle, alpha);
    const swayAngle = smoothValue(rawSway, this.prevSway, alpha);

    this.prevLeftElbowAngle = leftElbowAngle;
    this.prevRightElbowAngle = rightElbowAngle;
    this.prevSway = swayAngle;

    const primaryElbowAngle = Math.min(leftElbowAngle, rightElbowAngle);

    if (this.phase !== 'arm extended') {
      this.currentRepMinElbowAngle = Math.min(this.currentRepMinElbowAngle, primaryElbowAngle);
      this.currentRepMaxExtension = Math.max(this.currentRepMaxExtension, primaryElbowAngle);
      this.currentRepMaxSway = Math.max(this.currentRepMaxSway, swayAngle);
    }

    let lastCompletedRep: ExerciseRepData | undefined = undefined;

    // Bicep Curl State Machine: arm extended -> curling -> top -> lowering -> arm extended
    switch (this.phase) {
      case 'arm extended':
        if (primaryElbowAngle < 150) {
          this.phase = 'curling';
          this.currentRepMinElbowAngle = primaryElbowAngle;
          this.currentRepMaxExtension = primaryElbowAngle;
          this.currentRepMaxSway = swayAngle;
        }
        break;

      case 'curling':
        if (primaryElbowAngle <= 85) {
          this.phase = 'top';
        } else if (primaryElbowAngle >= 152) {
          this.phase = 'arm extended';
        }
        break;

      case 'top':
        if (primaryElbowAngle > this.currentRepMinElbowAngle + 8) {
          this.phase = 'lowering';
        }
        break;

      case 'lowering':
        // Count rep if reached extension (>=130) or curling back up for next rep
        if (primaryElbowAngle >= 130 || primaryElbowAngle < this.currentRepMinElbowAngle + 15) {
          const nextPhase: MovementPhase = primaryElbowAngle >= 130 ? 'arm extended' : 'curling';
          this.phase = nextPhase;
          this.repCount += 1;

          const formEval = evaluateBicepCurlForm(
            this.currentRepMinElbowAngle,
            this.currentRepMaxExtension,
            this.currentRepMaxSway,
            this.thresholds
          );

          lastCompletedRep = {
            repNumber: this.repCount,
            timestamp: Date.now(),
            phase: nextPhase,
            totalScore: formEval.scoreBreakdown.totalScore,
            issues: formEval.issues,
            feedback: formEval.issueDetails.map((i) => i.message),
            metricsSummary: {
              minElbowAngle: Math.round(this.currentRepMinElbowAngle),
              maxSway: Math.round(this.currentRepMaxSway),
            },
          };

          this.repHistory.push(lastCompletedRep);

          const totalScores = this.repHistory.map((r) => r.totalScore);
          this.overallFormScore = Math.round(
            totalScores.reduce((sum, val) => sum + val, 0) / totalScores.length
          );

          this.currentRepMinElbowAngle = nextPhase === 'curling' ? primaryElbowAngle : 180;
          this.currentRepMaxExtension = nextPhase === 'curling' ? primaryElbowAngle : 0;
          this.currentRepMaxSway = nextPhase === 'curling' ? swayAngle : 0;
        }
        break;
    }

    const liveMinElbow = this.phase === 'arm extended' ? primaryElbowAngle : Math.min(primaryElbowAngle, this.currentRepMinElbowAngle);
    const liveMaxExt = this.phase === 'arm extended' ? primaryElbowAngle : Math.max(primaryElbowAngle, this.currentRepMaxExtension);

    const liveEvaluation = evaluateBicepCurlForm(
      liveMinElbow,
      liveMaxExt,
      Math.max(swayAngle, this.currentRepMaxSway),
      this.thresholds
    );

    const liveFormScore: number | null = this.repCount > 0 ? this.overallFormScore : null;

    let primaryFeedback = 'Good curl. Control the lowering phase.';
    if (this.repCount === 0 && this.phase === 'arm extended') {
      primaryFeedback = 'Ready with arms extended. Curl weights up to calculate form score.';
    } else if (liveEvaluation.issueDetails.length > 0 && liveEvaluation.issues[0] !== 'GOOD_FORM') {
      primaryFeedback = liveEvaluation.issueDetails[0].message;
    }

    const angles: JointAngles = {
      leftKneeAngle: 180,
      rightKneeAngle: 180,
      primaryKneeAngle: 180,
      torsoLeanAngle: Math.round(swayAngle),
      kneeValgusScore: 100,
      hipHeightRelative: 0,
      leftElbowAngle: Math.round(leftElbowAngle),
      rightElbowAngle: Math.round(rightElbowAngle),
      primaryElbowAngle: Math.round(primaryElbowAngle),
    };

    return {
      exerciseId: 'bicepCurl',
      exerciseName: 'Bicep Curl',
      phase: this.phase,
      repCount: this.repCount,
      liveFormScore,
      activeIssues: liveEvaluation.issueDetails,
      primaryFeedback,
      bodyVisible: true,
      primaryMetrics: this.getPrimaryMetrics(Math.round(primaryElbowAngle), Math.round(swayAngle)),
      lastCompletedRep,
      angles,
    };
  }

  public getRepHistory(): ExerciseRepData[] {
    return this.repHistory;
  }

  private getPrimaryMetrics(elbowAngle: number, swayAngle: number): PrimaryMetric[] {
    return [
      { id: 'elbowAngle', label: 'Elbow Angle', value: `${elbowAngle}°`, target: '≤ 50°' },
      { id: 'armStability', label: 'Arm Sway', value: `${swayAngle}°`, target: '≤ 25°' },
      { id: 'rom', label: 'Contraction', value: elbowAngle <= 55 ? 'Full' : 'Partial', target: 'Full' },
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
    };
  }
}
