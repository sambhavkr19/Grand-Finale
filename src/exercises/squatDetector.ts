import { DEFAULT_SQUAT_THRESHOLDS, SquatThresholds } from '../config/thresholds';
import { calculateAngle2D, calculateAngleWithVertical, calculateKneeValgusScore, smoothValue } from '../pose/angleUtils';
import { checkSquatBodyVisibility, getMidpoint, POSE_LANDMARKS } from '../pose/landmarkUtils';
import { evaluateSquatForm } from './squatRules';
import {
  FormIssueDetail,
  JointAngles,
  Landmark,
  MovementPhase,
  SquatAnalysisResult,
  SquatRepData,
} from './types';

export class SquatAnalyzer {
  private thresholds: SquatThresholds = DEFAULT_SQUAT_THRESHOLDS;

  // State Machine Variables
  private phase: MovementPhase = 'standing';
  private repCount: number = 0;
  private repHistory: SquatRepData[] = [];

  // Trackers for current repetition cycle
  private currentRepMinKneeAngle: number = 180;
  private currentRepMaxTorsoLean: number = 0;
  private currentRepWorstKneeValgus: number = 100;

  // Smoothed angle states for jitter prevention
  private prevLeftKneeAngle: number | null = null;
  private prevRightKneeAngle: number | null = null;
  private prevTorsoLean: number | null = null;
  private prevValgusScore: number | null = null;

  // Overall workout score tracking
  private overallFormScore: number = 100;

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

