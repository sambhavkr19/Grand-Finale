import React from 'react';
import { AlertTriangle, CheckCircle2, RotateCcw, ListOrdered, Award, Info, Save } from 'lucide-react';
import { ExerciseRepData, FormIssueDetail } from '../exercises/types';

interface FeedbackPanelProps {
  primaryFeedback: string;
  activeIssues: FormIssueDetail[];
  repHistory: ExerciseRepData[];
  onResetSession: () => void;
  onSaveSession?: () => void;
  exerciseName: string;
  instructions: string[];
  liveFormScore?: number | null;
}

export const FeedbackPanel: React.FC<FeedbackPanelProps> = ({
  primaryFeedback,
  activeIssues,
  repHistory,
  onResetSession,
  onSaveSession,
  exerciseName,
  instructions,
  liveFormScore,
}) => {
  const isEvaluating = liveFormScore !== null && liveFormScore !== undefined;
  const isGoodForm = isEvaluating && (activeIssues.length === 0 || activeIssues.some((i) => i.id === 'GOOD_FORM'));

  const displayIssues = isEvaluating
    ? activeIssues
    : activeIssues.filter((i) => i.id !== 'GOOD_FORM' && i.severity !== 'success');

  return (
    <div className="flex flex-col gap-4 bg-slate-900/90 backdrop-blur-md p-5 rounded-2xl border border-slate-800 shadow-xl text-slate-100">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
        <div className="flex items-center gap-2">
          <Award className="w-5 h-5 text-amber-400" />
          <h2 className="text-sm font-extrabold tracking-wide uppercase text-slate-200">
            Real-Time {exerciseName} Feedback
          </h2>
        </div>
        {repHistory.length > 0 && (
          <div className="flex items-center gap-2">
            {onSaveSession && (
              <button
                onClick={onSaveSession}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors shadow-md shadow-emerald-500/20 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save Set
              </button>
            )}
            <button
              onClick={onResetSession}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 hover:text-white transition-colors border border-slate-700/60 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        )}
      </div>

      {/* Main Real-Time Status Callout */}
      <div
        className={`p-4 rounded-xl border flex items-start gap-3 transition-colors ${
          !isEvaluating
            ? 'bg-sky-950/30 border-sky-500/40 text-sky-200'
            : isGoodForm
            ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-300'
            : 'bg-amber-950/40 border-amber-500/50 text-amber-300'
        }`}
      >
        {!isEvaluating ? (
          <Info className="w-6 h-6 text-sky-400 shrink-0 mt-0.5" />
        ) : isGoodForm ? (
          <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
        ) : (
          <AlertTriangle className="w-6 h-6 text-amber-400 shrink-0 mt-0.5" />
        )}
        <div className="flex-1">
          <div className="text-xs font-bold uppercase tracking-wider opacity-80">
            {!isEvaluating
              ? 'Status: Ready to Start'
              : isGoodForm
              ? 'Status: GOOD FORM'
              : 'Form Warning Detected'}
          </div>
          <div className="text-base font-bold mt-0.5 leading-snug">{primaryFeedback}</div>
        </div>
      </div>

      {/* Detected Issues List */}
      <div className="flex flex-col gap-2">
        <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
          Form Check Checklist
        </div>

        {displayIssues.length === 0 ? (
          <div className="p-3 rounded-xl border border-dashed border-slate-800/80 text-slate-400 text-xs text-center font-medium bg-slate-950/30">
            {!isEvaluating
              ? 'Checklist evaluation active during movement'
              : 'No form issues detected'}
          </div>
        ) : (
          displayIssues.map((issue) => (
            <div
              key={issue.id}
              className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
                issue.severity === 'success'
                  ? 'bg-slate-950/40 border-slate-800 text-emerald-400'
                  : 'bg-amber-950/30 border-amber-500/30 text-amber-200'
              }`}
            >
              <div className="flex items-center gap-2">
                {issue.severity === 'success' ? (
                  <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                ) : (
                  <span className="w-2 h-2 rounded-full bg-amber-400"></span>
                )}
                <span className="font-bold">{issue.title}:</span>
              </div>
              <span className="text-slate-300 font-medium">{issue.message}</span>
            </div>
          ))
        )}
      </div>

      {/* Quick Exercise Guide */}
      <div className="p-3.5 bg-slate-950/40 rounded-xl border border-slate-800 text-xs">
        <div className="flex items-center gap-1.5 font-bold text-sky-400 mb-2">
          <Info className="w-4 h-4" />
          <span>Execution Technique</span>
        </div>
        <ul className="list-disc list-inside space-y-1 text-slate-400 leading-relaxed">
          {instructions.map((inst, idx) => (
            <li key={idx}>{inst}</li>
          ))}
        </ul>
      </div>

      {/* Rep History Table */}
      <div className="mt-1 flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-400 uppercase tracking-wider">
          <span className="flex items-center gap-1.5">
            <ListOrdered className="w-3.5 h-3.5 text-sky-400" />
            Completed Reps Log
          </span>
          <span className="text-[11px] text-slate-500">
            {repHistory.length} total
          </span>
        </div>

        {repHistory.length === 0 ? (
          <div className="p-5 text-center text-xs text-slate-500 bg-slate-950/40 rounded-xl border border-slate-800/80">
            No completed {exerciseName.toLowerCase()} reps yet. Perform complete repetitions to log form history.
          </div>
        ) : (
          <div className="max-h-48 overflow-y-auto flex flex-col gap-1.5 pr-1">
            {repHistory.slice().reverse().map((rep) => {
              const isRepGood = rep.totalScore >= 80;
              const summaryText = Object.entries(rep.metricsSummary || {})
                .map(([k, v]) => `${k}: ${v}`)
                .join(' | ');

              return (
                <div
                  key={rep.repNumber}
                  className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80 text-xs flex items-center justify-between"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-lg bg-slate-800 text-slate-200 font-extrabold flex items-center justify-center text-[11px]">
                      #{rep.repNumber}
                    </span>
                    <div>
                      <div className="font-bold text-white">
                        {summaryText || `Completed Rep ${rep.repNumber}`}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {rep.issues.includes('GOOD_FORM') ? 'Good form' : rep.issues.join(', ')}
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <span
                      className={`font-black text-sm ${
                        isRepGood ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {rep.totalScore}
                    </span>
                    <span className="text-[10px] text-slate-500 block">/100</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
