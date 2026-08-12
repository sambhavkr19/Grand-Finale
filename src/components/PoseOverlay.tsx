import React, { useEffect, useRef } from 'react';
import { JointAngles, Landmark, MovementPhase } from '../exercises/types';
import { POSE_LANDMARKS } from '../pose/landmarkUtils';

interface PoseOverlayProps {
  landmarks: Landmark[] | null;
  angles: JointAngles;
  phase: MovementPhase;
  issues: string[];
  width: number;
  height: number;
  isMirrored?: boolean;
}

const SKELETON_CONNECTIONS = [
  // Torso & Spine
  [POSE_LANDMARKS.LEFT_SHOULDER, POSE_LANDMARKS.RIGHT_SHOULDER],
  [POSE_LANDMARKS.LEFT_SHOULDER, POSE_LANDMARKS.LEFT_HIP],
  [POSE_LANDMARKS.RIGHT_SHOULDER, POSE_LANDMARKS.RIGHT_HIP],
  [POSE_LANDMARKS.LEFT_HIP, POSE_LANDMARKS.RIGHT_HIP],

  // Left Leg
  [POSE_LANDMARKS.LEFT_HIP, POSE_LANDMARKS.LEFT_KNEE],
  [POSE_LANDMARKS.LEFT_KNEE, POSE_LANDMARKS.LEFT_ANKLE],
  [POSE_LANDMARKS.LEFT_ANKLE, POSE_LANDMARKS.LEFT_HEEL],
  [POSE_LANDMARKS.LEFT_HEEL, POSE_LANDMARKS.LEFT_FOOT_INDEX],

  // Right Leg
  [POSE_LANDMARKS.RIGHT_HIP, POSE_LANDMARKS.RIGHT_KNEE],
  [POSE_LANDMARKS.RIGHT_KNEE, POSE_LANDMARKS.RIGHT_ANKLE],
  [POSE_LANDMARKS.RIGHT_ANKLE, POSE_LANDMARKS.RIGHT_HEEL],
  [POSE_LANDMARKS.RIGHT_HEEL, POSE_LANDMARKS.RIGHT_FOOT_INDEX],

  // Arms
  [POSE_LANDMARKS.LEFT_SHOULDER, POSE_LANDMARKS.LEFT_ELBOW],
  [POSE_LANDMARKS.LEFT_ELBOW, POSE_LANDMARKS.LEFT_WRIST],
  [POSE_LANDMARKS.RIGHT_SHOULDER, POSE_LANDMARKS.RIGHT_ELBOW],
  [POSE_LANDMARKS.RIGHT_ELBOW, POSE_LANDMARKS.RIGHT_WRIST],
];

