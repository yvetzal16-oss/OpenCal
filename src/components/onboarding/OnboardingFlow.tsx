import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ExternalLink,
  Flame,
  KeyRound,
  Loader2,
  RefreshCw,
  Sparkles,
  Target,
  Upload,
} from 'lucide-react';
import type { ActivityLevel, DietStyle, Gender, GoalType, UserGoals, UserProfile } from '../../types/domain';
import {
  ACTIVITY_MULTIPLIERS,
  generateMetabolicPlan,
  toLocalDateString,
} from '../../core/metabolism/engine';
import {
  getAIAdapter,
  isQuotaErrorMessage,
  PROVIDER_PRESETS,
  type DiscoveredModel,
} from '../../core/ai';
import { formatLocalizedDate, useI18n } from '../../core/i18n';
import { platformBridge } from '../../core/platform/webLocalStorage';
import { useAppStore } from '../../store/useAppStore';
import { AppSelect } from '../common/AppSelect';
import { BirthDateInput } from '../common/BirthDateInput';
import { DecimalInput } from '../common/DecimalInput';
import { LanguageSwitcher } from '../common/LanguageSwitcher';
import { IntroTutorialModal } from '../tutorial/IntroTutorialModal';

const TOTAL_STEPS = 10;

export const OnboardingFlow: React.FC = () => {
  const {
    completeOnboarding,
    importBackupJson,
    apiSettings,
    saveApiKey,
    updateProviderSettings,
  } = useAppStore();
  const { locale, isEn, tr } = useI18n();

  const [step, setStep] = useState(0); // 0 = Welcome Screen, 1..9 = Onboarding steps
  const [showTutorial, setShowTutorial] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const [gender, setGender] = useState<Gender>('male');
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>('moderate');
  const [heightCm, setHeightCm] = useState(174);
  const [currentWeightKg, setCurrentWeightKg] = useState(76);
  const [birthDate, setBirthDate] = useState('1996-05-15');
  const [goalType, setGoalType] = useState<GoalType>('lose');
  const [targetWeightKg, setTargetWeightKg] = useState(70);
  const [weeklyRateKg, setWeeklyRateKg] = useState(0.5);
  const [dietStyle, setDietStyle] = useState<DietStyle>('balanced');
  const [addBurnedCalories, setAddBurnedCalories] = useState(false);
  const [rolloverEnabled, setRolloverEnabled] = useState(true);

  const [customCalories, setCustomCalories] = useState<number | null>(null);

  const [geminiKey, setGeminiKey] = useState('');
  const [geminiModel, setGeminiModel] = useState(PROVIDER_PRESETS.gemini.defaultModel);
  const [advancedGeminiMode, setAdvancedGeminiMode] = useState(false);
  const [customGeminiModel, setCustomGeminiModel] = useState(false);
  const [discoveredGeminiModels, setDiscoveredGeminiModels] = useState<DiscoveredModel[]>([]);
  const [loadingGeminiModels, setLoadingGeminiModels] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const plan = useMemo(
    () =>
      generateMetabolicPlan({
        gender,
        birthDate,
        heightCm,
        currentWeightKg,
        targetWeightKg: goalType === 'maintain' ? currentWeightKg : targetWeightKg,
        activityLevel,
        goalType,
        weeklyRateKg: goalType === 'maintain' ? 0 : weeklyRateKg,
        dietStyle,
      }),
    [gender, birthDate, heightCm, currentWeightKg, targetWeightKg, activityLevel, goalType, weeklyRateKg, dietStyle],
  );

  const effectiveCalories = customCalories ?? plan.caloriesTarget;
  const calorieScale = effectiveCalories / Math.max(1, plan.caloriesTarget);
  const effectiveProtein = Math.round(plan.proteinG * calorieScale);
  const effectiveCarbs = Math.round(plan.carbsG * calorieScale);
  const effectiveFat = Math.round(plan.fatG * calorieScale);

  const handleLoadGeminiModels = async () => {
    setLoadingGeminiModels(true);
    setTestResult(null);
    const geminiConfig = apiSettings.find((s) => s.provider === 'gemini') ?? apiSettings[0];
    try {
      const adapter = getAIAdapter('gemini');
      const list = await adapter.listModels(geminiConfig, geminiKey);
      setDiscoveredGeminiModels(list);
      setTestResult({
        ok: true,
        msg: tr(
          `${list.length} modelos compatibles cargados desde la API (filtrados sin imagen/audio/video).`,
          `${list.length} compatible models loaded from API (filtered to exclude image/audio/video).`,
        ),
      });
    } catch (err) {
      setTestResult({
        ok: false,
        msg:
          err instanceof Error
            ? err.message
            : tr('Error al consultar /models.', 'Error querying /models.'),
      });
    } finally {
      setLoadingGeminiModels(false);
    }
  };

  const handleTestGemini = async () => {
    setTesting(true);
    setTestResult(null);
    const geminiConfig = apiSettings.find((s) => s.provider === 'gemini') ?? apiSettings[0];
    const adapter = getAIAdapter('gemini');
    const res = await adapter.testConnection({ ...geminiConfig, modelName: geminiModel }, geminiKey);
    setTesting(false);
    if (res.ok) {
      setTestResult({
        ok: true,
        msg: tr(
          `Conexión exitosa con ${geminiModel} (${res.latencyMs} ms)`,
          `Connected successfully to ${geminiModel} (${res.latencyMs} ms)`,
        ),
      });
    } else {
      setTestResult({
        ok: false,
        msg: res.error ?? tr('Error al probar conexión.', 'Connection test failed.'),
      });
    }
  };

  const handleFinish = async () => {
    const geminiConfig = apiSettings.find((s) => s.provider === 'gemini') ?? apiSettings[0];
    if (geminiKey.trim()) {
      await saveApiKey(geminiConfig.secretKeyRef, geminiKey.trim());
    }
    await updateProviderSettings(geminiConfig.id, {
      modelName: geminiModel,
      isActive: true,
      lastTestStatus: testResult?.ok ? 'ok' : undefined,
      lastTestedAt: testResult ? new Date().toISOString() : undefined,
    });

    const now = new Date().toISOString();
    const profile: UserProfile = {
      displayName: tr('Usuario', 'User'),
      gender,
      birthDate,
      heightCm,
      startingWeightKg: currentWeightKg,
      currentWeightKg,
      targetWeightKg: goalType === 'maintain' ? currentWeightKg : targetWeightKg,
      activityLevel,
      activityMultiplier:
        activityLevel === 'custom' ? 1.5 : ACTIVITY_MULTIPLIERS[activityLevel],
      goalType,
      weeklyRateKg:
        goalType === 'maintain'
          ? 0
          : goalType === 'lose'
            ? -Math.abs(weeklyRateKg)
            : Math.abs(weeklyRateKg),
      dietStyle,
      unitSystem: 'metric',
      themeMode: 'light',
      locale,
      onboardingCompleted: true,
      createdAt: now,
      updatedAt: now,
    };

    const goals: UserGoals = {
      effectiveFrom: toLocalDateString(),
      caloriesTarget: effectiveCalories,
      proteinGTarget: effectiveProtein,
      carbsGTarget: effectiveCarbs,
      fatGTarget: effectiveFat,
      fiberGTarget: plan.fiberG,
      sugarGLimit: plan.sugarGLimit,
      sodiumMgLimit: plan.sodiumMgLimit,
      waterMlTarget: plan.waterMlTarget,
      stepsTarget: 10000,
      addBurnedCalories,
      burnedCaloriesFactor: 1.0,
      rolloverEnabled,
      rolloverCapKcal: 200,
      isManualOverride: customCalories !== null,
    };

    await completeOnboarding(profile, goals);
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      await importBackupJson(text);
    } catch (err) {
      setImportError(
        err instanceof Error
          ? err.message
          : tr(
              'No se pudo importar el archivo de respaldo JSON.',
              'Could not import the JSON backup file.',
            ),
      );
    }
    e.target.value = '';
  };

  const onboardingTotal = TOTAL_STEPS - 1;
  const progressPct = step > 0 ? (step / onboardingTotal) * 100 : 0;

  return (
    <div className="min-h-screen bg-[#F7F7F9] dark:bg-[#0B0B0D] flex items-center justify-center p-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))]">
      <div className="w-full max-w-lg bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 rounded-[28px] shadow-sm p-6 sm:p-8 flex flex-col min-h-[580px]">
        {step === 0 ? (
          <div className="flex items-center justify-end mb-2">
            <LanguageSwitcher compact />
          </div>
        ) : (
          <div className="flex items-center gap-3 mb-6">
            <button
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="h-10 w-10 rounded-full bg-[#F7F7F9] dark:bg-white/5 flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 transition"
              aria-label={tr('Volver', 'Back')}
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="flex-1 h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[#131014] dark:bg-white rounded-full transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="text-xs font-medium text-[#6B6B76] tabular-nums">
              {step}/{onboardingTotal}
            </span>
          </div>
        )}

        <div className="flex-1 flex flex-col justify-between gap-6">
          {step === 0 && (
            <div className="flex-1 flex flex-col items-center justify-center text-center space-y-6 py-4">
              <img
                src="/opencal-icon.svg"
                alt="OpenCal"
                className="h-24 w-24 rounded-[26px] shadow-lg ring-1 ring-black/10 dark:ring-white/10"
              />
              <div className="space-y-2.5 max-w-sm">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-xs font-semibold">
                  <Sparkles className="h-3.5 w-3.5" />
                  {tr('100% Gratis · Local-First · BYOK', '100% Free · Local-First · BYOK')}
                </div>
                <h1 className="text-4xl font-extrabold tracking-tight">OpenCal</h1>
                <p className="text-sm text-[#6B6B76] dark:text-zinc-400 leading-relaxed">
                  {tr(
                    'Tu contador de calorías con IA, 100% gratis, sin suscripciones y con tus datos solo en tu dispositivo.',
                    'Your AI calorie counter — 100% free, no subscriptions, with your data stored only on your device.',
                  )}
                </p>
              </div>
              {importError && (
                <p className="text-xs font-medium text-[#E85D5D] bg-red-500/10 px-3.5 py-2 rounded-xl">
                  {importError}
                </p>
              )}
              <input
                ref={backupInputRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={handleImportBackup}
              />
            </div>
          )}

          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-2xl font-bold tracking-tight">
                  {tr('Elige tu género', 'Choose your gender')}
                </h2>
                <p className="text-sm text-[#6B6B76] mt-1">
                  {tr(
                    'Se utiliza exclusivamente para calibrar tu Tasa Metabólica Basal (Mifflin-St Jeor).',
                    'Used solely to calibrate your Basal Metabolic Rate (Mifflin-St Jeor).',
                  )}
                </p>
              </div>
              <div className="space-y-3">
                {(
                  [
                    ['male', tr('Hombre', 'Male')],
                    ['female', tr('Mujer', 'Female')],
                    ['other', tr('Otro / Neutro', 'Other / Neutral')],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    onClick={() => setGender(val)}
                    className={`w-full text-left px-5 py-4 rounded-2xl border font-semibold transition flex items-center justify-between ${
                      gender === val
                        ? 'bg-[#131014] text-white border-[#131014] dark:bg-white dark:text-[#131014]'
                        : 'bg-[#F7F7F9] dark:bg-white/5 border-transparent hover:border-black/15'
                    }`}
                  >
                    <span>{label}</span>
                    {gender === val && <Check className="h-4 w-4" />}
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-2xl font-bold tracking-tight">
                  {tr(
                    '¿Cuántos entrenamientos haces por semana?',
                    'How many workouts do you do per week?',
                  )}
                </h2>
                <p className="text-sm text-[#6B6B76] mt-1">
                  {tr(
                    'Determina tu factor de gasto energético diario (TDEE).',
                    'Determines your Total Daily Energy Expenditure (TDEE) factor.',
                  )}
                </p>
              </div>
              <div className="space-y-3">
                {(
                  [
                    [
                      'low',
                      tr('0–2 entrenamientos', '0–2 workouts'),
                      tr('Actividad ligera o sedentaria', 'Light or sedentary activity'),
                    ],
                    [
                      'moderate',
                      tr('3–5 entrenamientos', '3–5 workouts'),
                      tr('Entrenamiento regular cada semana', 'Regular weekly training'),
                    ],
                    [
                      'high',
                      tr('6+ entrenamientos', '6+ workouts'),
                      tr('Atleta dedicado o trabajo muy activo', 'Dedicated athlete or very active job'),
                    ],
                  ] as const
                ).map(([val, title, sub]) => (
                  <button
                    key={val}
                    onClick={() => setActivityLevel(val)}
                    className={`w-full text-left px-5 py-4 rounded-2xl border transition flex items-center justify-between ${
                      activityLevel === val
                        ? 'bg-[#131014] text-white border-[#131014] dark:bg-white dark:text-[#131014]'
                        : 'bg-[#F7F7F9] dark:bg-white/5 border-transparent hover:border-black/15'
                    }`}
                  >
                    <div>
                      <div className="font-semibold">{title}</div>
                      <div
                        className={`text-xs mt-0.5 ${
                          activityLevel === val ? 'opacity-80' : 'text-[#6B6B76]'
                        }`}
                      >
                        {sub}
                      </div>
                    </div>
                    {activityLevel === val && <Check className="h-4 w-4" />}
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-2xl font-bold tracking-tight">
                  {tr('Tus medidas actuales', 'Your current measurements')}
                </h2>
                <p className="text-sm text-[#6B6B76] mt-1">
                  {tr(
                    'Calcularemos tu IMC, metabolismo base y meta de agua.',
                    'We will calculate your BMI, basal metabolism, and water goal.',
                  )}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-[#6B6B76]">
                    {tr('Altura (cm)', 'Height (cm)')}
                  </span>
                  <DecimalInput
                    min={100}
                    max={250}
                    allowDecimal={false}
                    value={heightCm}
                    onChangeValue={(v) => setHeightCm(v)}
                    className="w-full px-4 py-3.5 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 font-bold text-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-[#131014] dark:focus:ring-white"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-xs font-semibold text-[#6B6B76]">
                    {tr('Peso actual (kg)', 'Current weight (kg)')}
                  </span>
                  <DecimalInput
                    min={30}
                    max={300}
                    allowDecimal={true}
                    value={currentWeightKg}
                    onChangeValue={(v) => {
                      setCurrentWeightKg(v);
                      if (goalType === 'maintain') setTargetWeightKg(v);
                    }}
                    className="w-full px-4 py-3.5 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 font-bold text-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-[#131014] dark:focus:ring-white"
                  />
                </label>
              </div>
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-[#6B6B76] block">
                  {tr('Fecha de nacimiento (Día / Mes / Año)', 'Date of birth (Day / Month / Year)')}
                </span>
                <BirthDateInput value={birthDate} onChange={setBirthDate} />
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-2xl font-bold tracking-tight">
                  {tr('¿Cuál es tu objetivo principal?', 'What is your main goal?')}
                </h2>
                <p className="text-sm text-[#6B6B76] mt-1">
                  {tr(
                    'Esto define si aplicamos déficit, mantenimiento o superávit calórico.',
                    'This sets whether we apply a calorie deficit, maintenance, or surplus.',
                  )}
                </p>
              </div>
              <div className="space-y-3">
                {(
                  [
                    [
                      'lose',
                      tr('Perder peso', 'Lose weight'),
                      tr(
                        'Déficit sostenible preservando masa muscular',
                        'Sustainable deficit while preserving muscle mass',
                      ),
                    ],
                    [
                      'maintain',
                      tr('Mantener mi peso', 'Maintain weight'),
                      tr(
                        'Equilibrio calórico y control de macros',
                        'Calorie balance and macro control',
                      ),
                    ],
                    [
                      'gain',
                      tr('Ganar músculo', 'Gain muscle'),
                      tr(
                        'Superávit controlado para hipertrofia',
                        'Controlled surplus for lean muscle growth',
                      ),
                    ],
                  ] as const
                ).map(([val, title, sub]) => (
                  <button
                    key={val}
                    onClick={() => {
                      setGoalType(val);
                      if (val === 'lose' && targetWeightKg >= currentWeightKg) {
                        setTargetWeightKg(Math.max(40, Number((currentWeightKg - 5).toFixed(1))));
                      } else if (val === 'gain' && targetWeightKg <= currentWeightKg) {
                        setTargetWeightKg(Number((currentWeightKg + 5).toFixed(1)));
                      } else if (val === 'maintain') {
                        setTargetWeightKg(currentWeightKg);
                      }
                    }}
                    className={`w-full text-left px-5 py-4 rounded-2xl border transition flex items-center justify-between ${
                      goalType === val
                        ? 'bg-[#131014] text-white border-[#131014] dark:bg-white dark:text-[#131014]'
                        : 'bg-[#F7F7F9] dark:bg-white/5 border-transparent hover:border-black/15'
                    }`}
                  >
                    <div>
                      <div className="font-semibold">{title}</div>
                      <div
                        className={`text-xs mt-0.5 ${
                          goalType === val ? 'opacity-80' : 'text-[#6B6B76]'
                        }`}
                      >
                        {sub}
                      </div>
                    </div>
                    {goalType === val && <Check className="h-4 w-4" />}
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-bold tracking-tight">
                  {goalType === 'maintain'
                    ? tr('Confirma tu peso de mantenimiento', 'Confirm your maintenance weight')
                    : tr('Peso objetivo y ritmo semanal', 'Target weight & weekly pace')}
                </h2>
                <p className="text-sm text-[#6B6B76] mt-1">
                  {tr(
                    'Un ritmo entre 0.4 y 0.8 kg/semana es el más sostenible a largo plazo.',
                    'A pace between 0.4 and 0.8 kg/week is the most sustainable long-term.',
                  )}
                </p>
              </div>
              <div className="p-5 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-[#6B6B76]">
                    {tr('Peso objetivo', 'Target weight')}
                  </span>
                  <div className="flex items-center gap-2">
                    <DecimalInput
                      min={35}
                      max={250}
                      allowDecimal={true}
                      disabled={goalType === 'maintain'}
                      value={goalType === 'maintain' ? currentWeightKg : targetWeightKg}
                      onChangeValue={(v) => setTargetWeightKg(v)}
                      className="w-24 text-right px-3 py-2 rounded-xl bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 font-bold tabular-nums disabled:opacity-50"
                    />
                    <span className="font-semibold text-sm">kg</span>
                  </div>
                </div>
                {goalType !== 'maintain' && (
                  <div className="space-y-2 pt-2 border-t border-black/5 dark:border-white/10">
                    <div className="flex items-center justify-between text-sm flex-wrap gap-1">
                      <span className="text-[#6B6B76]">{tr('Velocidad semanal', 'Weekly pace')}</span>
                      <span className="font-bold tabular-nums">
                        {weeklyRateKg.toFixed(1)} {tr('kg / semana', 'kg / week')}
                        {weeklyRateKg >= 0.4 && weeklyRateKg <= 0.8 && (
                          <span className="ml-2 text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                            {tr('Recomendado', 'Recommended')}
                          </span>
                        )}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1.2}
                      step={0.1}
                      value={weeklyRateKg}
                      onChange={(e) => setWeeklyRateKg(Number(e.target.value))}
                      className="w-full accent-[#131014] dark:accent-white"
                    />
                    <div className="flex justify-between text-[11px] text-[#6B6B76]">
                      <span>{tr('Suave (0.1 kg)', 'Gentle (0.1 kg)')}</span>
                      <span>{tr('Óptimo (0.5 kg)', 'Optimal (0.5 kg)')}</span>
                      <span>{tr('Rápido (1.2 kg)', 'Fast (1.2 kg)')}</span>
                    </div>
                  </div>
                )}
              </div>
              {plan.estimatedGoalDate && (
                <div className="flex items-center gap-3 p-4 rounded-2xl bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 text-sm">
                  <Target className="h-5 w-5 shrink-0" />
                  <span>
                    {tr('Proyección estimada: alcanzarás', 'Estimated projection: you will reach')}{' '}
                    <strong>{targetWeightKg} kg</strong> {tr('alrededor del', 'around')}{' '}
                    <strong>{formatLocalizedDate(plan.estimatedGoalDate, locale)}</strong>.
                  </span>
                </div>
              )}
            </div>
          )}

          {step === 6 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-2xl font-bold tracking-tight">
                  {tr('Estilo de alimentación', 'Diet style')}
                </h2>
                <p className="text-sm text-[#6B6B76] mt-1">
                  {tr(
                    'Ajusta automáticamente el reparto de Proteína, Carbohidratos y Grasas.',
                    'Automatically tunes your Protein, Carbs, and Fat split.',
                  )}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    ['balanced', tr('Clásica / Balanceada', 'Classic / Balanced'), tr('30% P · 40% C · 30% G', '30% P · 40% C · 30% F')],
                    ['high_protein', tr('Alta en Proteína', 'High Protein'), tr('35% P · 40% C · 25% G', '35% P · 40% C · 25% F')],
                    ['keto', tr('Keto / Baja en Carbos', 'Keto / Low Carb'), tr('25% P · 5% C · 70% G', '25% P · 5% C · 70% F')],
                    ['pescatarian', tr('Pescetariana', 'Pescatarian'), tr('25% P · 45% C · 30% G', '25% P · 45% C · 30% F')],
                    ['vegetarian', tr('Vegetariana', 'Vegetarian'), tr('25% P · 45% C · 30% G', '25% P · 45% C · 30% F')],
                    ['vegan', tr('Vegana', 'Vegan'), tr('22% P · 53% C · 25% G', '22% P · 53% C · 25% F')],
                  ] as const
                ).map(([val, label, ratio]) => (
                  <button
                    key={val}
                    onClick={() => setDietStyle(val)}
                    className={`text-left p-4 rounded-2xl border transition ${
                      dietStyle === val
                        ? 'bg-[#131014] text-white border-[#131014] dark:bg-white dark:text-[#131014]'
                        : 'bg-[#F7F7F9] dark:bg-white/5 border-transparent hover:border-black/15'
                    }`}
                  >
                    <div className="font-semibold text-sm">{label}</div>
                    <div
                      className={`text-[11px] mt-1 tabular-nums ${
                        dietStyle === val ? 'opacity-80' : 'text-[#6B6B76]'
                      }`}
                    >
                      {ratio}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 7 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-2xl font-bold tracking-tight">
                  {tr('Flexibilidad del presupuesto diario', 'Daily budget flexibility')}
                </h2>
                <p className="text-sm text-[#6B6B76] mt-1">
                  {tr(
                    'Puedes cambiar estas reglas cuando quieras en Configuración.',
                    'You can change these rules anytime in Settings.',
                  )}
                </p>
              </div>
              <div className="space-y-3">
                <label className="flex items-start justify-between gap-4 p-4 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 cursor-pointer">
                  <div>
                    <div className="font-semibold text-sm">
                      {tr('Calorías acumulables (Rollover)', 'Rollover Calories')}
                    </div>
                    <p className="text-xs text-[#6B6B76] mt-0.5">
                      {tr(
                        'Transfiere hasta 200 kcal no consumidas de ayer al presupuesto de hoy.',
                        "Carry over up to 200 unused kcal from yesterday into today's budget.",
                      )}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={rolloverEnabled}
                    onChange={(e) => setRolloverEnabled(e.target.checked)}
                    className="mt-1 h-5 w-5 accent-[#131014] dark:accent-white"
                  />
                </label>
                <label className="flex items-start justify-between gap-4 p-4 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 cursor-pointer">
                  <div>
                    <div className="font-semibold text-sm">
                      {tr('Sumar calorías quemadas por ejercicio', 'Add burned exercise calories')}
                    </div>
                    <p className="text-xs text-[#6B6B76] mt-0.5">
                      {tr(
                        'Aumenta tu meta diaria cuando registras entrenamientos.',
                        'Increases your daily budget whenever you log workouts.',
                      )}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={addBurnedCalories}
                    onChange={(e) => setAddBurnedCalories(e.target.checked)}
                    className="mt-1 h-5 w-5 accent-[#131014] dark:accent-white"
                  />
                </label>
              </div>
            </div>
          )}

          {step === 8 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-2xl font-bold tracking-tight">
                  {tr('Tu plan personalizado está listo', 'Your custom plan is ready')}
                </h2>
                <p className="text-sm text-[#6B6B76] mt-1">
                  {tr('TMB', 'BMR')}: <strong className="tabular-nums">{plan.bmr} kcal</strong> · TDEE:{' '}
                  <strong className="tabular-nums">{plan.tdee} kcal</strong>
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Flame className="h-5 w-5" />
                    <span className="font-semibold">{tr('Meta Diaria', 'Daily Goal')}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1000}
                      max={6000}
                      step={50}
                      value={effectiveCalories}
                      onChange={(e) => setCustomCalories(Number(e.target.value) || plan.caloriesTarget)}
                      className="w-24 text-right px-3 py-1.5 rounded-xl bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 font-extrabold text-xl tabular-nums"
                    />
                    <span className="text-xs font-semibold text-[#6B6B76]">kcal</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 pt-2 border-t border-black/5 dark:border-white/10">
                  <div className="p-3 rounded-xl bg-white dark:bg-[#16161A] text-center">
                    <div className="text-xs text-[#E85D5D] font-semibold">
                      {tr('Proteína', 'Protein')}
                    </div>
                    <div className="text-lg font-extrabold tabular-nums mt-0.5">{effectiveProtein}g</div>
                  </div>
                  <div className="p-3 rounded-xl bg-white dark:bg-[#16161A] text-center">
                    <div className="text-xs text-[#E89B48] font-semibold">
                      {tr('Carbos', 'Carbs')}
                    </div>
                    <div className="text-lg font-extrabold tabular-nums mt-0.5">{effectiveCarbs}g</div>
                  </div>
                  <div className="p-3 rounded-xl bg-white dark:bg-[#16161A] text-center">
                    <div className="text-xs text-[#4A90E2] font-semibold">
                      {tr('Grasas', 'Fat')}
                    </div>
                    <div className="text-lg font-extrabold tabular-nums mt-0.5">{effectiveFat}g</div>
                  </div>
                </div>

                <div className="flex justify-between text-xs text-[#6B6B76] pt-1">
                  <span>{tr('Fibra:', 'Fiber:')} {plan.fiberG}g</span>
                  <span>{tr('Agua:', 'Water:')} {(plan.waterMlTarget / 1000).toFixed(1)}L</span>
                  <span>{tr('Sodio máx:', 'Max sodium:')} {plan.sodiumMgLimit}mg</span>
                </div>
              </div>

              {plan.safetyFloorApplied && (
                <p className="text-xs text-amber-700 dark:text-amber-400 bg-amber-500/10 p-3 rounded-xl">
                  {tr(
                    'Se aplicó el piso de seguridad calórica para proteger tu metabolismo.',
                    'A minimum safe calorie floor was applied to protect your metabolism.',
                  )}
                </p>
              )}
            </div>
          )}

          {step === 9 && (
            <div className="space-y-5">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 mb-1">
                  <KeyRound className="h-3.5 w-3.5" />
                  {tr('Paso Final (Sin tarjeta de crédito)', 'Final Step (No credit card required)')}
                </div>
                <h2 className="text-2xl font-bold tracking-tight">
                  {tr('Conecta tu API gratuita de Gemini', 'Connect your free Gemini API')}
                </h2>
                <p className="text-sm text-[#6B6B76] mt-1">
                  {tr(
                    'En lugar de cobrarte una suscripción, OpenCal usa tu propia API Key de Google AI Studio (tier gratuito). Se guarda únicamente en tu dispositivo.',
                    'Instead of charging a subscription, OpenCal uses your own free-tier Google AI Studio API Key. It stays exclusively on your device.',
                  )}
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold">
                    {tr('¿No tienes clave todavía? (toma 20 segundos)', "Don't have a key yet? (takes 20 seconds)")}
                  </span>
                  <button
                    type="button"
                    onClick={() => platformBridge.openExternalUrl(PROVIDER_PRESETS.gemini.keyUrl)}
                    className="inline-flex items-center gap-1 font-semibold text-[#4A90E2] hover:underline shrink-0"
                  >
                    {tr('Abrir AI Studio', 'Open AI Studio')} <ExternalLink className="h-3 w-3" />
                  </button>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#6B6B76]">Gemini API Key</span>
                  <input
                    type="password"
                    placeholder="AIzaSy..."
                    value={geminiKey}
                    onChange={(e) => setGeminiKey(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#131014] dark:focus:ring-white"
                  />
                </label>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#6B6B76]">{tr('Modelo', 'Model')}</span>
                    <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                      {advancedGeminiMode
                        ? tr('Modo avanzado', 'Advanced mode')
                        : tr('Lista verificada', 'Verified list')}
                    </span>
                  </div>
                  <AppSelect
                    value={advancedGeminiMode && customGeminiModel ? '__custom__' : geminiModel}
                    onChange={(val) => {
                      if (val === '__custom__') {
                        setCustomGeminiModel(true);
                      } else {
                        setCustomGeminiModel(false);
                        setGeminiModel(val);
                      }
                    }}
                    options={
                      advancedGeminiMode
                        ? [
                            ...PROVIDER_PRESETS.gemini.curatedModels.map((m) => ({
                              value: m.id,
                              label: m.label,
                              description: isEn ? m.descriptionEn : m.description,
                              group: tr('Verificados (Gratis)', 'Verified (Free)'),
                            })),
                            ...discoveredGeminiModels
                              .filter(
                                (m) =>
                                  !PROVIDER_PRESETS.gemini.curatedModels.some((c) => c.id === m.id),
                              )
                              .map((m) => ({
                                value: m.id,
                                label: m.label,
                                group: tr(
                                  'Catálogo de la API (filtrado)',
                                  'API Catalog (filtered)',
                                ),
                              })),
                            {
                              value: '__custom__',
                              label: tr(
                                '✏️ Modelo personalizado (escribir ID manual)...',
                                '✏️ Custom model (enter manual ID)...',
                              ),
                              group: tr('Personalizado', 'Custom'),
                            },
                          ]
                        : PROVIDER_PRESETS.gemini.curatedModels.map((m) => ({
                            value: m.id,
                            label: m.label,
                            description: isEn ? m.descriptionEn : m.description,
                          }))
                    }
                    buttonClassName="bg-white dark:bg-[#16161A]"
                  />
                </div>

                <div className="p-3 rounded-xl bg-white/70 dark:bg-[#16161A]/70 border border-[#EBEBF0] dark:border-white/10 space-y-2.5">
                  <div className="flex items-start justify-between gap-2.5">
                    <p className="text-[11px] text-[#6B6B76] dark:text-zinc-400 leading-relaxed">
                      {isEn ? (
                        <>
                          By default we only show the best verified, free-tier compatible models.
                          Have a paid API or want a newer model (like Gemini 4 Neon or another
                          specific ID)? Turn on{' '}
                          <strong className="text-[#131014] dark:text-zinc-200">
                            Advanced mode
                          </strong>{' '}
                          to enter its ID manually or load the full catalog.
                        </>
                      ) : (
                        <>
                          Por defecto mostramos solo los mejores modelos verificados y compatibles
                          con capa gratuita. ¿Tienes una API de pago o quieres usar un modelo más
                          nuevo (como Gemini 4 Neon u otro específico)? Activa el{' '}
                          <strong className="text-[#131014] dark:text-zinc-200">
                            Modo avanzado
                          </strong>{' '}
                          para escribir su ID manualmente o cargar todo el catálogo.
                        </>
                      )}
                    </p>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={advancedGeminiMode}
                      onClick={() => {
                        const next = !advancedGeminiMode;
                        setAdvancedGeminiMode(next);
                        if (!next) {
                          setCustomGeminiModel(false);
                          if (
                            !PROVIDER_PRESETS.gemini.curatedModels.some((c) => c.id === geminiModel)
                          ) {
                            setGeminiModel(PROVIDER_PRESETS.gemini.defaultModel);
                          }
                        }
                      }}
                      className="shrink-0 flex items-center gap-1.5 pt-0.5"
                    >
                      <span className="text-[11px] font-bold text-[#131014] dark:text-zinc-200 whitespace-nowrap">
                        {tr('Modo avanzado', 'Advanced mode')}
                      </span>
                      <span
                        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                          advancedGeminiMode
                            ? 'bg-[#131014] dark:bg-emerald-500'
                            : 'bg-black/15 dark:bg-white/15'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                            advancedGeminiMode ? 'translate-x-4.5' : 'translate-x-1'
                          }`}
                        />
                      </span>
                    </button>
                  </div>

                  {advancedGeminiMode && (
                    <div className="pt-2 border-t border-black/5 dark:border-white/10 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={loadingGeminiModels || !geminiKey.trim()}
                          onClick={handleLoadGeminiModels}
                          className="px-3 py-1.5 rounded-full bg-white dark:bg-[#1E1E24] border border-[#EBEBF0] dark:border-white/15 text-[11px] font-semibold hover:bg-black/5 disabled:opacity-40 inline-flex items-center gap-1.5"
                        >
                          {loadingGeminiModels ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <RefreshCw className="h-3 w-3" />
                          )}
                          {tr('Cargar todos los modelos de la API', 'Load all API models')}
                        </button>
                        {!customGeminiModel && (
                          <button
                            type="button"
                            onClick={() => setCustomGeminiModel(true)}
                            className="px-3 py-1.5 rounded-full bg-white dark:bg-[#1E1E24] border border-[#EBEBF0] dark:border-white/15 text-[11px] font-semibold hover:bg-black/5"
                          >
                            {tr('✏️ Escribir ID manual', '✏️ Enter manual ID')}
                          </button>
                        )}
                      </div>

                      {customGeminiModel && (
                        <input
                          type="text"
                          placeholder={tr('Ej. gemini-4-neon', 'e.g. gemini-4-neon')}
                          value={geminiModel}
                          onChange={(e) => setGeminiModel(e.target.value.trim())}
                          className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 text-sm font-mono"
                        />
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    disabled={testing || !geminiKey.trim()}
                    onClick={handleTestGemini}
                    className="px-4 py-2 rounded-full bg-white dark:bg-white/10 border border-[#EBEBF0] dark:border-white/10 text-xs font-semibold hover:bg-black/5 disabled:opacity-40 inline-flex items-center gap-1.5"
                  >
                    {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                    {tr('Probar conexión', 'Test connection')}
                  </button>
                  {testResult && (
                    <div
                      className={`p-2.5 rounded-xl text-xs font-medium break-words space-y-2 ${
                        testResult.ok
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                          : 'bg-red-500/10 text-[#E85D5D] font-mono'
                      }`}
                    >
                      <div>{testResult.msg}</div>
                      {!testResult.ok &&
                        isQuotaErrorMessage(testResult.msg) &&
                        geminiModel !== PROVIDER_PRESETS.gemini.quotaFallbackModel && (
                          <div className="font-sans pt-1 space-y-1.5">
                            <p className="text-[11px] text-[#131014] dark:text-zinc-200">
                              {tr(
                                'Este modelo no tiene cuota gratuita disponible en tu cuenta.',
                                'This model has no free quota available on your account.',
                              )}
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setGeminiModel(PROVIDER_PRESETS.gemini.quotaFallbackModel);
                                setCustomGeminiModel(false);
                                setTestResult(null);
                              }}
                              className="px-3 py-1.5 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] text-xs font-semibold"
                            >
                              {tr(
                                `Cambiar a ${PROVIDER_PRESETS.gemini.quotaFallbackModel} (Mayor cuota gratis)`,
                                `Switch to ${PROVIDER_PRESETS.gemini.quotaFallbackModel} (Higher free quota)`,
                              )}
                            </button>
                          </div>
                        )}
                    </div>
                  )}
                </div>
              </div>
              <p className="text-[11px] text-[#6B6B76]">
                {isEn ? (
                  <>
                    You can also configure <strong>OpenRouter (free)</strong>,{' '}
                    <strong>Groq</strong>, or <strong>local Ollama</strong> in Settings (100% free).
                  </>
                ) : (
                  <>
                    También podrás configurar <strong>OpenRouter (free)</strong>,{' '}
                    <strong>Groq</strong> u <strong>Ollama local</strong> en Ajustes (100% gratis).
                  </>
                )}
              </p>
            </div>
          )}

          <div className="pt-4 space-y-2.5">
            {step === 0 ? (
              <>
                <button
                  onClick={() => setShowTutorial(true)}
                  className="w-full py-4 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] font-semibold text-sm hover:opacity-90 transition flex items-center justify-center gap-2"
                >
                  <span>{tr('Comenzar', 'Get Started')}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => backupInputRef.current?.click()}
                  className="w-full py-3 rounded-full text-xs font-semibold text-[#6B6B76] dark:text-zinc-400 hover:text-[#131014] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition inline-flex items-center justify-center gap-1.5"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {tr('Ya tengo un respaldo (Importar JSON)', 'I already have a backup (Import JSON)')}
                </button>
              </>
            ) : step < TOTAL_STEPS - 1 ? (
              <button
                onClick={() => setStep((s) => s + 1)}
                className="w-full py-4 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] font-semibold text-sm hover:opacity-90 transition flex items-center justify-center gap-2"
              >
                <span>{tr('Continuar', 'Continue')}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                onClick={handleFinish}
                className="w-full py-4 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] font-semibold text-sm hover:opacity-90 transition"
              >
                {geminiKey.trim()
                  ? tr('Guardar clave y entrar al Dashboard', 'Save key & enter Dashboard')
                  : tr('Entrar al Dashboard (configurar IA después)', 'Enter Dashboard (set up AI later)')}
              </button>
            )}
          </div>
        </div>
      </div>

      <IntroTutorialModal
        open={showTutorial}
        mode="onboarding"
        onComplete={() => {
          setShowTutorial(false);
          setStep(1);
        }}
        onSkip={() => {
          setShowTutorial(false);
          setStep(1);
        }}
      />
    </div>
  );
};
