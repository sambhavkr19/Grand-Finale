import React, { useEffect, useRef } from 'react';
import { JointAngles, Landmark, MovementPhase, SquatIssue } from '../exercises/types';
import { POSE_LANDMARKS } from '../pose/landmarkUtils';

interface PoseOverlayProps {
  landmarks: Landmark[] | null;
  angles: JointAngles;
  phase: MovementPhase;
  issues: SquatIssue[];
  width: number;
  height: number;
  isMirrored?: boolean;
}

// Landmark connections for pose skeleton rendering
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

    // Handle horizontal mirroring if enabled
    if (isMirrored) {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }

    const hasWarning = issues.length > 0 && !issues.includes('GOOD_FORM');
    const primaryColor = hasWarning ? '#f59e0b' : '#10b981'; // Amber if issue, Green if good
    const jointColor = hasWarning ? '#fbbf24' : '#34d399';
    const accentColor = '#38bdf8'; // Electric cyan

    // 1. Draw Skeleton Connection Lines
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

      const isLegConnection =
        (startIdx === POSE_LANDMARKS.LEFT_HIP && endIdx === POSE_LANDMARKS.LEFT_KNEE) ||
        (startIdx === POSE_LANDMARKS.RIGHT_HIP && endIdx === POSE_LANDMARKS.RIGHT_KNEE) ||
        (startIdx === POSE_LANDMARKS.LEFT_KNEE && endIdx === POSE_LANDMARKS.LEFT_ANKLE) ||
        (startIdx === POSE_LANDMARKS.RIGHT_KNEE && endIdx === POSE_LANDMARKS.RIGHT_ANKLE);

      ctx.strokeStyle = isLegConnection ? primaryColor : 'rgba(255, 255, 255, 0.6)';
      ctx.shadowColor = isLegConnection ? primaryColor : 'transparent';
      ctx.shadowBlur = isLegConnection ? 8 : 0;

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    ctx.shadowBlur = 0; // Reset shadow

    // 2. Draw Key Joint Circles
    const keyJointIndices = [
      POSE_LANDMARKS.LEFT_SHOULDER,
      POSE_LANDMARKS.RIGHT_SHOULDER,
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

      // Outer ring
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, 2 * Math.PI);
      ctx.fillStyle = jointColor;
      ctx.fill();

      // Inner core
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, 2 * Math.PI);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }

    // 3. Draw Angle Badges over Knees and Torso
    const leftKnee = landmarks[POSE_LANDMARKS.LEFT_KNEE];
    const rightKnee = landmarks[POSE_LANDMARKS.RIGHT_KNEE];
    const leftHip = landmarks[POSE_LANDMARKS.LEFT_HIP];
    const rightHip = landmarks[POSE_LANDMARKS.RIGHT_HIP];
    const leftShoulder = landmarks[POSE_LANDMARKS.LEFT_SHOULDER];
    const rightShoulder = landmarks[POSE_LANDMARKS.RIGHT_SHOULDER];

    ctx.restore(); // Un-mirror for readable text badges!

    const drawAngleBadge = (
      lm: Landmark,
      label: string,
      angleVal: number,
      targetColor: string
    ) => {
      if (!lm || (lm.visibility ?? 1) < 0.3) return;
      // Calculate screen coordinate respecting mirror mode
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

      // Badge pill background
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.strokeStyle = targetColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY, bgWidth, bgHeight, 11);
      ctx.fill();
      ctx.stroke();

      // Badge text
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, screenX, badgeY + bgHeight / 2);
    };

    // Draw Knee Angle Badge
    const activeKnee = (leftKnee?.visibility ?? 0) >= (rightKnee?.visibility ?? 0) ? leftKnee : rightKnee;
    if (activeKnee) {
      drawAngleBadge(activeKnee, 'Knee', angles.primaryKneeAngle, primaryColor);
    }

    // Draw Torso Lean Angle Badge near mid-shoulder
    if (leftShoulder && rightShoulder) {
      const midShoulder = {
        x: (leftShoulder.x + rightShoulder.x) / 2,
        y: (leftShoulder.y + rightShoulder.y) / 2,
      } as Landmark;
      const leanColor = issues.includes('EXCESSIVE_TORSO_LEAN') ? '#f59e0b' : accentColor;
      drawAngleBadge(midShoulder, 'Lean', angles.torsoLeanAngle, leanColor);
    }

    // 4. Draw Depth Line Target when descending or at bottom
    if (phase === 'descending' || phase === 'bottom') {
      const activeHip = (leftHip?.visibility ?? 0) >= (rightHip?.visibility ?? 0) ? leftHip : rightHip;
      if (activeHip && activeKnee) {
        const hipY = activeHip.y * height;
        const kneeY = activeKnee.y * height;

        ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);

        // Horizontal knee line guide
        ctx.beginPath();
        ctx.moveTo(0, kneeY);
        ctx.lineTo(width, kneeY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Label for depth line
        ctx.font = 'bold 11px sans-serif';
        ctx.fillStyle = '#38bdf8';
        ctx.textAlign = 'left';
        ctx.fillText('TARGET DEPTH LINE', 16, kneeY - 6);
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