export const PoseOverlay: React.FC<PoseOverlayProps> = ({
  landmarks,
  angles,
  phase,
  issues,
  width,
  height,
  isMirrored = true,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, width, height);

    if (!landmarks || landmarks.length === 0) return;

    ctx.save();

    if (isMirrored) {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }

    const hasWarning = issues.length > 0 && !issues.includes('GOOD_FORM');
    const primaryColor = hasWarning ? '#f59e0b' : '#10b981';
    const jointColor = hasWarning ? '#fbbf24' : '#34d399';
    const accentColor = '#38bdf8';

    // 1. Draw Skeleton Lines
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const [startIdx, endIdx] of SKELETON_CONNECTIONS) {
      const p1 = landmarks[startIdx];
      const p2 = landmarks[endIdx];

      if (!p1 || !p2 || (p1.visibility ?? 1) < 0.3 || (p2.visibility ?? 1) < 0.3) {
        continue;
      }

      const x1 = p1.x * width;
      const y1 = p1.y * height;
      const x2 = p2.x * width;
      const y2 = p2.y * height;

      ctx.strokeStyle = primaryColor;
      ctx.shadowColor = primaryColor;
      ctx.shadowBlur = 6;

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    ctx.shadowBlur = 0;

    // 2. Draw Key Joint Circles
    const keyJointIndices = [
      POSE_LANDMARKS.LEFT_SHOULDER,
      POSE_LANDMARKS.RIGHT_SHOULDER,
      POSE_LANDMARKS.LEFT_ELBOW,
      POSE_LANDMARKS.RIGHT_ELBOW,
      POSE_LANDMARKS.LEFT_WRIST,
      POSE_LANDMARKS.RIGHT_WRIST,
      POSE_LANDMARKS.LEFT_HIP,
      POSE_LANDMARKS.RIGHT_HIP,
      POSE_LANDMARKS.LEFT_KNEE,
      POSE_LANDMARKS.RIGHT_KNEE,
      POSE_LANDMARKS.LEFT_ANKLE,
      POSE_LANDMARKS.RIGHT_ANKLE,
    ];

    for (const idx of keyJointIndices) {
      const lm = landmarks[idx];
      if (!lm || (lm.visibility ?? 1) < 0.3) continue;

      const x = lm.x * width;
      const y = lm.y * height;

      ctx.beginPath();
      ctx.arc(x, y, 7, 0, 2 * Math.PI);
      ctx.fillStyle = jointColor;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, 2 * Math.PI);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }

    ctx.restore(); // Un-mirror for text badges

    const drawAngleBadge = (
      lm: Landmark,
      label: string,
      angleVal: number,
      targetColor: string
    ) => {
      if (!lm || (lm.visibility ?? 1) < 0.3) return;
      const rawX = lm.x * width;
      const screenX = isMirrored ? width - rawX : rawX;
      const screenY = lm.y * height;

      const text = `${label}: ${angleVal}°`;
      ctx.font = 'bold 12px sans-serif';
      const textMetrics = ctx.measureText(text);
      const bgWidth = textMetrics.width + 16;
      const bgHeight = 22;

      const badgeX = screenX - bgWidth / 2;
      const badgeY = screenY - 20;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.strokeStyle = targetColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY, bgWidth, bgHeight, 11);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, screenX, badgeY + bgHeight / 2);
    };

    // Draw Elbow Angle Badge if available
    if (angles.primaryElbowAngle !== undefined && angles.primaryElbowAngle > 0) {
      const leftElbow = landmarks[POSE_LANDMARKS.LEFT_ELBOW];
      const rightElbow = landmarks[POSE_LANDMARKS.RIGHT_ELBOW];
      const activeElbow = (leftElbow?.visibility ?? 0) >= (rightElbow?.visibility ?? 0) ? leftElbow : rightElbow;
      if (activeElbow) {
        drawAngleBadge(activeElbow, 'Elbow', angles.primaryElbowAngle, primaryColor);
      }
    }

    // Draw Knee Angle Badge if primaryKneeAngle > 0
    if (angles.primaryKneeAngle !== undefined && angles.primaryKneeAngle > 0) {
      const leftKnee = landmarks[POSE_LANDMARKS.LEFT_KNEE];
      const rightKnee = landmarks[POSE_LANDMARKS.RIGHT_KNEE];
      const activeKnee = (leftKnee?.visibility ?? 0) >= (rightKnee?.visibility ?? 0) ? leftKnee : rightKnee;
      if (activeKnee) {
        drawAngleBadge(activeKnee, 'Knee', angles.primaryKneeAngle, primaryColor);
      }
    }

    // Draw Torso Lean / Body Alignment Badge
    const leftShoulder = landmarks[POSE_LANDMARKS.LEFT_SHOULDER];
    const rightShoulder = landmarks[POSE_LANDMARKS.RIGHT_SHOULDER];
    if (leftShoulder && rightShoulder && (leftShoulder.visibility ?? 1) > 0.3) {
      const midShoulder = {
        x: (leftShoulder.x + rightShoulder.x) / 2,
        y: (leftShoulder.y + rightShoulder.y) / 2,
      } as Landmark;

      if (angles.bodyAlignmentAngle !== undefined) {
        drawAngleBadge(midShoulder, 'Body Line', angles.bodyAlignmentAngle, accentColor);
      } else if (angles.torsoLeanAngle !== undefined) {
        drawAngleBadge(midShoulder, 'Lean', angles.torsoLeanAngle, accentColor);
      }
    }
  }, [landmarks, angles, phase, issues, width, height, isMirrored]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className="absolute inset-0 pointer-events-none z-10 w-full h-full object-cover"
    />
  );
};
