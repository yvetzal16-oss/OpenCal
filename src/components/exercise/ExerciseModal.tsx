import React, { useState } from 'react';
import { Dumbbell, Footprints, Loader2, PenLine, Sparkles, X } from 'lucide-react';
import { estimateExerciseCaloriesLocal } from '../../core/metabolism/engine';
import { formatShortModelName, getAIAdapter } from '../../core/ai';
import { useI18n } from '../../core/i18n';
import { useAppStore } from '../../store/useAppStore';

interface ExerciseModalProps {
  open: boolean;
  onClose: () => void;
}

type Mode = 'run' | 'weights' | 'ai_describe' | 'manual';

export const ExerciseModal: React.FC<ExerciseModalProps> = ({ open, onClose }) => {
  const { profile, selectedDate, addExercise, getActiveProvider, showToast } = useAppStore();
  const { locale, isEn, tr } = useI18n();

  const [mode, setMode] = useState<Mode>('run');
  const [duration, setDuration] = useState(30);
  const [intensity, setIntensity] = useState<'low' | 'medium' | 'high'>('medium');
  const [description, setDescription] = useState('');
  const [manualTitle, setManualTitle] = useState('');
  const [manualKcal, setManualKcal] = useState(250);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open || !profile) return null;

  const estimatedLocal =
    mode === 'run' || mode === 'weights'
      ? estimateExerciseCaloriesLocal(mode, duration, intensity, profile.currentWeightKg)
      : manualKcal;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'run' || mode === 'weights') {
      await addExercise({
        logDate: selectedDate,
        exerciseType: mode,
        title:
          mode === 'run'
            ? tr('Cardio / Correr', 'Cardio / Running')
            : tr('Entrenamiento de Pesas', 'Weight Training'),
        durationMinutes: duration,
        intensity,
        caloriesBurned: estimatedLocal,
      });
      onClose();
      return;
    }

    if (mode === 'manual') {
      await addExercise({
        logDate: selectedDate,
        exerciseType: 'manual',
        title: manualTitle.trim() || tr('Ejercicio manual', 'Manual workout'),
        caloriesBurned: Math.max(1, manualKcal),
      });
      setManualTitle('');
      onClose();
      return;
    }

    if (!description.trim()) {
      setError(tr('Describe tu entrenamiento.', 'Describe your workout.'));
      return;
    }

    setLoading(true);
    try {
      const { config, apiKey } = getActiveProvider();
      const adapter = getAIAdapter(config.provider);
      const res = await adapter.estimateExercise(
        description.trim(),
        profile.currentWeightKg,
        config,
        apiKey,
        ({ fromModel, toModel }) => {
          showToast(
            isEn
              ? `Temporary limit reached on ${formatShortModelName(fromModel)}; automatically analyzed with ${formatShortModelName(toModel)}`
              : `Límite temporal alcanzado en ${formatShortModelName(fromModel)}; analizado automáticamente con ${formatShortModelName(toModel)}`,
            'warning',
          );
        },
        locale,
      );
      await addExercise({
        logDate: selectedDate,
        exerciseType: 'ai_describe',
        title: res.exerciseName,
        durationMinutes: res.durationMinutes,
        intensity: res.intensity,
        caloriesBurned: res.caloriesBurned,
      });
      setDescription('');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr('No se pudo calcular con IA.', 'Could not estimate with AI.'),
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-md bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 rounded-t-[28px] sm:rounded-[28px] p-6 space-y-5 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold tracking-tight">
            {tr('Registrar ejercicio', 'Log exercise')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 rounded-full bg-[#F7F7F9] dark:bg-white/10 flex items-center justify-center"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {(
            [
              ['run', tr('Cardio', 'Cardio'), Footprints],
              ['weights', tr('Pesas', 'Weights'), Dumbbell],
              ['ai_describe', tr('Con IA', 'With AI'), Sparkles],
              ['manual', tr('Manual', 'Manual'), PenLine],
            ] as Array<[Mode, string, React.FC<{ className?: string }>]>
          ).map(([id, label, Icon]) => (
            <button
              type="button"
              key={id}
              onClick={() => {
                setMode(id);
                setError(null);
              }}
              className={`p-2.5 rounded-2xl text-xs font-semibold flex flex-col items-center gap-1 transition ${
                mode === id
                  ? 'bg-[#131014] text-white dark:bg-white dark:text-[#131014]'
                  : 'bg-[#F7F7F9] dark:bg-white/5 text-[#6B6B76]'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>

        {(mode === 'run' || mode === 'weights') && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-[#6B6B76]">
                {tr('Intensidad', 'Intensity')}
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['low', tr('Baja', 'Low')],
                    ['medium', tr('Media', 'Medium')],
                    ['high', tr('Alta', 'High')],
                  ] as const
                ).map(([val, lbl]) => (
                  <button
                    type="button"
                    key={val}
                    onClick={() => setIntensity(val)}
                    className={`py-2.5 rounded-xl text-xs font-semibold border transition ${
                      intensity === val
                        ? 'bg-[#131014] text-white border-[#131014] dark:bg-white dark:text-[#131014]'
                        : 'bg-[#F7F7F9] dark:bg-white/5 border-transparent'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-[#6B6B76]">{tr('Duración', 'Duration')}</span>
                <span className="tabular-nums">
                  {duration} {tr('minutos', 'minutes')}
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={180}
                step={5}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="w-full accent-[#131014] dark:accent-white"
              />
            </div>

            <div className="p-4 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 flex items-center justify-between">
              <span className="text-xs font-semibold text-[#6B6B76]">
                {tr('Estimación (MET local)', 'Estimate (local MET)')}
              </span>
              <span className="text-xl font-extrabold tabular-nums text-[#E89B48]">
                {estimatedLocal} kcal
              </span>
            </div>
          </div>
        )}

        {mode === 'ai_describe' && (
          <div className="space-y-2">
            <span className="text-xs font-semibold text-[#6B6B76]">
              {tr(
                `Describe tu actividad (la IA calcula el gasto según tu peso de ${profile.currentWeightKg} kg)`,
                `Describe your workout (AI estimates calories burned based on your ${profile.currentWeightKg} kg weight)`,
              )}
            </span>
            <textarea
              rows={3}
              placeholder={tr(
                'Ej. "45 minutos de natación moderada y 15 minutos de abdominales"',
                'e.g. "45 minutes of moderate swimming and 15 minutes of core exercises"',
              )}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full p-3.5 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 text-sm resize-none"
            />
          </div>
        )}

        {mode === 'manual' && (
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-xs font-semibold text-[#6B6B76]">
                {tr('Actividad', 'Activity')}
              </span>
              <input
                type="text"
                placeholder={tr('Entrenamiento', 'Workout')}
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 text-sm"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold text-[#6B6B76]">
                {tr('Kcal quemadas', 'Kcal burned')}
              </span>
              <input
                type="number"
                min={1}
                value={manualKcal}
                onChange={(e) => setManualKcal(Number(e.target.value) || 0)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 font-bold tabular-nums"
              />
            </label>
          </div>
        )}

        {error && <p className="text-xs text-[#E85D5D]">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3.5 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] font-semibold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {tr('Guardar ejercicio', 'Save workout')}
        </button>
      </form>
    </div>
  );
};
