import React, { useEffect, useState } from 'react';
import { Volume2, VolumeX, Flame, Activity, Compass, ShieldAlert, CheckCircle2, ChevronDown, Mic, MicOff } from 'lucide-react';
import { ExerciseId, ExerciseMetadata, FormIssueDetail, MovementPhase, PrimaryMetric } from '../exercises/types';
import { audioService } from '../utils/audio';

interface WorkoutMetricsProps {
  exerciseMetadata: ExerciseMetadata;
  allExercises: ExerciseMetadata[];
  onSelectExercise: (id: ExerciseId) => void;
  repCount: number;
  liveFormScore: number | null;
  phase: MovementPhase;
  activeIssues: FormIssueDetail[];
  primaryMetrics: PrimaryMetric[];
  isMuted: boolean;
  onToggleMute: () => void;
  onOpenThresholds: () => void;
}

export const WorkoutMetrics: React.FC<WorkoutMetricsProps> = ({
  exerciseMetadata,
  allExercises,
  onSelectExercise,
  repCount,
  liveFormScore,
  phase,
  activeIssues,
  primaryMetrics,
  isMuted,
  onToggleMute,
  onOpenThresholds,
}) => {
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(true);

  useEffect(() => {
    const unsubscribe = audioService.subscribeVoice((status) => {
      setVoiceEnabled(status.voiceEnabled);
    });
    return unsubscribe;
  }, []);

  const toggleVoice = () => {
    const newState = audioService.toggleVoice();
    setVoiceEnabled(newState);
    if (newState) {
      audioService.speakGuidance('Voice assistant active.', true, 500);
    }
  };

  const getScoreColor = (score: number | null) => {
    if (score === null) return 'text-slate-400 border-slate-700 bg-slate-900/60';
    if (score >= 85) return 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10';
    if (score >= 70) return 'text-amber-400 border-amber-500/40 bg-amber-500/10';
    return 'text-rose-400 border-rose-500/40 bg-rose-500/10';
  };

  const getScoreRingColor = (score: number | null) => {
    if (score === null) return '#475569';
    if (score >= 85) return '#10b981';
    if (score >= 70) return '#f59e0b';
    return '#f43f5e';
  };

  // Get dynamic phase options based on exercise ID
  const getPhasesForExercise = (id: ExerciseId): { id: string; label: string }[] => {
    switch (id) {
      case 'treePose':
      case 'warrior2':
      case 'downwardDog':
      case 'cobraPose':
      case 'chairPose':
      case 'trianglePose':
        return [
          { id: 'entering pose', label: 'Entering' },
          { id: 'holding pose', label: 'Holding' },
          { id: 'pose held', label: 'Pose Held' },
          { id: 'releasing', label: 'Releasing' },
        ];
      case 'pushup':
        return [
          { id: 'top', label: 'Top Plank' },
          { id: 'descending', label: 'Descending' },
          { id: 'bottom', label: 'Bottom' },
          { id: 'ascending', label: 'Ascending' },
        ];
      case 'bicepCurl':
        return [
          { id: 'arm extended', label: 'Extended' },
          { id: 'curling', label: 'Curling' },
          { id: 'top', label: 'Top Curl' },
          { id: 'lowering', label: 'Lowering' },
        ];
      case 'shoulderPress':
        return [
          { id: 'starting position', label: 'Racked' },
          { id: 'pressing', label: 'Pressing' },
          { id: 'overhead', label: 'Overhead' },
          { id: 'lowering', label: 'Lowering' },
        ];
      case 'lunge':
      case 'squat':
      default:
        return [
          { id: 'standing', label: 'Standing' },
          { id: 'descending', label: 'Descending' },
          { id: 'bottom', label: 'Bottom' },
          { id: 'ascending', label: 'Ascending' },
        ];
    }
  };

  const phaseList = getPhasesForExercise(exerciseMetadata.id);
  const hasWarning = activeIssues.length > 0 && !activeIssues.some((i) => i.id === 'GOOD_FORM');

  return (
    <div className="flex flex-col gap-4 bg-slate-900/90 backdrop-blur-md p-5 rounded-2xl border border-slate-800 shadow-xl text-slate-100">
      {/* Top Bar: Exercise Selector Dropdown & Sound Controls */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 font-bold">
            <Flame className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Active Exercise
            </div>
            <div className="relative inline-block mt-0.5">
              <select
                value={exerciseMetadata.id}
                onChange={(e) => onSelectExercise(e.target.value as ExerciseId)}
                className="appearance-none bg-slate-800 hover:bg-slate-700 text-white font-black text-sm pr-7 pl-2 py-1 rounded-lg border border-slate-700/80 cursor-pointer focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {allExercises.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name} ({ex.category})
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={toggleVoice}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all border cursor-pointer ${
              voiceEnabled
                ? 'bg-sky-950/80 text-sky-300 border-sky-700/80 hover:bg-sky-900'
                : 'bg-slate-800 text-slate-400 border-slate-700 hover:bg-slate-700 hover:text-white'
            }`}
            title={voiceEnabled ? 'Voice Assistant Enabled' : 'Voice Assistant Muted'}
          >
            {voiceEnabled ? <Mic className="w-3.5 h-3.5 text-sky-400 animate-pulse" /> : <MicOff className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">Voice Coach</span>
          </button>
          <button
            onClick={onToggleMute}
            className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors border border-slate-700/60 cursor-pointer"
            title={isMuted ? 'Unmute Master Audio' : 'Mute Master Audio'}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            onClick={onOpenThresholds}
            className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 hover:text-white transition-colors border border-slate-700/60 cursor-pointer"
            title="Configure Thresholds"
          >
            Tuning
          </button>
        </div>
      </div>

      {/* Main Stats Grid: Reps & Form Score */}
      <div className="grid grid-cols-2 gap-4">
        {/* Rep / Hold Counter Card */}
        <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 flex flex-col justify-between relative overflow-hidden group">
          <div className="text-xs font-semibold uppercase text-slate-400 flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-emerald-400" />
            {exerciseMetadata.category === 'Yoga & Balance' ? 'Completed Holds' : 'Rep Counter'}
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-5xl font-black text-white tracking-tight transition-transform duration-200">
              {repCount}
            </span>
            <span className="text-sm font-semibold text-slate-400">
              {exerciseMetadata.category === 'Yoga & Balance' ? 'holds' : 'reps'}
            </span>
          </div>
          <div className="mt-2 text-[11px] text-slate-500">
            {exerciseMetadata.category === 'Yoga & Balance' ? '5s validated pose holds' : 'Validated cycle repetitions'}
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
            <div className="text-4xl font-black tracking-tight">
              {liveFormScore !== null ? liveFormScore : '--'}
            </div>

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
                  strokeDasharray={`${liveFormScore !== null ? liveFormScore : 0}, 100`}
                  strokeLinecap="round"
                  stroke={getScoreRingColor(liveFormScore)}
                  fill="none"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
              </svg>
            </div>
          </div>

          <div className="mt-1 text-[11px] font-medium opacity-90">
            {liveFormScore === null
              ? 'Perform exercise to evaluate score'
              : liveFormScore >= 85
              ? 'Excellent Mechanics'
              : liveFormScore >= 70
              ? 'Satisfactory Execution'
              : 'Correction Needed'}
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
          {phaseList.map((p) => {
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

      {/* Dynamic Primary Metrics Breakdown */}
      <div className="grid grid-cols-3 gap-2">
        {primaryMetrics.map((m) => (
          <div key={m.id} className="bg-slate-950/40 p-2.5 rounded-xl border border-slate-800/80 text-center">
            <div className="text-[10px] font-medium text-slate-400">{m.label}</div>
            <div className="text-lg font-extrabold text-white mt-0.5">
              {m.value}
            </div>
            {m.target && <div className="text-[9px] text-slate-500">Target {m.target}</div>}
          </div>
        ))}
      </div>
    </div>
  );
};
