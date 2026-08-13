import React, { useState, useEffect } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  Dna,
  Calendar,
  TrendingUp,
  Activity,
  Award,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  Save,
  CheckCircle2,
  Trash2,
  Sliders,
  ChevronRight,
  ChevronDown,
} from 'lucide-react';
import { ALL_EXERCISES } from '../exercises/exerciseRegistry';
import { ExerciseId, ExerciseRepData } from '../exercises/types';
import { sessionStorage, StoredSession } from '../utils/sessionStorage';

interface PersonalMovementDNAProps {
  currentExerciseId: ExerciseId;
  currentExerciseName: string;
  currentRepHistory: ExerciseRepData[];
  onResetCurrentSession: () => void;
}

export const PersonalMovementDNA: React.FC<PersonalMovementDNAProps> = ({
  currentExerciseId,
  currentExerciseName,
  currentRepHistory,
  onResetCurrentSession,
}) => {
  const [sessions, setSessions] = useState<StoredSession[]>([]);
  const [timeRange, setTimeRange] = useState<'7d' | '30d' | 'all'>('all');
  const [exerciseFilter, setExerciseFilter] = useState<'all' | ExerciseId>('all');
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);

  // Load sessions from localStorage on mount and when updated
  const loadSessionsFromStorage = () => {
    const loaded = sessionStorage.getSessions();
    setSessions(loaded);
  };

  useEffect(() => {
    loadSessionsFromStorage();
  }, []);

  // Handle saving the current session
  const handleSaveCurrentSession = () => {
    if (currentRepHistory.length === 0) return;

    const saved = sessionStorage.saveSession(
      currentExerciseId,
      currentExerciseName,
      currentRepHistory
    );

    if (saved) {
      loadSessionsFromStorage();
      setSelectedDateKey(saved.dateStr);
      setSaveSuccessMsg(`Saved session with ${saved.totalReps} reps!`);
      setTimeout(() => setSaveSuccessMsg(null), 3500);
      onResetCurrentSession();
    }
  };

  const handleClearHistory = () => {
    if (window.confirm('Are you sure you want to clear all recorded workout history?')) {
      sessionStorage.clearSessions();
      setSessions([]);
      setSelectedDateKey(null);
    }
  };

  // Filtered Sessions
  const filteredSessions = sessionStorage.filterSessions(sessions, timeRange, exerciseFilter);

  // Grouped by Date for Day-By-Day Charts
  const dailyData = sessionStorage.aggregateByDate(filteredSessions);

  // Currently selected date record or default to the most recent date
  const activeDateData =
    dailyData.find((d) => d.dateStr === selectedDateKey) ||
    (dailyData.length > 0 ? dailyData[dailyData.length - 1] : null);

  // Form Improvement Insight Calculation
  const improvementInsight = sessionStorage.calculateImprovementPct(filteredSessions);

  // Calculate DNA summary metrics across filtered sessions
  const totalRecordedReps = filteredSessions.reduce((sum, s) => sum + s.totalReps, 0);
  const avgOverallForm =
    filteredSessions.length > 0
      ? Math.round(
          filteredSessions.reduce((sum, s) => sum + s.formScore, 0) / filteredSessions.length
        )
      : 0;
  const avgOverallConsistency =
    filteredSessions.length > 0
      ? Math.round(
          filteredSessions.reduce((sum, s) => sum + s.consistencyPct, 0) /
            filteredSessions.length
        )
      : 0;

  return (
    <div className="flex flex-col gap-6 bg-slate-900/90 backdrop-blur-md p-5 sm:p-6 rounded-2xl border border-slate-800 shadow-2xl text-slate-100">
      {/* Top Banner Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-gradient-to-tr from-sky-500 to-indigo-500 text-slate-950 shadow-md">
              <Dna className="w-5 h-5 font-bold" />
            </div>
            <div>
              <h2 className="text-base font-black tracking-wide uppercase text-white flex items-center gap-2">
                Personal Movement DNA
              </h2>
              <p className="text-xs text-slate-400">
                Biomechanical Form Profile &amp; Day-By-Day Personal Progress Journey
              </p>
            </div>
          </div>
        </div>

        {/* Current Active Session Save Action */}
        <div className="flex items-center gap-2">
          {currentRepHistory.length > 0 ? (
            <button
              onClick={handleSaveCurrentSession}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition-all shadow-lg shadow-emerald-500/20 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Save Session ({currentRepHistory.length} Reps)</span>
            </button>
          ) : (
            <div className="text-xs text-slate-500 italic bg-slate-950/40 px-3 py-1.5 rounded-xl border border-slate-800/80">
              Perform reps to record current set
            </div>
          )}

          {sessions.length > 0 && (
            <button
              onClick={handleClearHistory}
              className="p-2 rounded-xl bg-slate-800 hover:bg-red-950 hover:text-red-400 text-slate-400 transition-colors border border-slate-700/60 cursor-pointer"
              title="Clear Workout History"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {saveSuccessMsg && (
        <div className="p-3 bg-emerald-950/60 border border-emerald-500/50 rounded-xl text-emerald-300 text-xs font-bold flex items-center gap-2 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{saveSuccessMsg}</span>
        </div>
      )}

      {/* Movement DNA Profile Overview Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800">
          <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Total Sessions
          </div>
          <div className="text-xl font-black text-white mt-1">
            {filteredSessions.length}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            {totalRecordedReps} reps recorded
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800">
          <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Avg Form Score
          </div>
          <div className="text-xl font-black text-emerald-400 mt-1">
            {filteredSessions.length > 0 ? `${avgOverallForm}` : '--'}
            <span className="text-xs font-normal text-slate-500">/100</span>
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">Overall Biomechanical Form</div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800">
          <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Consistency Index
          </div>
          <div className="text-xl font-black text-sky-400 mt-1">
            {filteredSessions.length > 0 ? `${avgOverallConsistency}%` : '--'}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">Form Stability Index</div>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800">
          <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Filter Scope
          </div>
          <div className="text-sm font-extrabold text-amber-400 mt-1 truncate">
            {exerciseFilter === 'all'
              ? 'All Exercises'
              : ALL_EXERCISES.find((e) => e.id === exerciseFilter)?.name || exerciseFilter}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5 uppercase">
            Range: {timeRange}
          </div>
        </div>
      </div>

      {/* SECTION: DAY-BY-DAY PERSONAL PROGRESS */}
      <div className="pt-2 border-t border-slate-800/80 flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-200 uppercase tracking-wider flex items-center gap-2">
              <Calendar className="w-4 h-4 text-sky-400" />
              Day-By-Day Personal Progress
            </h3>
            <p className="text-xs text-slate-400">
              Track real session performance, consistency trends, and joint angle dev over time.
            </p>
          </div>

          {/* Interactive Filters: Time Range & Exercise Filter */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Time Range Filter */}
            <div className="flex items-center p-1 bg-slate-950 rounded-xl border border-slate-800 text-xs font-semibold">
              <button
                onClick={() => setTimeRange('7d')}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  timeRange === '7d'
                    ? 'bg-sky-500 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                7 Days
              </button>
              <button
                onClick={() => setTimeRange('30d')}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  timeRange === '30d'
                    ? 'bg-sky-500 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                30 Days
              </button>
              <button
                onClick={() => setTimeRange('all')}
                className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                  timeRange === 'all'
                    ? 'bg-sky-500 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                All Time
              </button>
            </div>

            {/* Exercise Dropdown Filter */}
            <div className="relative">
              <select
                value={exerciseFilter}
                onChange={(e) => setExerciseFilter(e.target.value as any)}
                className="bg-slate-950 border border-slate-800 text-slate-200 text-xs font-bold py-1.5 px-3 rounded-xl focus:outline-none focus:border-sky-500 cursor-pointer"
              >
                <option value="all">All Exercises</option>
                {ALL_EXERCISES.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Small Calculated Form Improvement Insight Callout */}
        {improvementInsight && (
          <div className="p-3.5 bg-gradient-to-r from-emerald-950/50 via-slate-950/80 to-sky-950/50 border border-emerald-500/40 rounded-xl flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-400 shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div className="text-xs">
              <span className="font-extrabold text-emerald-300 block mb-0.5">
                Personal Progress Insight
              </span>
              <span className="text-slate-200">{improvementInsight.text}</span>
            </div>
          </div>
        )}

        {/* Empty State when insufficient history exists */}
        {dailyData.length === 0 ? (
          <div className="p-8 text-center bg-slate-950/50 rounded-2xl border border-dashed border-slate-800/90 flex flex-col items-center justify-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-500">
              <Activity className="w-6 h-6" />
            </div>
            <div className="max-w-md">
              <h4 className="text-sm font-extrabold text-slate-300">
                Complete more sessions to unlock your progress journey.
              </h4>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Perform repetitions using the AI Posture Coach and click "Save Session" to track your real day-by-day form score improvement and joint consistency.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {/* Main Chart 1: MY FORM JOURNEY */}
            <div className="p-4 bg-slate-950/70 rounded-2xl border border-slate-800">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    MY FORM JOURNEY
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    Form Score trajectory (0–100) across recorded dates
                  </p>
                </div>
                <div className="text-[10px] text-slate-500 uppercase font-bold">
                  {dailyData.length} active date point{dailyData.length > 1 ? 's' : ''}
                </div>
              </div>

              <div className="w-full h-56 sm:h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={dailyData}
                    onClick={(e: any) => {
                      if (e && e.activePayload && e.activePayload[0]) {
                        setSelectedDateKey(e.activePayload[0].payload.dateStr);
                      }
                    }}
                  >
                    <defs>
                      <linearGradient id="formScoreGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis
                      dataKey="dateStr"
                      stroke="#64748b"
                      fontSize={11}
                      tickMargin={8}
                    />
                    <YAxis
                      domain={[0, 100]}
                      stroke="#64748b"
                      fontSize={11}
                      unit="%"
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const data = payload[0].payload;
                          return (
                            <div className="p-3 bg-slate-900 border border-slate-700 rounded-xl shadow-xl text-xs space-y-1">
                              <div className="font-bold text-white border-b border-slate-800 pb-1">
                                {data.displayDate}
                              </div>
                              <div className="text-emerald-400 font-extrabold">
                                Form Score: {data.formScore}/100
                              </div>
                              <div className="text-slate-300">
                                Total Reps: {data.totalReps} ({data.correctRepsPct}% correct)
                              </div>
                              <div className="text-sky-300">
                                Consistency: {data.consistencyPct}%
                              </div>
                              <div className="text-amber-300">
                                Joint Dev: {data.avgJointDeviation}°
                              </div>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="formScore"
                      stroke="#10b981"
                      strokeWidth={3}
                      fillOpacity={1}
                      fill="url(#formScoreGrad)"
                      activeDot={{ r: 7, fill: '#10b981', stroke: '#ffffff', strokeWidth: 2 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Second Chart: PERSONAL CONSISTENCY */}
            <div className="p-4 bg-slate-950/70 rounded-2xl border border-slate-800">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5" />
                    PERSONAL CONSISTENCY
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    Form stability &amp; repeatability (Date → Consistency %)
                  </p>
                </div>
              </div>

              <div className="w-full h-44 sm:h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={dailyData}
                    onClick={(e: any) => {
                      if (e && e.activePayload && e.activePayload[0]) {
                        setSelectedDateKey(e.activePayload[0].payload.dateStr);
                      }
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis
                      dataKey="dateStr"
                      stroke="#64748b"
                      fontSize={11}
                      tickMargin={8}
                    />
                    <YAxis
                      domain={[0, 100]}
                      stroke="#64748b"
                      fontSize={11}
                      unit="%"
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const data = payload[0].payload;
                          return (
                            <div className="p-2.5 bg-slate-900 border border-slate-700 rounded-xl shadow-xl text-xs space-y-1">
                              <div className="font-bold text-white">{data.displayDate}</div>
                              <div className="text-sky-400 font-bold">
                                Consistency: {data.consistencyPct}%
                              </div>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="consistencyPct"
                      stroke="#38bdf8"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#38bdf8' }}
                      activeDot={{ r: 6, fill: '#38bdf8', stroke: '#ffffff' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Selected Date Detail Cards */}
            {activeDateData && (
              <div className="p-5 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 rounded-2xl border border-sky-500/30 shadow-xl space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-sky-400 animate-pulse"></span>
                    <h4 className="text-sm font-extrabold text-white">
                      Selected Session Date: {activeDateData.displayDate}
                    </h4>
                  </div>
                  <span className="text-xs text-slate-400">
                    {activeDateData.sessionCount} recorded workout session{activeDateData.sessionCount > 1 ? 's' : ''}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {/* Total Reps */}
                  <div className="p-3 bg-slate-900/80 rounded-xl border border-slate-800">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">
                      Total Reps
                    </div>
                    <div className="text-lg font-black text-white mt-0.5">
                      {activeDateData.totalReps}
                    </div>
                  </div>

                  {/* Form Score */}
                  <div className="p-3 bg-slate-900/80 rounded-xl border border-slate-800">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">
                      Form Score
                    </div>
                    <div className="text-lg font-black text-emerald-400 mt-0.5">
                      {activeDateData.formScore}/100
                    </div>
                  </div>

                  {/* Correct Reps */}
                  <div className="p-3 bg-slate-900/80 rounded-xl border border-slate-800">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">
                      Correct Reps
                    </div>
                    <div className="text-lg font-black text-sky-400 mt-0.5">
                      {activeDateData.correctRepsCount}{' '}
                      <span className="text-xs font-bold text-slate-400">
                        ({activeDateData.correctRepsPct}%)
                      </span>
                    </div>
                  </div>

                  {/* Biggest Mistake */}
                  <div className="p-3 bg-slate-900/80 rounded-xl border border-slate-800 col-span-2 sm:col-span-1">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">
                      Biggest Mistake
                    </div>
                    <div className="text-xs font-bold text-amber-300 mt-1 truncate">
                      {activeDateData.biggestMistake}
                    </div>
                  </div>

                  {/* Personal Deviation */}
                  <div className="p-3 bg-slate-900/80 rounded-xl border border-slate-800 col-span-2 sm:col-span-1">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">
                      Personal Deviation
                    </div>
                    <div className="text-lg font-black text-indigo-300 mt-0.5">
                      {activeDateData.avgJointDeviation}°
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
