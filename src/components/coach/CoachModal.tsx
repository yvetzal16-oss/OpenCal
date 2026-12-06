import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Lightbulb,
  Loader2,
  Lock,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { formatShortModelName, getAIAdapter } from '../../core/ai';
import {
  buildDemoCoachAdvice,
  buildExampleCoachAdvice,
  buildLocalCoachSummary,
  type CoachTimeframe,
} from '../../core/ai/coach';
import type { ValidatedCoachAdvice } from '../../core/ai/schema';
import { useI18n } from '../../core/i18n';
import { useAppStore } from '../../store/useAppStore';
import { OpenCalMascot, type MascotMood } from './OpenCalMascot';

interface CoachModalProps {
  open: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
}

const MIN_REQUIRED_DAYS = 3;

export const CoachModal: React.FC<CoachModalProps> = ({ open, onClose, onOpenSettings }) => {
  const {
    profile,
    goals,
    meals,
    exercises,
    weights,
    waterLogs,
    getActiveProvider,
    showToast,
  } = useAppStore();
  const { locale, isEn, tr } = useI18n();

  const [timeframe, setTimeframe] = useState<CoachTimeframe>('7d');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showExamplePreview, setShowExamplePreview] = useState(false);
  const [adviceByTimeframe, setAdviceByTimeframe] = useState<
    Partial<Record<CoachTimeframe, { advice: ValidatedCoachAdvice; modelUsed: string }>>
  >({});

  const distinctLoggedDays = useMemo(() => {
    const dates = new Set<string>();
    for (const m of meals) {
      if (m.status === 'completed') dates.add(m.logDate);
    }
    return dates.size;
  }, [meals]);

  const summary = useMemo(() => {
    if (!profile || !goals) return null;
    return buildLocalCoachSummary({
      timeframe,
      meals,
      exercises,
      weights,
      waterLogs,
      profile,
      goals,
    });
  }, [timeframe, meals, exercises, weights, waterLogs, profile, goals]);

  const exampleAdvice = useMemo(() => buildExampleCoachAdvice(locale), [locale]);

  if (!open || !profile || !goals || !summary) return null;

  const { config, apiKey } = getActiveProvider();
  const hasAIReady = Boolean(apiKey.trim()) || config.provider === 'openai_compatible';
  const isUnlocked = distinctLoggedDays >= MIN_REQUIRED_DAYS;
  const currentEntry = adviceByTimeframe[timeframe];

  const activeAdvice: { advice: ValidatedCoachAdvice; isExample: boolean; badgeText: string } | null =
    showExamplePreview
      ? {
          advice: exampleAdvice,
          isExample: true,
          badgeText: tr('Ejemplo · Vista previa local (0 tokens)', 'Preview · Local example (0 tokens)'),
        }
      : currentEntry
        ? {
            advice: currentEntry.advice,
            isExample: false,
            badgeText: `${tr('Analizado con', 'Analyzed with')} ${currentEntry.modelUsed}`,
          }
        : null;

  const mascotMood: MascotMood = loading
    ? 'thinking'
    : activeAdvice
      ? activeAdvice.advice.mood
      : !isUnlocked
        ? 'encouraging'
        : summary.loggedDays === 0
          ? 'thinking'
          : 'idle';

  const handleAnalyzePeriod = async (useDemo = false) => {
    if (!isUnlocked || summary.loggedDays === 0) return;
    setShowExamplePreview(false);
    setLoading(true);
    setError(null);
    try {
      if (useDemo) {
        await new Promise((r) => setTimeout(r, 900));
        const demo = buildDemoCoachAdvice(summary, locale);
        setAdviceByTimeframe((prev) => ({
          ...prev,
          [timeframe]: { advice: demo, modelUsed: 'demo-simulator' },
        }));
      } else {
        const adapter = getAIAdapter(config.provider);
        let usedModel = config.modelName;
        const advice = await adapter.generateCoachAdvice(
          JSON.stringify(summary),
          locale,
          config,
          apiKey,
          ({ fromModel, toModel }) => {
            usedModel = toModel;
            showToast(
              isEn
                ? `Temporary limit reached on ${formatShortModelName(fromModel)}; automatically analyzed with ${formatShortModelName(toModel)}`
                : `Límite temporal alcanzado en ${formatShortModelName(fromModel)}; analizado automáticamente con ${formatShortModelName(toModel)}`,
              'warning',
            );
          },
        );
        setAdviceByTimeframe((prev) => ({
          ...prev,
          [timeframe]: { advice, modelUsed: usedModel },
        }));
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr(
              'No se pudo generar el consejo nutricional.',
              'Could not generate personalized coaching advice.',
            ),
      );
    } finally {
      setLoading(false);
    }
  };

  const timeframeLabels: Array<{ id: CoachTimeframe; label: string; sub: string }> = [
    { id: '7d', label: tr('1 Semana', '1 Week'), sub: tr('7 días', '7 days') },
    { id: '30d', label: tr('1 Mes', '1 Month'), sub: tr('30 días', '30 days') },
    { id: '365d', label: tr('1 Año', '1 Year'), sub: tr('365 días', '365 days') },
  ];

  const topFrequent = summary.mostFrequentMeals[0];
  const progressClamped = Math.min(MIN_REQUIRED_DAYS, distinctLoggedDays);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-xl bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 rounded-t-[28px] sm:rounded-[28px] shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col">
        <div className="px-6 pt-5 pb-3.5 flex items-center justify-between border-b border-black/5 dark:border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <OpenCalMascot mood={mascotMood} size={46} />
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold tracking-tight flex items-center gap-1.5">
                <span>{tr('Coach IA OpenCal', 'OpenCal AI Coach')}</span>
              </h2>
              <p className="text-xs text-[#6B6B76] dark:text-zinc-400 truncate">
                {tr(
                  'Solo bajo demanda · 0 tokens hasta que pulses analizar',
                  'On-demand only · 0 tokens until you tap analyze',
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
          {!isUnlocked && (
            <div className="p-4 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/15 space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="h-8 w-8 rounded-xl bg-[#131014] dark:bg-white text-white dark:text-[#131014] flex items-center justify-center shrink-0 mt-0.5">
                    <Lock className="h-4 w-4" />
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs sm:text-sm font-extrabold">
                      {tr(
                        `Registra comidas al menos 3 días distintos para desbloquear tu Coach IA · Llevas ${progressClamped}/3 días`,
                        `Log meals on at least 3 distinct days to unlock your AI Coach · ${progressClamped}/3 days logged`,
                      )}
                    </div>
                    <p className="text-[11px] text-[#6B6B76] dark:text-zinc-400 leading-relaxed">
                      {tr(
                        'Necesitamos al menos 3 días reales para detectar patrones fiables en tus platos, macros y hábitos.',
                        'We need at least 3 real days of logs to spot meaningful patterns in your dishes, macros, and habits.',
                      )}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="grid grid-cols-3 gap-2">
                  {[1, 2, 3].map((stepNum) => {
                    const filled = distinctLoggedDays >= stepNum;
                    return (
                      <div
                        key={stepNum}
                        className={`h-2 rounded-full transition-colors ${
                          filled
                            ? 'bg-[#131014] dark:bg-emerald-400'
                            : 'bg-black/10 dark:bg-white/10'
                        }`}
                      />
                    );
                  })}
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#6B6B76] tabular-nums">
                  <span>
                    {tr(
                      `${progressClamped} de ${MIN_REQUIRED_DAYS} días completados`,
                      `${progressClamped} of ${MIN_REQUIRED_DAYS} days completed`,
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowExamplePreview((v) => !v)}
                    className="px-3 py-1 rounded-full bg-white dark:bg-[#1E1E24] border border-[#EBEBF0] dark:border-white/15 text-[#131014] dark:text-white font-semibold inline-flex items-center gap-1.5 hover:bg-black/5 dark:hover:bg-white/10 transition"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    {showExamplePreview
                      ? tr('Ocultar ejemplo', 'Hide example')
                      : tr('Ver ejemplo', 'View example')}
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            {timeframeLabels.map((tf) => {
              const active = timeframe === tf.id;
              return (
                <button
                  key={tf.id}
                  type="button"
                  onClick={() => {
                    setTimeframe(tf.id);
                    setError(null);
                  }}
                  className={`p-3 rounded-2xl border text-center transition ${
                    active
                      ? 'bg-[#131014] text-white border-[#131014] dark:bg-white dark:text-[#131014] shadow-sm'
                      : 'bg-[#F7F7F9] dark:bg-white/5 border-transparent hover:border-black/15 dark:hover:border-white/15'
                  }`}
                >
                  <div className="text-xs font-bold">{tf.label}</div>
                  <div className={`text-[10px] mt-0.5 ${active ? 'opacity-75' : 'text-[#6B6B76]'}`}>
                    {tf.sub}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="p-4 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[#131014] dark:text-zinc-200">
                {tr('Resumen local del período', 'Local period snapshot')}
              </span>
              <span className="text-[11px] font-semibold text-[#6B6B76] tabular-nums">
                {summary.loggedDays} {summary.loggedDays === 1 ? tr('día', 'day') : tr('días', 'days')}{' '}
                · {summary.totalMeals}{' '}
                {summary.totalMeals === 1 ? tr('comida', 'meal') : tr('comidas', 'meals')}
              </span>
            </div>

            {summary.loggedDays > 0 ? (
              <>
                <div className="grid grid-cols-4 gap-2 text-center">
                  <div className="p-2 rounded-xl bg-white dark:bg-[#16161A]">
                    <div className="text-[10px] text-[#6B6B76]">{tr('Prom/día', 'Avg/day')}</div>
                    <div className="text-xs sm:text-sm font-extrabold tabular-nums">
                      {summary.averages.calories}
                    </div>
                    <div className="text-[10px] text-[#6B6B76] tabular-nums">
                      {summary.adherencePct}%
                    </div>
                  </div>
                  <div className="p-2 rounded-xl bg-white dark:bg-[#16161A]">
                    <div className="text-[10px] text-[#E85D5D] font-semibold">
                      {tr('Prot', 'Prot')}
                    </div>
                    <div className="text-xs sm:text-sm font-extrabold tabular-nums">
                      {summary.averages.proteinG}g
                    </div>
                    <div className="text-[10px] text-[#6B6B76] tabular-nums">
                      /{summary.targets.proteinG}g
                    </div>
                  </div>
                  <div className="p-2 rounded-xl bg-white dark:bg-[#16161A]">
                    <div className="text-[10px] text-[#E89B48] font-semibold">
                      {tr('Carbs', 'Carbs')}
                    </div>
                    <div className="text-xs sm:text-sm font-extrabold tabular-nums">
                      {summary.averages.carbsG}g
                    </div>
                    <div className="text-[10px] text-[#6B6B76] tabular-nums">
                      /{summary.targets.carbsG}g
                    </div>
                  </div>
                  <div className="p-2 rounded-xl bg-white dark:bg-[#16161A]">
                    <div className="text-[10px] text-[#4A90E2] font-semibold">
                      {tr('Grasa', 'Fat')}
                    </div>
                    <div className="text-xs sm:text-sm font-extrabold tabular-nums">
                      {summary.averages.fatG}g
                    </div>
                    <div className="text-[10px] text-[#6B6B76] tabular-nums">
                      /{summary.targets.fatG}g
                    </div>
                  </div>
                </div>
                {topFrequent && (
                  <p className="text-[11px] text-[#6B6B76] truncate">
                    {tr('Plato más frecuente:', 'Most frequent meal:')}{' '}
                    <strong className="text-[#131014] dark:text-zinc-200">
                      {topFrequent.name}
                    </strong>{' '}
                    ({topFrequent.timesLogged}× · ~{topFrequent.avgCalories} kcal)
                  </p>
                )}
              </>
            ) : (
              <p className="text-xs text-[#6B6B76]">
                {tr(
                  'Aún no tienes comidas registradas en este período.',
                  'No meals logged in this timeframe yet.',
                )}
              </p>
            )}
          </div>

          {isUnlocked && !hasAIReady && summary.loggedDays > 0 && (
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs flex items-center justify-between gap-3">
              <span className="text-amber-800 dark:text-amber-300">
                {tr(
                  'Conecta tu API Key gratuita en Ajustes para consejos personalizados reales, o prueba el Modo Demo.',
                  'Connect your free API Key in Settings for real personalized coaching, or try Demo Mode.',
                )}
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="shrink-0 px-3 py-1.5 rounded-full bg-[#131014] text-white dark:bg-white dark:text-[#131014] font-semibold"
              >
                {tr('Ajustes', 'Settings')}
              </button>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={loading || !isUnlocked || summary.loggedDays === 0 || !hasAIReady}
              onClick={() => handleAnalyzePeriod(false)}
              className="flex-1 py-3.5 px-5 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] font-semibold text-sm hover:opacity-90 disabled:opacity-40 inline-flex items-center justify-center gap-2 transition"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {tr('Analizando tus hábitos...', 'Analyzing your habits...')}
                </>
              ) : !isUnlocked ? (
                <>
                  <Lock className="h-4 w-4" />
                  {tr('Analizar período (3 días mín.)', 'Analyze period (3 days min.)')}
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  {currentEntry
                    ? tr('Volver a analizar período', 'Re-analyze period')
                    : tr('Analizar período', 'Analyze period')}
                </>
              )}
            </button>

            {isUnlocked && !hasAIReady && summary.loggedDays > 0 && (
              <button
                type="button"
                disabled={loading}
                onClick={() => handleAnalyzePeriod(true)}
                className="py-3.5 px-5 rounded-full bg-emerald-600 text-white font-semibold text-sm hover:opacity-90 disabled:opacity-40"
              >
                {tr('Probar Demo', 'Try Demo')}
              </button>
            )}

            {isUnlocked && !currentEntry && (
              <button
                type="button"
                onClick={() => setShowExamplePreview((v) => !v)}
                className="py-3.5 px-4 rounded-full bg-[#F7F7F9] dark:bg-white/10 border border-[#EBEBF0] dark:border-white/15 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-black/5"
              >
                <Eye className="h-3.5 w-3.5" />
                {showExamplePreview
                  ? tr('Ocultar ejemplo', 'Hide example')
                  : tr('Ver ejemplo', 'View example')}
              </button>
            )}
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 text-[#E85D5D] text-xs font-mono break-words select-text flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {activeAdvice && !loading && (
            <div className="space-y-4 pt-1">
              <div className="p-4 rounded-2xl bg-[#131014] text-white dark:bg-[#1E1E24] border border-white/10 flex items-start gap-3.5">
                <OpenCalMascot mood={activeAdvice.advice.mood} size={56} />
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex items-center flex-wrap gap-2">
                    <span className="font-extrabold text-sm leading-snug">
                      {activeAdvice.advice.headline}
                    </span>
                    {activeAdvice.isExample && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30">
                        {tr('Ejemplo', 'Preview')}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    {activeAdvice.advice.summary}
                  </p>
                  <div className="pt-0.5 text-[10px] text-emerald-400 font-medium">
                    {activeAdvice.badgeText}
                  </div>
                </div>
              </div>

              {activeAdvice.advice.highlights.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {tr('Lo que vas haciendo bien', "What you're doing well")}
                  </h3>
                  <ul className="space-y-1.5">
                    {activeAdvice.advice.highlights.map((item, i) => (
                      <li
                        key={i}
                        className="p-3 rounded-xl bg-emerald-500/10 text-xs leading-relaxed text-[#131014] dark:text-zinc-200"
                      >
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {activeAdvice.advice.insights.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#6B6B76] flex items-center gap-1.5">
                    <TrendingUp className="h-3.5 w-3.5" />
                    {tr('Hallazgos en tus platos reales', 'Findings in your actual meals')}
                  </h3>
                  <ul className="space-y-1.5">
                    {activeAdvice.advice.insights.map((item, i) => (
                      <li
                        key={i}
                        className="p-3 rounded-xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 text-xs leading-relaxed"
                      >
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#131014] dark:text-white flex items-center gap-1.5">
                  <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
                  {tr('Ajustes prácticos sugeridos', 'Actionable adjustments')}
                </h3>
                <ul className="space-y-2">
                  {activeAdvice.advice.actionableTips.map((tip, i) => (
                    <li
                      key={i}
                      className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs leading-relaxed flex items-start gap-2.5"
                    >
                      <span className="h-5 w-5 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] text-[10px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                        {i + 1}
                      </span>
                      <span className="text-[#131014] dark:text-zinc-100">{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
