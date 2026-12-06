import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Dumbbell,
  Flame,
  Minus,
  Plus,
  Sparkles,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import {
  addDays,
  calculateStreak,
  computeDailySummary,
  toLocalDateString,
} from '../core/metabolism/engine';
import { isQuotaErrorMessage, PROVIDER_PRESETS } from '../core/ai';
import { formatLocalizedDate, getWeekdayLabels, useI18n } from '../core/i18n';
import { platformBridge } from '../core/platform/webLocalStorage';
import { useAppStore } from '../store/useAppStore';
import { HealthScoreBar, ProgressRing } from '../components/common/ProgressRing';
import { OpenCalMascot } from '../components/coach/OpenCalMascot';

interface DashboardPageProps {
  onOpenCapture: () => void;
  onSelectMeal: (mealId: string) => void;
  onOpenExerciseModal: () => void;
  onOpenSettings: () => void;
  onOpenStreakHeatmap: () => void;
  onOpenCoach: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  onOpenCapture,
  onSelectMeal,
  onOpenExerciseModal,
  onOpenSettings,
  onOpenStreakHeatmap,
  onOpenCoach,
}) => {
  const {
    selectedDate,
    setSelectedDate,
    goals,
    meals,
    analysisProgress,
    exercises,
    waterLogs,
    addWater,
    cancelMealAnalysis,
    deleteMeal,
    deleteExercise,
    getActiveProvider,
    updateProviderSettings,
  } = useAppStore();
  const { locale, tr } = useI18n();

  const [showConsumedMode, setShowConsumedMode] = useState(false);
  const [summarySlide, setSummarySlide] = useState<0 | 1>(0);

  const { config, apiKey } = getActiveProvider();
  const isKeyConfigured = Boolean(apiKey.trim()) || config.provider === 'openai_compatible';
  const weekdayLabels = useMemo(() => getWeekdayLabels(locale), [locale]);

  // Sunday-start week containing selectedDate.
  const weekDays = useMemo(() => {
    const [y, m, d] = selectedDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const sundayOffset = -dt.getDay();
    return Array.from({ length: 7 }, (_, i) => {
      const dateStr = addDays(selectedDate, sundayOffset + i);
      const dayNum = Number(dateStr.split('-')[2]);
      const hasLogs = meals.some((meal) => meal.logDate === dateStr && meal.status === 'completed');
      return { dateStr, dayNum, weekday: weekdayLabels[i], hasLogs };
    });
  }, [selectedDate, meals, weekdayLabels]);

  const streak = useMemo(() => calculateStreak(meals), [meals]);

  if (!goals) return null;

  const summary = computeDailySummary(selectedDate, meals, exercises, waterLogs, goals);
  const dayMeals = meals.filter((m) => m.logDate === selectedDate);
  const dayExercises = exercises.filter((e) => e.logDate === selectedDate);
  const todayStr = toLocalDateString();

  const calProgress = summary.consumedCalories / Math.max(1, summary.effectiveCalorieBudget);
  const pProgress = summary.consumedProtein / Math.max(1, goals.proteinGTarget);
  const cProgress = summary.consumedCarbs / Math.max(1, goals.carbsGTarget);
  const fProgress = summary.consumedFat / Math.max(1, goals.fatGTarget);

  const remP = Math.round(goals.proteinGTarget - summary.consumedProtein);
  const remC = Math.round(goals.carbsGTarget - summary.consumedCarbs);
  const remF = Math.round(goals.fatGTarget - summary.consumedFat);

  return (
    <div className="space-y-6 pb-20 sm:pb-10">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight flex items-center flex-wrap gap-2">
            <span>OpenCal</span>
            <button
              onClick={onOpenSettings}
              className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border transition max-w-[200px] truncate ${
                isKeyConfigured
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20'
                  : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20'
              }`}
            >
              {isKeyConfigured ? config.modelName : tr('Configurar Gemini', 'Set up Gemini')}
            </button>
          </h1>
          <p className="text-xs text-[#6B6B76] dark:text-zinc-400 mt-0.5">
            {selectedDate === todayStr ? tr('Hoy', 'Today') : formatLocalizedDate(selectedDate, locale)}
            {platformBridge.runtime !== 'capacitor' && (
              <span className="hidden sm:inline">
                {' '}
                · {tr('Arrastra una foto o presiona', 'Drag a photo or press')}{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10 font-mono text-[10px]">
                  Ctrl+V
                </kbd>
              </span>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenStreakHeatmap}
          title={tr('Ver mapa de constancia anual', 'View yearly consistency heatmap')}
          aria-label={tr('Ver mapa de constancia anual', 'View yearly consistency heatmap')}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 shadow-sm shrink-0 hover:border-[#131014]/30 dark:hover:border-white/30 active:scale-95 transition cursor-pointer"
        >
          <Flame className="h-4 w-4 text-[#E89B48]" fill="currentColor" />
          <span className="font-extrabold text-sm tabular-nums">{streak}</span>
        </button>
      </div>

      <div className="space-y-2">
        {selectedDate !== todayStr && (
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-[#6B6B76]">
              {tr('Viendo historial:', 'Viewing history:')}{' '}
              <strong className="text-[#131014] dark:text-white">
                {formatLocalizedDate(selectedDate, locale)}
              </strong>
            </span>
            <button
              onClick={() => setSelectedDate(todayStr)}
              className="px-3 py-1 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] text-[11px] font-semibold hover:opacity-90 transition"
            >
              {tr('Volver a Hoy', 'Back to Today')}
            </button>
          </div>
        )}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setSelectedDate(addDays(selectedDate, -7))}
            className="h-9 w-9 rounded-full hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center shrink-0"
            aria-label={tr('Semana anterior', 'Previous week')}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <div className="grid grid-cols-7 gap-1 flex-1">
            {weekDays.map((day) => {
              const isSelected = day.dateStr === selectedDate;
              const isToday = day.dateStr === todayStr;
              return (
                <button
                  key={day.dateStr}
                  onClick={() => setSelectedDate(day.dateStr)}
                  className={`py-2 rounded-2xl flex flex-col items-center gap-1.5 transition ${
                    isSelected
                      ? 'bg-[#131014] text-white dark:bg-white dark:text-[#131014] shadow-sm'
                      : 'hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <span
                    className={`text-[11px] font-medium ${
                      isSelected ? 'opacity-80' : 'text-[#6B6B76]'
                    }`}
                  >
                    {day.weekday}
                  </span>
                  <span
                    className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold tabular-nums border ${
                      day.hasLogs
                        ? isSelected
                          ? 'border-emerald-400 bg-emerald-400/20'
                          : 'border-[#131014] dark:border-white border-solid'
                        : isSelected
                          ? 'border-white/30 dark:border-black/20 border-dashed'
                          : 'border-black/15 dark:border-white/15 border-dashed'
                    } ${isToday && !isSelected ? 'text-[#4A90E2]' : ''}`}
                  >
                    {day.dayNum}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            onClick={() => setSelectedDate(addDays(selectedDate, 7))}
            className="h-9 w-9 rounded-full hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center shrink-0"
            aria-label={tr('Semana siguiente', 'Next week')}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="inline-flex p-1 rounded-full bg-black/5 dark:bg-white/5">
            <button
              onClick={() => setSummarySlide(0)}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition ${
                summarySlide === 0
                  ? 'bg-white dark:bg-[#16161A] shadow-sm'
                  : 'text-[#6B6B76]'
              }`}
            >
              {tr('Calorías y Macros', 'Calories & Macros')}
            </button>
            <button
              onClick={() => setSummarySlide(1)}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition ${
                summarySlide === 1
                  ? 'bg-white dark:bg-[#16161A] shadow-sm'
                  : 'text-[#6B6B76]'
              }`}
            >
              {tr('Salud, Agua y Actividad', 'Health, Water & Activity')}
            </button>
          </div>
          <button
            onClick={() => setShowConsumedMode((v) => !v)}
            className="text-[11px] font-semibold text-[#6B6B76] hover:text-[#131014] dark:hover:text-white"
          >
            {tr('Ver:', 'View:')}{' '}
            {showConsumedMode ? tr('Consumidas', 'Consumed') : tr('Restantes', 'Remaining')}
          </button>
        </div>

        {summarySlide === 0 ? (
          <div className="space-y-3">
            <div className="rounded-card bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 p-6 flex items-center justify-between gap-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <div className="space-y-1.5">
                <div className="text-4xl sm:text-5xl font-extrabold tracking-tight tabular-nums">
                  {showConsumedMode
                    ? summary.consumedCalories.toLocaleString()
                    : Math.abs(summary.remainingCalories).toLocaleString()}
                </div>
                <div className="text-sm font-medium text-[#6B6B76] dark:text-zinc-400">
                  {showConsumedMode
                    ? tr(
                        `de ${summary.effectiveCalorieBudget.toLocaleString()} kcal`,
                        `of ${summary.effectiveCalorieBudget.toLocaleString()} kcal`,
                      )
                    : summary.remainingCalories >= 0
                      ? tr('Calorías restantes', 'Calories left')
                      : tr('Calorías excedidas', 'Calories over')}
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {summary.rolloverKcal > 0 && (
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 tabular-nums">
                      +{summary.rolloverKcal} rollover
                    </span>
                  )}
                  {summary.burnedBonus > 0 && (
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 tabular-nums">
                      +{summary.burnedBonus} {tr('ejercicio', 'exercise')}
                    </span>
                  )}
                </div>
              </div>

              <ProgressRing
                progress={calProgress}
                size={96}
                strokeWidth={8}
                color={summary.remainingCalories < 0 ? '#E85D5D' : 'currentColor'}
              >
                <div className="h-11 w-11 rounded-full bg-[#F7F7F9] dark:bg-white/5 flex items-center justify-center">
                  <Flame className="h-5 w-5" fill="currentColor" />
                </div>
              </ProgressRing>
            </div>

            <div className="grid grid-cols-3 gap-3">
              {[
                {
                  label: tr('Proteína', 'Protein'),
                  value: showConsumedMode ? Math.round(summary.consumedProtein) : Math.abs(remP),
                  sub: showConsumedMode
                    ? `/ ${goals.proteinGTarget}g`
                    : remP >= 0
                      ? tr('restantes', 'left')
                      : tr('excedidos', 'over'),
                  progress: pProgress,
                  color: '#E85D5D',
                  emoji: '🍗',
                },
                {
                  label: tr('Carbos', 'Carbs'),
                  value: showConsumedMode ? Math.round(summary.consumedCarbs) : Math.abs(remC),
                  sub: showConsumedMode
                    ? `/ ${goals.carbsGTarget}g`
                    : remC >= 0
                      ? tr('restantes', 'left')
                      : tr('excedidos', 'over'),
                  progress: cProgress,
                  color: '#E89B48',
                  emoji: '🌾',
                },
                {
                  label: tr('Grasas', 'Fat'),
                  value: showConsumedMode ? Math.round(summary.consumedFat) : Math.abs(remF),
                  sub: showConsumedMode
                    ? `/ ${goals.fatGTarget}g`
                    : remF >= 0
                      ? tr('restantes', 'left')
                      : tr('excedidos', 'over'),
                  progress: fProgress,
                  color: '#4A90E2',
                  emoji: '🥑',
                },
              ].map((m) => (
                <div
                  key={m.label}
                  className="rounded-card bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 p-4 flex flex-col items-center text-center gap-2.5"
                >
                  <div>
                    <div className="text-xl sm:text-2xl font-extrabold tabular-nums leading-tight">
                      {m.value}g
                    </div>
                    <div className="text-[11px] font-medium text-[#6B6B76] mt-0.5">
                      {m.label} <span className="hidden sm:inline">{m.sub}</span>
                    </div>
                  </div>
                  <ProgressRing progress={m.progress} size={62} strokeWidth={6} color={m.color}>
                    <span className="text-base" role="img" aria-label={m.label}>
                      {m.emoji}
                    </span>
                  </ProgressRing>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="rounded-card bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 p-5 space-y-4">
              <HealthScoreBar
                score={summary.avgHealthScore ?? 0}
                reason={
                  summary.avgHealthScore !== null
                    ? tr(
                        'Promedio de calidad nutricional de tus comidas hoy.',
                        'Average nutritional quality of your meals today.',
                      )
                    : tr(
                        'Registra una comida para calcular tu Health Score diario.',
                        'Log a meal to calculate your daily Health Score.',
                      )
                }
              />
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-black/5 dark:border-white/10 text-center">
                <div className="p-2 rounded-xl bg-[#F7F7F9] dark:bg-white/5">
                  <div className="text-[11px] text-[#6B6B76]">{tr('Fibra', 'Fiber')}</div>
                  <div className="font-bold text-sm tabular-nums">
                    {summary.consumedFiber}g/{goals.fiberGTarget}g
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-[#F7F7F9] dark:bg-white/5">
                  <div className="text-[11px] text-[#6B6B76]">{tr('Azúcar', 'Sugar')}</div>
                  <div className="font-bold text-sm tabular-nums">
                    {summary.consumedSugar}g/{goals.sugarGLimit}g
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-[#F7F7F9] dark:bg-white/5">
                  <div className="text-[11px] text-[#6B6B76]">{tr('Sodio', 'Sodium')}</div>
                  <div className="font-bold text-sm tabular-nums">
                    {summary.consumedSodium}mg
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="rounded-card bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-2xl bg-sky-500/10 text-[#38BDF8] flex items-center justify-center">
                    <Droplets className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[#6B6B76]">
                      {tr('Agua hoy', 'Water today')}
                    </div>
                    <div className="text-lg font-extrabold tabular-nums">
                      {(summary.waterMl / 1000).toFixed(2)}L{' '}
                      <span className="text-xs font-medium text-[#6B6B76]">
                        / {(goals.waterMlTarget / 1000).toFixed(1)}L
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => addWater(-250)}
                    disabled={summary.waterMl <= 0}
                    className="h-9 w-9 rounded-full bg-[#F7F7F9] dark:bg-white/10 flex items-center justify-center hover:bg-black/10 disabled:opacity-30"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => addWater(250)}
                    className="h-9 w-9 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] flex items-center justify-center hover:opacity-90"
                    title="+250 ml"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="rounded-card bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-2xl bg-amber-500/10 text-[#E89B48] flex items-center justify-center">
                    <Dumbbell className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[#6B6B76]">
                      {tr('Ejercicio', 'Exercise')}
                    </div>
                    <div className="text-lg font-extrabold tabular-nums">
                      {summary.burnedCalories} kcal{' '}
                      <span className="text-xs font-medium text-[#6B6B76]">
                        {tr('quemadas', 'burned')}
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  onClick={onOpenExerciseModal}
                  className="px-3.5 py-2 rounded-full bg-[#F7F7F9] dark:bg-white/10 text-xs font-semibold hover:bg-black/10"
                >
                  {tr('+ Añadir', '+ Add')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onOpenCoach}
        className="w-full text-left rounded-card bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 hover:border-[#131014]/30 dark:hover:border-white/25 transition p-3.5 sm:p-4 flex items-center justify-between gap-3 group"
      >
        <div className="flex items-center gap-3 min-w-0">
          <OpenCalMascot mood="idle" size={44} />
          <div className="min-w-0">
            <div className="font-bold text-sm flex items-center gap-1.5">
              <span>{tr('Coach IA OpenCal', 'OpenCal AI Coach')}</span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                7d · 30d · 1{tr('a', 'y')}
              </span>
            </div>
            <p className="text-xs text-[#6B6B76] dark:text-zinc-400 truncate mt-0.5">
              {tr(
                'Pide consejos personalizados sobre tus comidas reales (bajo demanda)',
                'Get personalized advice from your real meals (on demand)',
              )}
            </p>
          </div>
        </div>
        <span className="px-3 py-1.5 rounded-full bg-[#F7F7F9] dark:bg-white/10 text-xs font-semibold shrink-0 group-hover:bg-[#131014] group-hover:text-white dark:group-hover:bg-white dark:group-hover:text-[#131014] transition">
          {tr('Abrir', 'Open')}
        </span>
      </button>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">
            {tr('Registrado recientemente', 'Recently logged')}
          </h2>
          <button
            onClick={onOpenCapture}
            className="text-xs font-semibold text-[#4A90E2] hover:underline inline-flex items-center gap-1"
          >
            <Plus className="h-3.5 w-3.5" /> {tr('Registrar comida', 'Log meal')}
          </button>
        </div>

        {dayMeals.length === 0 && dayExercises.length === 0 ? (
          <div className="rounded-card bg-white dark:bg-[#16161A] border border-dashed border-[#EBEBF0] dark:border-white/15 p-8 text-center space-y-3">
            <div className="mx-auto h-12 w-12 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 flex items-center justify-center text-[#6B6B76]">
              <Utensils className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-sm">
                {tr('Aún no registras comidas este día', 'No meals logged on this day yet')}
              </p>
              <p className="text-xs text-[#6B6B76] max-w-sm mx-auto">
                {platformBridge.runtime === 'capacitor' ? (
                  tr(
                    'Toca el botón + para fotografiar tu comida, leer una etiqueta nutricional o escanear un código de barras.',
                    'Tap the + button to photograph your meal, read a nutrition label, or scan a barcode.',
                  )
                ) : (
                  <>
                    {tr(
                      'Haz clic en + Registrar comida, arrastra una fotografía a esta ventana o pega una captura con',
                      'Click + Log meal, drag a photo into this window, or paste a screenshot with',
                    )}{' '}
                    <kbd className="font-mono">Ctrl+V</kbd>.
                  </>
                )}
              </p>
            </div>
            <button
              onClick={onOpenCapture}
              className="px-5 py-2.5 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Sparkles className="h-3.5 w-3.5" /> {tr('Escanear primera comida', 'Scan first meal')}
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {dayMeals.map((meal) => {
              const time = new Date(meal.loggedAt).toLocaleTimeString(
                locale === 'en' ? 'en-US' : 'es-ES',
                {
                  hour: '2-digit',
                  minute: '2-digit',
                },
              );

              if (meal.status === 'analyzing') {
                const prog = analysisProgress[meal.id];
                const pct = prog?.percent ?? 35;
                const stageLabel =
                  prog?.stage === 'preparing'
                    ? tr('Preparando imagen...', 'Preparing image...')
                    : prog?.stage === 'sending'
                      ? tr('Enviando a la IA...', 'Sending to AI...')
                      : prog?.stage === 'retrying'
                        ? tr('Reintentando con 3.5 Flash-Lite...', 'Retrying with 3.5 Flash-Lite...')
                        : prog?.stage === 'saving'
                          ? tr('Guardando macros...', 'Saving macros...')
                          : tr('Esperando respuesta...', 'Waiting for AI...');

                return (
                  <div
                    key={meal.id}
                    className="rounded-card bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 p-3.5 flex items-center gap-3.5"
                  >
                    <div className="h-[72px] w-[72px] rounded-2xl overflow-hidden bg-black/5 shrink-0 relative">
                      {meal.thumbDataUrl ? (
                        <img
                          src={meal.thumbDataUrl}
                          alt=""
                          className="h-full w-full object-cover opacity-65"
                        />
                      ) : (
                        <div className="h-full w-full animate-shimmer" />
                      )}
                    </div>
                    <div className="flex-1 space-y-2 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-bold text-sm truncate flex items-center gap-1.5">
                            <Sparkles className="h-3.5 w-3.5 animate-pulse shrink-0" />
                            <span className="truncate">{meal.mealName}</span>
                          </span>
                          <div className="flex items-center gap-2 mt-0.5 text-[11px] font-medium text-[#6B6B76] dark:text-zinc-400">
                            <span className="truncate">{stageLabel}</span>
                            <span className="tabular-nums font-bold shrink-0">{pct}%</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => cancelMealAnalysis(meal.id)}
                          title={tr('Cancelar y descartar', 'Cancel and discard')}
                          aria-label={tr('Cancelar y descartar', 'Cancel and discard')}
                          className="h-7 w-7 rounded-full bg-[#F7F7F9] dark:bg-white/10 hover:bg-red-500/15 hover:text-[#E85D5D] text-[#6B6B76] flex items-center justify-center shrink-0 transition"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="h-2 w-full rounded-full overflow-hidden bg-black/5 dark:bg-white/10">
                        <div
                          className="h-full rounded-full bg-[#131014] dark:bg-white transition-[width] duration-500 ease-out relative overflow-hidden"
                          style={{ width: `${Math.max(8, Math.min(100, pct))}%` }}
                        >
                          <div className="absolute inset-0 animate-shimmer opacity-40" />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }

              if (meal.status === 'failed') {
                const quotaHit = isQuotaErrorMessage(meal.errorMessage);
                const recommendedModel = PROVIDER_PRESETS[config.provider].quotaFallbackModel;
                const canQuickSwitch =
                  quotaHit &&
                  PROVIDER_PRESETS[config.provider].tier === 'free' &&
                  config.modelName !== recommendedModel;

                return (
                  <div
                    key={meal.id}
                    className="rounded-card bg-red-500/5 border border-red-500/20 p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <AlertCircle className="h-5 w-5 text-[#E85D5D] shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-[#E85D5D]">
                            {tr('Error al analizar', 'Analysis error')} (
                            {meal.aiModelUsed ?? meal.aiProviderUsed ?? 'AI'})
                          </div>
                          {quotaHit && (
                            <p className="text-xs text-[#131014] dark:text-zinc-200 mt-1">
                              {tr(
                                'Este modelo no tiene cuota gratuita disponible en tu cuenta (o alcanzó su límite temporal).',
                                'This model has no free quota available on your account (or reached its temporary limit).',
                              )}
                            </p>
                          )}
                          <p className="text-xs font-mono text-[#6B6B76] dark:text-zinc-300 mt-1 break-words select-text bg-red-500/5 p-2 rounded-lg">
                            {meal.errorMessage}
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={() => deleteMeal(meal.id)}
                        title={tr('Eliminar', 'Delete')}
                        className="p-2 rounded-full hover:bg-red-500/10 text-[#E85D5D] shrink-0"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="flex flex-wrap justify-end gap-2">
                      {canQuickSwitch && (
                        <button
                          onClick={async () => {
                            await updateProviderSettings(config.id, { modelName: recommendedModel });
                            await deleteMeal(meal.id);
                          }}
                          className="px-3.5 py-1.5 rounded-full bg-emerald-600 text-white text-xs font-semibold hover:opacity-90"
                        >
                          {tr(
                            `Cambiar a ${recommendedModel} (Gratis)`,
                            `Switch to ${recommendedModel} (Free)`,
                          )}
                        </button>
                      )}
                      <button
                        onClick={onOpenSettings}
                        className="px-3.5 py-1.5 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] text-xs font-semibold"
                      >
                        {tr('Revisar modelo / API Key en Ajustes', 'Check model / API Key in Settings')}
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <button
                  key={meal.id}
                  onClick={() => onSelectMeal(meal.id)}
                  className="w-full text-left rounded-card bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 p-3 flex items-center gap-3.5 hover:border-black/20 dark:hover:border-white/25 transition group"
                >
                  <div className="h-[74px] w-[74px] rounded-2xl overflow-hidden bg-[#F7F7F9] dark:bg-white/5 shrink-0 flex items-center justify-center">
                    {meal.thumbDataUrl ? (
                      <img
                        src={meal.thumbDataUrl}
                        alt={meal.mealName}
                        className="h-full w-full object-cover group-hover:scale-105 transition duration-300"
                      />
                    ) : (
                      <Utensils className="h-6 w-6 text-[#6B6B76]" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm truncate">{meal.mealName}</span>
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F7F7F9] dark:bg-white/5 text-[#6B6B76] shrink-0 tabular-nums">
                        {time}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-sm font-extrabold tabular-nums">
                      <Flame className="h-3.5 w-3.5" fill="currentColor" />
                      <span>{meal.totalCalories} kcal</span>
                      {typeof meal.healthScore === 'number' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                          {tr('Salud', 'Health')} {meal.healthScore}/10
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-xs text-[#6B6B76] tabular-nums">
                      <span>🍗 {meal.totalProteinG}g</span>
                      <span>🌾 {meal.totalCarbsG}g</span>
                      <span>🥑 {meal.totalFatG}g</span>
                    </div>
                  </div>
                </button>
              );
            })}

            {dayExercises.map((ex) => (
              <div
                key={ex.id}
                className="rounded-card bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 p-3.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-2xl bg-amber-500/10 text-[#E89B48] flex items-center justify-center">
                    <Dumbbell className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="font-bold text-sm">{ex.title}</div>
                    <div className="text-xs text-[#6B6B76]">
                      {ex.durationMinutes ? `${ex.durationMinutes} min · ` : ''}
                      <strong className="text-[#E89B48] tabular-nums">
                        -{ex.caloriesBurned} kcal
                      </strong>
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => deleteExercise(ex.id)}
                  className="p-2 rounded-full text-[#6B6B76] hover:text-[#E85D5D] hover:bg-red-500/10"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
