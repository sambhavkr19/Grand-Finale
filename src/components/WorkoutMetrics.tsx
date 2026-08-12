import React from 'react';
import { Volume2, VolumeX, Flame, Activity, Compass, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { JointAngles, MovementPhase, SquatIssue } from '../exercises/types';

interface WorkoutMetricsProps {
  repCount: number;
  liveFormScore: number;
  phase: MovementPhase;
  angles: JointAngles;
  issues: SquatIssue[];
  isMuted: boolean;
  onToggleMute: () => void;
  onOpenThresholds: () => void;
}

export const WorkoutMetrics: React.FC<WorkoutMetricsProps> = ({
  repCount,
  liveFormScore,
  phase,
  angles,
  issues,
  isMuted,
  onToggleMute,
  onOpenThresholds,
}) => {
  const getScoreColor = (score: number) => {
    if (score >= 85) return 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10';
    if (score >= 70) return 'text-amber-400 border-amber-500/40 bg-amber-500/10';
    return 'text-rose-400 border-rose-500/40 bg-rose-500/10';
  };

  const getScoreRingColor = (score: number) => {
    if (score >= 85) return '#10b981';
    if (score >= 70) return '#f59e0b';
    return '#f43f5e';
  };

  const phases: { id: MovementPhase; label: string }[] = [
    { id: 'standing', label: 'Standing' },
    { id: 'descending', label: 'Descending' },
    { id: 'bottom', label: 'Bottom' },
    { id: 'ascending', label: 'Ascending' },
  ];

  const hasWarning = issues.length > 0 && !issues.includes('GOOD_FORM');

  return (
    <div className="flex flex-col gap-4 bg-slate-900/90 backdrop-blur-md p-5 rounded-2xl border border-slate-800 shadow-xl text-slate-100">
      {/* Top Bar: Exercise Name & Controls */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 font-bold">
            <Flame className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Active Exercise
            </div>
            <div className="text-base font-extrabold tracking-wide text-white">SQUAT</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onToggleMute}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors border border-slate-700/60"
            title={isMuted ? 'Unmute Audio' : 'Mute Audio'}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            onClick={onOpenThresholds}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 hover:text-white transition-colors border border-slate-700/60"
            title="Configure Thresholds"
          >
            Thresholds
          </button>
        </div>
      </div>

      {/* Main Stats Grid: Reps & Form Score */}
      <div className="grid grid-cols-2 gap-4">
        {/* Rep Counter Card */}
        <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 flex flex-col justify-between relative overflow-hidden group">
          <div className="text-xs font-semibold uppercase text-slate-400 flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-emerald-400" />
            Rep Counter
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-5xl font-black text-white tracking-tight transition-transform duration-200">
              {repCount}
            </span>
            <span className="text-sm font-semibold text-slate-400">reps</span>
          </div>
          <div className="mt-2 text-[11px] text-slate-500">
            Valid: standing → bottom → standing
          </div>
        </div>

        {/* Form Score Gauge Card */}
        <div className={`p-4 rounded-xl border flex flex-col justify-between ${getScoreColor(liveFormScore)}`}>
          <div className="text-xs font-semibold uppercase flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              {hasWarning ? (
                <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              )}
              Form Score
            </span>
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-900/60">
              / 100
            </span>
          </div>

          <div className="mt-1 flex items-center justify-between">
            <div className="text-4xl font-black tracking-tight">{liveFormScore}</div>

            {/* Circular score meter representation */}
            <div className="relative w-12 h-12 flex items-center justify-center">
              <svg className="w-12 h-12 transform -rotate-90" viewBox="0 0 36 36">
                <path
                  className="text-slate-800"
                  strokeWidth="3.5"
                  stroke="currentColor"
                  fill="none"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
                <path
                  strokeWidth="3.5"
                  strokeDasharray={`${liveFormScore}, 100`}
                  strokeLinecap="round"
                  stroke={getScoreRingColor(liveFormScore)}
                  fill="none"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
              </svg>
            </div>
          </div>

          <div className="mt-1 text-[11px] font-medium opacity-90">
            {liveFormScore >= 85 ? 'Excellent Mechanics' : liveFormScore >= 70 ? 'Satisfactory Depth' : 'Correction Needed'}
          </div>
        </div>
      </div>

      {/* Movement Phase Tracker */}
      <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800">
        <div className="text-xs font-semibold uppercase text-slate-400 mb-2 flex items-center gap-1.5">
          <Compass className="w-3.5 h-3.5 text-sky-400" />
          Movement Phase
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {phases.map((p) => {
            const isActive = phase === p.id;
            return (
              <div
                key={p.id}
                className={`py-1.5 px-1 text-center rounded-lg text-[11px] font-bold transition-all ${
                  isActive
                    ? 'bg-sky-500 text-slate-950 shadow-md shadow-sky-500/20 scale-[1.02]'
                    : 'bg-slate-900/80 text-slate-500 border border-slate-800/80'
                }`}
              >
                {p.label}
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Joint Angles Gauge Breakdown */}
      <div className="grid grid-cols-3 gap-2">
        <div className="bg-slate-950/40 p-2.5 rounded-xl border border-slate-800/80 text-center">
          <div className="text-[10px] font-medium text-slate-400">Knee Angle</div>
          <div className="text-lg font-extrabold text-white mt-0.5">
            {angles.primaryKneeAngle}°
          </div>
          <div className="text-[9px] text-slate-500">Target ≤ 95°</div>
        </div>

        <div className="bg-slate-950/40 p-2.5 rounded-xl border border-slate-800/80 text-center">
          <div className="text-[10px] font-medium text-slate-400">Torso Lean</div>
          <div className="text-lg font-extrabold text-white mt-0.5">
            {angles.torsoLeanAngle}°
          </div>
          <div className="text-[9px] text-slate-500">Max ≤ 42°</div>
        </div>

        <div className="bg-slate-950/40 p-2.5 rounded-xl border border-slate-800/80 text-center">
          <div className="text-[10px] font-medium text-slate-400">Knee Align</div>
          <div className="text-lg font-extrabold text-white mt-0.5">
            {angles.kneeValgusScore}
          </div>
          <div className="text-[9px] text-slate-500">Target ≥ 70</div>
        </div>
      </div>
    </div>
  );
};
