import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Flame, Plus, Scale, X } from 'lucide-react';
import {
  addDays,
  calculateBMI,
  calculateStreak,
  toLocalDateString,
} from '../core/metabolism/engine';
import { getBmiCategoryLabel, getWeekdayLabels, useI18n } from '../core/i18n';
import { useAppStore } from '../store/useAppStore';
import { BmiScaleBar } from '../components/common/ProgressRing';
import { DecimalInput } from '../components/common/DecimalInput';

type WeightRange = '90d' | '6m' | '1y' | 'all';

interface ProgressPageProps {
  onOpenStreakHeatmap: () => void;
}

export const ProgressPage: React.FC<ProgressPageProps> = ({ onOpenStreakHeatmap }) => {
  const { profile, goals, meals, weights, logWeight } = useAppStore();
  const { locale, tr } = useI18n();

  const [range, setRange] = useState<WeightRange>('90d');
  const [weekOffset, setWeekOffset] = useState(0);
  const [showWeightModal, setShowWeightModal] = useState(false);
  const [weightInput, setWeightInput] = useState(profile?.currentWeightKg ?? 70);
  const [weightDate, setWeightDate] = useState(toLocalDateString());

  const streak = useMemo(() => calculateStreak(meals), [meals]);
  const weekdayLabels = useMemo(() => getWeekdayLabels(locale), [locale]);

  const filteredWeights = useMemo(() => {
    if (range === 'all') return weights;
    const daysMap: Record<Exclude<WeightRange, 'all'>, number> = {
      '90d': 90,
      '6m': 180,
      '1y': 365,
    };
    const cutoff = addDays(toLocalDateString(), -daysMap[range]);
    return weights.filter((w) => w.logDate >= cutoff);
  }, [weights, range]);

  const weeklyCaloriesData = useMemo(() => {
    const today = toLocalDateString();
    const anchor = addDays(today, weekOffset * 7);
    const [y, m, d] = anchor.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const sundayOffset = -dt.getDay();

    return Array.from({ length: 7 }, (_, i) => {
      const dateStr = addDays(anchor, sundayOffset + i);
      const dayMeals = meals.filter((ml) => ml.logDate === dateStr && ml.status === 'completed');
      const pKcal = Math.round(dayMeals.reduce((s, ml) => s + ml.totalProteinG * 4, 0));
      const cKcal = Math.round(dayMeals.reduce((s, ml) => s + ml.totalCarbsG * 4, 0));
      const fKcal = Math.round(dayMeals.reduce((s, ml) => s + ml.totalFatG * 9, 0));
      const total = Math.round(dayMeals.reduce((s, ml) => s + ml.totalCalories, 0));
      return {
        day: weekdayLabels[i],
        dateStr,
        protein: pKcal,
        carbs: cKcal,
        fat: fKcal,
        total,
      };
    });
  }, [meals, weekOffset, weekdayLabels]);

  if (!profile || !goals) return null;

  const bmi = calculateBMI(profile.currentWeightKg, profile.heightCm);
  const bmiLabel = getBmiCategoryLabel(bmi.category, locale);
  const totalDelta = Math.abs(profile.startingWeightKg - profile.targetWeightKg);
  const achievedDelta =
    profile.goalType === 'lose'
      ? Math.max(0, profile.startingWeightKg - profile.currentWeightKg)
      : profile.goalType === 'gain'
        ? Math.max(0, profile.currentWeightKg - profile.startingWeightKg)
        : 0;
  const goalPct =
    totalDelta > 0.1 ? Math.min(100, Math.round((achievedDelta / totalDelta) * 100)) : 100;

  const loggedDaysInWeek = weeklyCaloriesData.filter((d) => d.total > 0);
  const avgWeeklyKcal =
    loggedDaysInWeek.length > 0
      ? Math.round(loggedDaysInWeek.reduce((s, d) => s + d.total, 0) / loggedDaysInWeek.length)
      : 0;

  const handleSaveWeight = async (e: React.FormEvent) => {
    e.preventDefault();
    await logWeight(Number(weightInput) || profile.currentWeightKg, weightDate);
    setShowWeightModal(false);
  };

  return (
    <div className="space-y-6 pb-20 sm:pb-10">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">
          {tr('Progreso y Analíticas', 'Progress & Analytics')}
        </h1>
        <p className="text-sm text-[#6B6B76] dark:text-zinc-400">
          {tr(
            'Evolución de peso, adherencia calórica semanal e índice de masa corporal.',
            'Weight trends, weekly calorie adherence, and body mass index.',
          )}
        </p>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div className="rounded-card bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-[#6B6B76]">
              {tr('Peso actual', 'Current weight')}
            </span>
            <div className="text-3xl font-extrabold tabular-nums">
              {profile.currentWeightKg.toFixed(1)} <span className="text-base font-semibold">kg</span>
            </div>
            <div className="text-xs text-[#6B6B76]">
              {tr('Meta:', 'Goal:')}{' '}
              <strong className="tabular-nums">{profile.targetWeightKg.toFixed(1)} kg</strong>
            </div>
          </div>
          <button
            onClick={() => {
              setWeightInput(profile.currentWeightKg);
              setWeightDate(toLocalDateString());
              setShowWeightModal(true);
            }}
            className="px-4 py-2.5 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 shrink-0"
          >
            <Plus className="h-3.5 w-3.5" /> {tr('Registrar peso', 'Log weight')}
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenStreakHeatmap}
          className="text-left rounded-card bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 hover:border-[#131014]/25 dark:hover:border-white/25 transition p-5 flex items-center justify-between gap-4 cursor-pointer"
        >
          <div className="space-y-1">
            <span className="text-xs font-semibold text-[#6B6B76]">
              {tr('Racha diaria', 'Daily streak')}
            </span>
            <div className="text-3xl font-extrabold tabular-nums flex items-center gap-2">
              <Flame className="h-7 w-7 text-[#E89B48]" fill="currentColor" />
              <span>
                {streak} {streak === 1 ? tr('día', 'day') : tr('días', 'days')}
              </span>
            </div>
            <div className="text-xs text-[#6B6B76]">
              {tr(
                'Toca para ver tu mapa anual de constancia',
                'Tap to view your yearly consistency heatmap',
              )}
            </div>
          </div>
          <div className="h-12 w-12 rounded-2xl bg-amber-500/10 text-[#E89B48] flex items-center justify-center shrink-0">
            <Scale className="h-5 w-5" />
          </div>
        </button>
      </div>

      <section className="rounded-card bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-bold text-base">{tr('Evolución de Peso', 'Weight Progress')}</h2>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                {tr(`${goalPct}% de la meta`, `${goalPct}% of goal`)}
              </span>
            </div>
            <p className="text-xs text-[#6B6B76] mt-0.5">
              {tr('Inicio:', 'Start:')} {profile.startingWeightKg} kg → {tr('Objetivo:', 'Goal:')}{' '}
              {profile.targetWeightKg} kg
            </p>
          </div>

          <div className="inline-flex p-1 rounded-full bg-[#F7F7F9] dark:bg-white/5 text-xs">
            {(
              [
                ['90d', '90D'],
                ['6m', '6M'],
                ['1y', tr('1A', '1Y')],
                ['all', tr('Todo', 'All')],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                onClick={() => setRange(val)}
                className={`px-3 py-1 rounded-full font-semibold transition ${
                  range === val
                    ? 'bg-[#131014] text-white dark:bg-white dark:text-[#131014]'
                    : 'text-[#6B6B76]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={filteredWeights} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(107,107,118,0.14)" />
              <XAxis dataKey="logDate" tick={{ fontSize: 11, fill: '#6B6B76' }} />
              <YAxis
                domain={['dataMin - 2', 'dataMax + 2']}
                tick={{ fontSize: 11, fill: '#6B6B76' }}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: 14,
                  border: '1px solid rgba(0,0,0,0.08)',
                  fontSize: 12,
                }}
              />
              <ReferenceLine
                y={profile.targetWeightKg}
                stroke="#2ECC71"
                strokeDasharray="5 5"
                label={{
                  value: tr('Meta', 'Goal'),
                  position: 'insideTopRight',
                  fontSize: 11,
                  fill: '#2ECC71',
                }}
              />
              <Line
                type="monotone"
                dataKey="weightKg"
                name={tr('Peso (kg)', 'Weight (kg)')}
                stroke="#131014"
                strokeWidth={3}
                dot={{ r: 4 }}
                activeDot={{ r: 6 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="rounded-card bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="font-bold text-base">
              {tr('Calorías Semanales por Macro', 'Weekly Calories by Macro')}
            </h2>
            <p className="text-xs text-[#6B6B76] mt-0.5">
              {tr('Promedio diario:', 'Daily average:')}{' '}
              <strong className="tabular-nums text-[#131014] dark:text-white">
                {avgWeeklyKcal.toLocaleString()} kcal
              </strong>{' '}
              ({tr('meta:', 'goal:')} {goals.caloriesTarget.toLocaleString()} kcal)
            </p>
          </div>
          <div className="inline-flex p-1 rounded-full bg-[#F7F7F9] dark:bg-white/5 text-xs">
            {(
              [
                [0, tr('Esta sem.', 'This wk')],
                [-1, tr('Pasada', 'Last wk')],
                [-2, tr('Hace 2', '2w ago')],
              ] as const
            ).map(([offset, label]) => (
              <button
                key={offset}
                onClick={() => setWeekOffset(offset)}
                className={`px-3 py-1 rounded-full font-semibold transition ${
                  weekOffset === offset
                    ? 'bg-[#131014] text-white dark:bg-white dark:text-[#131014]'
                    : 'text-[#6B6B76]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weeklyCaloriesData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(107,107,118,0.14)" />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#6B6B76' }} />
              <YAxis tick={{ fontSize: 11, fill: '#6B6B76' }} />
              <Tooltip
                contentStyle={{
                  borderRadius: 14,
                  border: '1px solid rgba(0,0,0,0.08)',
                  fontSize: 12,
                }}
              />
              <ReferenceLine y={goals.caloriesTarget} stroke="#6B6B76" strokeDasharray="4 4" />
              <Bar dataKey="protein" name={tr('Proteína', 'Protein')} stackId="a" fill="#E85D5D" radius={[0, 0, 4, 4]} />
              <Bar dataKey="carbs" name={tr('Carbos', 'Carbs')} stackId="a" fill="#E89B48" />
              <Bar dataKey="fat" name={tr('Grasas', 'Fat')} stackId="a" fill="#4A90E2" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="rounded-card bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 className="font-bold text-base">{tr('Tu IMC (BMI)', 'Your BMI')}</h2>
            <p className="text-xs text-[#6B6B76]">
              {tr(
                `Calculado con ${profile.currentWeightKg.toFixed(1)} kg y ${profile.heightCm} cm`,
                `Calculated from ${profile.currentWeightKg.toFixed(1)} kg and ${profile.heightCm} cm`,
              )}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="text-3xl font-extrabold tabular-nums">{bmi.value}</span>
            <span
              className={`text-xs font-bold px-3 py-1 rounded-full ${
                bmi.category === 'healthy'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                  : bmi.category === 'underweight'
                    ? 'bg-sky-500/15 text-sky-700 dark:text-sky-400'
                    : bmi.category === 'overweight'
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'bg-red-500/15 text-[#E85D5D]'
              }`}
            >
              {bmiLabel}
            </span>
          </div>
        </div>
        <BmiScaleBar bmi={bmi.value} />
      </section>

      {showWeightModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSaveWeight}
            className="w-full max-w-sm bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 rounded-[24px] p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-lg">{tr('Registrar peso', 'Log weight')}</h3>
              <button
                type="button"
                onClick={() => setShowWeightModal(false)}
                className="h-8 w-8 rounded-full bg-[#F7F7F9] dark:bg-white/10 flex items-center justify-center"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#6B6B76]">
                {tr('Peso (kg)', 'Weight (kg)')}
              </span>
              <DecimalInput
                min={25}
                max={350}
                allowDecimal={true}
                autoFocus
                value={weightInput}
                onChangeValue={(v) => setWeightInput(v)}
                className="w-full px-4 py-3 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 text-xl font-extrabold tabular-nums"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#6B6B76]">{tr('Fecha', 'Date')}</span>
              <input
                type="date"
                required
                value={weightDate}
                onChange={(e) => setWeightDate(e.target.value)}
                className="w-full px-4 py-2.5 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 text-sm font-semibold"
              />
            </label>
            <button
              type="submit"
              className="w-full py-3.5 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] font-semibold text-sm"
            >
              {tr('Guardar registro', 'Save entry')}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