  public analyzeFrame(landmarks: Landmark[] | null): SquatAnalysisResult {
    // 1. Check Body Visibility
    if (!landmarks) {
      return {
        phase: this.phase,
        angles: this.getEmptyAngles(),
        repCount: this.repCount,
        liveFormScore: this.overallFormScore,
        activeIssues: [],
        primaryFeedback: 'Waiting for pose detection...',
        bodyVisible: false,
        visibilityError: 'No pose detected. Please step into frame.',
      };
    }

    const visibilityCheck = checkSquatBodyVisibility(
      landmarks,
      this.thresholds.minLandmarkVisibility
    );

    if (!visibilityCheck.isFullyVisible) {
      return {
        phase: this.phase,
        angles: this.getEmptyAngles(),
        repCount: this.repCount,
        liveFormScore: this.overallFormScore,
        activeIssues: [],
        primaryFeedback: visibilityCheck.errorMessage || 'Please move back so full body is visible.',
        bodyVisible: false,
        visibilityError: visibilityCheck.errorMessage,
      };
    }

    // 2. Extract Key Landmarks
    const leftHip = landmarks[POSE_LANDMARKS.LEFT_HIP];
    const rightHip = landmarks[POSE_LANDMARKS.RIGHT_HIP];
    const leftKnee = landmarks[POSE_LANDMARKS.LEFT_KNEE];
    const rightKnee = landmarks[POSE_LANDMARKS.RIGHT_KNEE];
    const leftAnkle = landmarks[POSE_LANDMARKS.LEFT_ANKLE];
    const rightAnkle = landmarks[POSE_LANDMARKS.RIGHT_ANKLE];
    const leftShoulder = landmarks[POSE_LANDMARKS.LEFT_SHOULDER];
    const rightShoulder = landmarks[POSE_LANDMARKS.RIGHT_SHOULDER];

    // Midpoints for centered torso analysis
    const midHip = getMidpoint(leftHip, rightHip);
    const midShoulder = getMidpoint(leftShoulder, rightShoulder);

    // 3. Compute Joint Angles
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

    // Smooth angles
    const alpha = this.thresholds.smoothingFactor;
    const leftKneeAngle = smoothValue(rawLeftKneeAngle, this.prevLeftKneeAngle, alpha);
    const rightKneeAngle = smoothValue(rawRightKneeAngle, this.prevRightKneeAngle, alpha);
    const torsoLeanAngle = smoothValue(rawTorsoLean, this.prevTorsoLean, alpha);
    const kneeValgusScore = smoothValue(rawValgusScore, this.prevValgusScore, alpha);

    this.prevLeftKneeAngle = leftKneeAngle;
    this.prevRightKneeAngle = rightKneeAngle;
    this.prevTorsoLean = torsoLeanAngle;
    this.prevValgusScore = kneeValgusScore;

    // Use minimum of left or right knee angle as primary knee angle for squat depth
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

    // 4. Update Rep Cycle Extremes
    if (this.phase !== 'standing') {
      this.currentRepMinKneeAngle = Math.min(this.currentRepMinKneeAngle, primaryKneeAngle);
      this.currentRepMaxTorsoLean = Math.max(this.currentRepMaxTorsoLean, torsoLeanAngle);
      this.currentRepWorstKneeValgus = Math.min(this.currentRepWorstKneeValgus, kneeValgusScore);
    }

    // 5. Squat State Machine Logic
    let lastCompletedRep: SquatRepData | undefined = undefined;

    switch (this.phase) {
      case 'standing':
        if (primaryKneeAngle < this.thresholds.descendingKneeAngle) {
          // User initiates squat descent
          this.phase = 'descending';
          this.currentRepMinKneeAngle = primaryKneeAngle;
          this.currentRepMaxTorsoLean = torsoLeanAngle;
          this.currentRepWorstKneeValgus = kneeValgusScore;
        }
        break;

      case 'descending':
        if (
          primaryKneeAngle <= this.thresholds.bottomKneeAngleTarget + 10 ||
          primaryKneeAngle < this.currentRepMinKneeAngle - 1 // reaching lowest depth
        ) {
          this.phase = 'bottom';
        } else if (primaryKneeAngle >= this.thresholds.standingKneeAngle) {
          // Aborted attempt or didn't go low enough
          this.phase = 'standing';
        }
        break;

      case 'bottom':
        // Ascending transition: primary knee angle increases consistently above minimum
        if (primaryKneeAngle > this.currentRepMinKneeAngle + 12) {
          this.phase = 'ascending';
        }
        break;

      case 'ascending':
        if (primaryKneeAngle >= this.thresholds.standingKneeAngle) {
          // CYCLE COMPLETE! standing -> descending -> bottom -> ascending -> standing
          this.phase = 'standing';
          this.repCount += 1;

          // Evaluate form for this completed repetition
          const formEval = evaluateSquatForm(
            this.currentRepMinKneeAngle,
            this.currentRepMaxTorsoLean,
            this.currentRepWorstKneeValgus,
            this.thresholds
          );

          lastCompletedRep = {
            repNumber: this.repCount,
            timestamp: Date.now(),
            phase: 'standing',
            minKneeAngle: Math.round(this.currentRepMinKneeAngle),
            maxTorsoLean: Math.round(this.currentRepMaxTorsoLean),
            worstKneeValgus: Math.round(this.currentRepWorstKneeValgus),
            scoreBreakdown: formEval.scoreBreakdown,
            issues: formEval.issues,
            feedback: formEval.issueDetails.map((i) => i.message),
          };

          this.repHistory.push(lastCompletedRep);

          // Update running average overall workout form score
          const totalScores = this.repHistory.map((r) => r.scoreBreakdown.totalScore);
          this.overallFormScore = Math.round(
            totalScores.reduce((sum, val) => sum + val, 0) / totalScores.length
          );

          // Reset extremes for next rep
          this.currentRepMinKneeAngle = 180;
          this.currentRepMaxTorsoLean = 0;
          this.currentRepWorstKneeValgus = 100;
        }
        break;
    }

    // 6. Compute Real-Time Live Form Score & Feedback for Current Moment
    const liveEvalMinKnee = this.phase === 'standing' ? primaryKneeAngle : Math.min(primaryKneeAngle, this.currentRepMinKneeAngle);
    const liveEvalMaxLean = this.phase === 'standing' ? torsoLeanAngle : Math.max(torsoLeanAngle, this.currentRepMaxTorsoLean);
    const liveEvalWorstValgus = this.phase === 'standing' ? kneeValgusScore : Math.min(kneeValgusScore, this.currentRepWorstKneeValgus);

    const liveEvaluation = evaluateSquatForm(
      liveEvalMinKnee,
      liveEvalMaxLean,
      liveEvalWorstValgus,
      this.thresholds
    );

    const liveFormScore = this.repCount === 0
      ? liveEvaluation.scoreBreakdown.totalScore
      : this.overallFormScore;

    // Pick top primary feedback message
    let primaryFeedback = 'Good form.';
    if (liveEvaluation.issueDetails.length > 0 && liveEvaluation.issues[0] !== 'GOOD_FORM') {
      primaryFeedback = liveEvaluation.issueDetails[0].message;
    }

    return {
      phase: this.phase,
      angles,
      repCount: this.repCount,
      liveFormScore,
      activeIssues: liveEvaluation.issueDetails,
      primaryFeedback,
      bodyVisible: true,
      lastCompletedRep,
    };
  }

  public getRepHistory(): SquatRepData[] {
    return this.repHistory;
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
