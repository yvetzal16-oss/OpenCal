import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Flame, X } from 'lucide-react';
import { calculateStreak, toLocalDateString } from '../../core/metabolism/engine';
import { formatLocalizedDate, getWeekdayLabels, useI18n } from '../../core/i18n';
import { useAppStore } from '../../store/useAppStore';

interface StreakHeatmapModalProps {
  open: boolean;
  onClose: () => void;
  onJumpToDate: (dateStr: string) => void;
}

interface DaySummary {
  dateStr: string;
  mealCount: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  level: 0 | 1 | 2 | 3 | 4;
}

function buildIso(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function computeIntensityLevel(
  mealCount: number,
  calories: number,
  calorieTarget: number,
): 0 | 1 | 2 | 3 | 4 {
  if (mealCount <= 0) return 0;
  const target = Math.max(1000, calorieTarget);
  const ratio = calories / target;
  if (ratio >= 0.85 && ratio <= 1.15) return 4;
  if ((ratio >= 0.7 && ratio <= 1.3) || mealCount >= 3) return 3;
  if (ratio >= 0.4 || mealCount >= 2) return 2;
  return 1;
}

const LEVEL_CLASSES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-[#EFEFF3] dark:bg-[#1E1E24] border border-black/[0.04] dark:border-white/[0.05]',
  1: 'bg-[#D4D4DC] dark:bg-[#3A3A44]',
  2: 'bg-[#9A9AA6] dark:bg-[#6A6A78]',
  3: 'bg-[#52525C] dark:bg-[#B4B4C0]',
  4: 'bg-[#131014] dark:bg-[#FFFFFF]',
};

export const StreakHeatmapModal: React.FC<StreakHeatmapModalProps> = ({
  open,
  onClose,
  onJumpToDate,
}) => {
  const { meals, goals } = useAppStore();
  const { locale, tr } = useI18n();

  const todayStr = toLocalDateString();
  const currentYear = Number(todayStr.slice(0, 4));
  const [year, setYear] = useState(currentYear);
  const [selectedDay, setSelectedDay] = useState<string>(todayStr);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setYear(currentYear);
      setSelectedDay(todayStr);
    }
  }, [open, currentYear, todayStr]);

  const calorieTarget = goals?.caloriesTarget ?? 2000;
  const currentStreak = useMemo(() => calculateStreak(meals), [meals]);
  const weekdayLabels = useMemo(() => getWeekdayLabels(locale), [locale]);
  const shortMonths = useMemo(
    () =>
      locale === 'en'
        ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
        : ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'],
    [locale],
  );

  const dayMap = useMemo(() => {
    const map = new Map<string, DaySummary>();
    for (const meal of meals) {
      if (meal.status !== 'completed') continue;
      const existing = map.get(meal.logDate);
      if (existing) {
        existing.mealCount += 1;
        existing.calories += meal.totalCalories;
        existing.protein += meal.totalProteinG;
        existing.carbs += meal.totalCarbsG;
        existing.fat += meal.totalFatG;
      } else {
        map.set(meal.logDate, {
          dateStr: meal.logDate,
          mealCount: 1,
          calories: meal.totalCalories,
          protein: meal.totalProteinG,
          carbs: meal.totalCarbsG,
          fat: meal.totalFatG,
          level: 0,
        });
      }
    }
    for (const summary of map.values()) {
      summary.calories = Math.round(summary.calories);
      summary.protein = Number(summary.protein.toFixed(1));
      summary.carbs = Number(summary.carbs.toFixed(1));
      summary.fat = Number(summary.fat.toFixed(1));
      summary.level = computeIntensityLevel(summary.mealCount, summary.calories, calorieTarget);
    }
    return map;
  }, [meals, calorieTarget]);

  const yearGrid = useMemo(() => {
    const jan1 = new Date(year, 0, 1);
    const dec31 = new Date(year, 11, 31);
    const startPad = jan1.getDay();

    const weeks: Array<Array<{ dateStr: string; inYear: boolean; month: number }>> = [];
    const monthPositions: Array<{ colIndex: number; label: string }> = [];
    const seenMonths = new Set<number>();

    let currentWeek: Array<{ dateStr: string; inYear: boolean; month: number }> = [];
    for (let p = 0; p < startPad; p++) {
      currentWeek.push({ dateStr: `pad-start-${p}`, inYear: false, month: -1 });
    }

    let activeDays = 0;
    let bestYearStreak = 0;
    let runningStreak = 0;
    let todayColIndex = -1;

    const cursor = new Date(year, 0, 1);
    while (cursor <= dec31) {
      const m = cursor.getMonth();
      const d = cursor.getDate();
      const dateStr = buildIso(year, m, d);

      const colIndex = weeks.length;
      if (!seenMonths.has(m)) {
        seenMonths.add(m);
        monthPositions.push({ colIndex, label: shortMonths[m] });
      }

      if (dateStr === todayStr) {
        todayColIndex = colIndex;
      }

      const info = dayMap.get(dateStr);
      if (info && info.mealCount > 0) {
        activeDays += 1;
        runningStreak += 1;
        if (runningStreak > bestYearStreak) bestYearStreak = runningStreak;
      } else {
        runningStreak = 0;
      }

      currentWeek.push({ dateStr, inYear: true, month: m });
      if (currentWeek.length === 7) {
        weeks.push(currentWeek);
        currentWeek = [];
      }

      cursor.setDate(cursor.getDate() + 1);
    }

    if (currentWeek.length > 0) {
      let padIdx = 0;
      while (currentWeek.length < 7) {
        currentWeek.push({ dateStr: `pad-end-${padIdx++}`, inYear: false, month: -1 });
      }
      weeks.push(currentWeek);
    }

    return { weeks, monthPositions, activeDays, bestYearStreak, todayColIndex };
  }, [year, dayMap, shortMonths, todayStr]);

  useEffect(() => {
    if (!open || !scrollContainerRef.current) return;
    const container = scrollContainerRef.current;
    if (yearGrid.todayColIndex >= 0) {
      const cellPitch = 15; // 12px cell + 3px gap
      const targetLeft = Math.max(0, yearGrid.todayColIndex * cellPitch - container.clientWidth + 96);
      container.scrollTo({ left: targetLeft, behavior: 'auto' });
    } else {
      container.scrollTo({ left: 0, behavior: 'auto' });
    }
  }, [open, year, yearGrid.todayColIndex]);

  if (!open) return null;

  const selectedSummary = dayMap.get(selectedDay);
  const isFutureSelected = selectedDay > todayStr;
  const adherencePct =
    selectedSummary && calorieTarget > 0
      ? Math.round((selectedSummary.calories / calorieTarget) * 100)
      : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-2xl bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 rounded-t-[28px] sm:rounded-[28px] shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col">
        <div className="px-6 pt-5 pb-4 flex items-center justify-between border-b border-black/5 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#131014] dark:bg-white text-white dark:text-[#131014] flex items-center justify-center">
              <Flame className="h-4 w-4" fill="currentColor" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold tracking-tight">
                {tr('Historial de constancia', 'Consistency Heatmap')}
              </h2>
              <p className="text-xs text-[#6B6B76] dark:text-zinc-400">
                {tr(
                  'Actividad anual y adherencia a tu meta calórica',
                  'Annual logging activity and calorie goal adherence',
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Cerrar', 'Close')}
            className="h-9 w-9 rounded-full bg-[#F7F7F9] dark:bg-white/10 flex items-center justify-center hover:bg-black/10 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
          <div className="grid grid-cols-3 gap-2.5">
            <div className="p-3.5 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10">
              <div className="text-[11px] font-semibold text-[#6B6B76]">
                {tr('Racha actual', 'Current streak')}
              </div>
              <div className="text-xl font-extrabold tabular-nums mt-0.5">
                {currentStreak}{' '}
                <span className="text-xs font-semibold text-[#6B6B76]">
                  {currentStreak === 1 ? tr('día', 'day') : tr('días', 'days')}
                </span>
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10">
              <div className="text-[11px] font-semibold text-[#6B6B76]">
                {tr(`Mejor en ${year}`, `Best in ${year}`)}
              </div>
              <div className="text-xl font-extrabold tabular-nums mt-0.5">
                {yearGrid.bestYearStreak}{' '}
                <span className="text-xs font-semibold text-[#6B6B76]">
                  {yearGrid.bestYearStreak === 1 ? tr('día', 'day') : tr('días', 'days')}
                </span>
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10">
              <div className="text-[11px] font-semibold text-[#6B6B76]">
                {tr(`Días en ${year}`, `Active in ${year}`)}
              </div>
              <div className="text-xl font-extrabold tabular-nums mt-0.5">
                {yearGrid.activeDays}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const nextY = year - 1;
                  setYear(nextY);
                  setSelectedDay(nextY === currentYear ? todayStr : `${nextY}-01-01`);
                }}
                aria-label={tr('Año anterior', 'Previous year')}
                className="h-8 w-8 rounded-full bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/15 transition"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-sm font-extrabold tabular-nums px-2 min-w-[56px] text-center">
                {year}
              </span>
              <button
                type="button"
                onClick={() => {
                  const nextY = year + 1;
                  setYear(nextY);
                  setSelectedDay(nextY === currentYear ? todayStr : `${nextY}-01-01`);
                }}
                aria-label={tr('Año siguiente', 'Next year')}
                className="h-8 w-8 rounded-full bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/15 transition"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              {year !== currentYear && (
                <button
                  type="button"
                  onClick={() => {
                    setYear(currentYear);
                    setSelectedDay(todayStr);
                  }}
                  className="ml-1 px-2.5 py-1 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] text-[11px] font-semibold hover:opacity-90"
                >
                  {currentYear}
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 text-[10px] font-medium text-[#6B6B76]">
              <span>{tr('Menos', 'Less')}</span>
              {([0, 1, 2, 3, 4] as const).map((lvl) => (
                <span key={lvl} className={`h-2.5 w-2.5 rounded-[3px] ${LEVEL_CLASSES[lvl]}`} />
              ))}
              <span>{tr('Más', 'More')}</span>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#FAFAFC] dark:bg-[#111115] border border-[#EBEBF0] dark:border-white/10">
            <div ref={scrollContainerRef} className="overflow-x-auto pb-1">
              <div className="inline-flex flex-col min-w-max">
                <div className="flex items-end mb-1.5 pl-7 relative h-4">
                  {yearGrid.monthPositions.map(({ colIndex, label }) => (
                    <span
                      key={`${label}-${colIndex}`}
                      style={{ left: `${28 + colIndex * 15}px` }}
                      className="absolute text-[10px] font-semibold text-[#6B6B76] dark:text-zinc-400 select-none"
                    >
                      {label}
                    </span>
                  ))}
                </div>

                <div className="flex items-start gap-1.5">
                  <div className="grid grid-rows-7 gap-[3px] w-6 shrink-0 text-[9px] font-medium text-[#6B6B76] dark:text-zinc-500 select-none">
                    {weekdayLabels.map((lbl, idx) => (
                      <span
                        key={idx}
                        className="h-3 leading-3 flex items-center justify-end pr-0.5"
                      >
                        {idx === 1 || idx === 3 || idx === 5 ? lbl : ''}
                      </span>
                    ))}
                  </div>

                  <div className="flex gap-[3px]">
                    {yearGrid.weeks.map((week, wIdx) => (
                      <div key={wIdx} className="grid grid-rows-7 gap-[3px]">
                        {week.map((cell) => {
                          if (!cell.inYear) {
                            return <div key={cell.dateStr} className="h-3 w-3" />;
                          }
                          const info = dayMap.get(cell.dateStr);
                          const level = info?.level ?? 0;
                          const isSelected = cell.dateStr === selectedDay;
                          const isToday = cell.dateStr === todayStr;

                          return (
                            <button
                              key={cell.dateStr}
                              type="button"
                              onClick={() => setSelectedDay(cell.dateStr)}
                              title={`${formatLocalizedDate(cell.dateStr, locale)}${
                                info ? ` · ${info.calories} kcal` : ''
                              }`}
                              className={`h-3 w-3 rounded-[3px] transition-transform ${
                                LEVEL_CLASSES[level]
                              } ${
                                isSelected
                                  ? 'ring-2 ring-[#131014] dark:ring-white ring-offset-1 ring-offset-white dark:ring-offset-[#111115] scale-110 z-10'
                                  : isToday
                                    ? 'ring-1 ring-[#131014]/60 dark:ring-white/60'
                                    : 'hover:opacity-80'
                              }`}
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 flex items-center justify-between flex-wrap gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2">
                <Calendar className="h-3.5 w-3.5 text-[#6B6B76]" />
                <span className="text-xs font-extrabold">
                  {formatLocalizedDate(selectedDay, locale)}
                </span>
                {selectedDay === todayStr && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#131014] text-white dark:bg-white dark:text-[#131014]">
                    {tr('Hoy', 'Today')}
                  </span>
                )}
              </div>

              {selectedSummary ? (
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold tabular-nums">
                    {selectedSummary.calories.toLocaleString()} / {calorieTarget.toLocaleString()}{' '}
                    kcal ({adherencePct}%) · {selectedSummary.mealCount}{' '}
                    {selectedSummary.mealCount === 1
                      ? tr('comida', 'meal')
                      : tr('comidas', 'meals')}
                  </div>
                  <div className="text-[11px] text-[#6B6B76] tabular-nums">
                    P {selectedSummary.protein}g · C {selectedSummary.carbs}g · {tr('G', 'F')}{' '}
                    {selectedSummary.fat}g
                  </div>
                </div>
              ) : (
                <div className="text-xs text-[#6B6B76]">
                  {isFutureSelected
                    ? tr('Fecha futura sin registros aún.', 'Future date with no logs yet.')
                    : tr('Sin registros de comida en esta fecha.', 'No meal logs on this date.')}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                onJumpToDate(selectedDay);
                onClose();
              }}
              className="px-3.5 py-2 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] text-xs font-semibold hover:opacity-90 shrink-0"
            >
              {tr('Ver este día', 'View this day')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
