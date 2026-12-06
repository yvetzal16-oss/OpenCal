import { create } from 'zustand';
import type {
  ApiSettings,
  AppDataDump,
  BarcodeProduct,
  ExerciseLog,
  MealCategory,
  MealItem,
  MealLog,
  SavedFood,
  ThemeMode,
  UserGoals,
  UserProfile,
  WaterLog,
  WeightLog,
} from '../types/domain';
import {
  buildDefaultGoals,
  recalculateMealTotals,
  scaleIngredientByGrams,
  toLocalDateString,
} from '../core/metabolism/engine';
import {
  buildDemoMealAnalysis,
  createDefaultApiSettings,
  formatShortModelName,
  getAIAdapter,
  migrateApiSettings,
} from '../core/ai';
import { normalizeIngredients } from '../core/ai/schema';
import { compressImageFile, extractBase64FromDataUrl } from '../core/ai/imageUtils';
import { computeBarcodeHealthScore, lookupBarcodeOpenFoodFacts } from '../core/nutrition/openFoodFacts';
import { platformBridge } from '../core/platform/webLocalStorage';
import {
  detectSystemLocale,
  LOCALE_STORAGE_REF,
  normalizeLocale,
  type AppLocale,
} from '../core/i18n';

export interface AppToast {
  id: string;
  message: string;
  tone: 'info' | 'warning' | 'success';
}

export type AnalysisStage = 'preparing' | 'sending' | 'waiting' | 'retrying' | 'saving';

export interface MealAnalysisProgress {
  stage: AnalysisStage;
  percent: number; // 0..100
}

const ANALYSIS_TIMEOUT_MS = 55_000;
const activeAnalysisControllers = new Map<string, AbortController>();
const activeAnalysisIntervals = new Map<string, number>();
const activeAnalysisTimeouts = new Map<string, number>();
const cancelledAnalysisIds = new Set<string>();

function clearAnalysisTimersAndController(mealId: string) {
  const intervalId = activeAnalysisIntervals.get(mealId);
  if (intervalId !== undefined) {
    window.clearInterval(intervalId);
    activeAnalysisIntervals.delete(mealId);
  }
  const timeoutId = activeAnalysisTimeouts.get(mealId);
  if (timeoutId !== undefined) {
    window.clearTimeout(timeoutId);
    activeAnalysisTimeouts.delete(mealId);
  }
  activeAnalysisControllers.delete(mealId);
}

let toastTimer: number | null = null;

interface AppState {
  hydrated: boolean;
  locale: AppLocale;
  selectedDate: string;
  toast: AppToast | null;
  analysisProgress: Record<string, MealAnalysisProgress>;
  profile: UserProfile | null;
  goals: UserGoals | null;
  apiSettings: ApiSettings[];
  apiKeys: Record<string, string>; // In-memory cache loaded from PlatformVault
  meals: MealLog[];
  savedFoods: SavedFood[];
  exercises: ExerciseLog[];
  weights: WeightLog[];
  waterLogs: WaterLog[];
  barcodeCache: Record<string, BarcodeProduct>;

  hydrate: () => Promise<void>;
  persist: () => Promise<void>;
  exportBackupJson: () => string;
  importBackupJson: (jsonText: string) => Promise<void>;
  resetAllData: () => Promise<void>;

  setSelectedDate: (dateStr: string) => void;
  setLocale: (locale: AppLocale) => Promise<void>;
  showToast: (message: string, tone?: 'info' | 'warning' | 'success') => void;
  clearToast: () => void;

  completeOnboarding: (profile: UserProfile, goals: UserGoals) => Promise<void>;
  updateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  updateGoals: (patch: Partial<UserGoals>) => Promise<void>;
  recalculateGoalsFromProfile: () => Promise<void>;
  setThemeMode: (mode: ThemeMode) => Promise<void>;

  setActiveProvider: (settingsId: string) => Promise<void>;
  updateProviderSettings: (settingsId: string, patch: Partial<ApiSettings>) => Promise<void>;
  saveApiKey: (secretKeyRef: string, apiKey: string) => Promise<void>;
  getActiveProvider: () => { config: ApiSettings; apiKey: string };

  analyzePhotoMeal: (params: {
    file: Blob;
    mode: 'scan_food' | 'food_label';
    foodDescription?: string;
    userContext?: string;
    logDate?: string;
    useDemo?: boolean;
  }) => Promise<string>;
  analyzeTextMeal: (params: {
    description: string;
    sourceType?: 'text' | 'voice';
    logDate?: string;
    useDemo?: boolean;
  }) => Promise<string>;
  logBarcodeMeal: (barcode: string, logDate?: string) => Promise<MealLog>;
  logManualMeal: (params: {
    mealName: string;
    mealCategory: MealCategory;
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG?: number;
    sugarG?: number;
    sodiumMg?: number;
    logDate?: string;
  }) => Promise<string>;
  fixMealWithAI: (mealId: string, fixInstruction: string) => Promise<void>;
  undoMealFix: (mealId: string) => Promise<void>;
  updateMealMeta: (mealId: string, patch: Partial<Pick<MealLog, 'mealName' | 'mealCategory' | 'servings'>>) => Promise<void>;
  updateMealDirectTotals: (
    mealId: string,
    totals: { calories: number; proteinG: number; carbsG: number; fatG: number },
  ) => Promise<void>;
  updateMealItemGrams: (mealId: string, itemId: string, newGrams: number) => Promise<void>;
  addMealItem: (mealId: string, item: Omit<MealItem, 'id'>) => Promise<void>;
  removeMealItem: (mealId: string, itemId: string) => Promise<void>;
  cancelMealAnalysis: (mealId: string) => Promise<void>;
  deleteMeal: (mealId: string) => Promise<void>;
  duplicateMealToDate: (mealId: string, targetDate?: string) => Promise<string>;

  toggleBookmarkMeal: (mealId: string) => Promise<void>;
  logSavedFood: (savedFoodId: string, logDate?: string) => Promise<string>;
  deleteSavedFood: (savedFoodId: string) => Promise<void>;

  addWater: (amountMl: number, logDate?: string) => Promise<void>;
  addExercise: (exercise: Omit<ExerciseLog, 'id' | 'createdAt' | 'loggedAt'>) => Promise<void>;
  deleteExercise: (id: string) => Promise<void>;
  logWeight: (weightKg: number, logDate?: string, note?: string) => Promise<void>;
}

function applyThemeToDom(mode: ThemeMode) {
  const root = document.documentElement;
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const shouldDark = mode === 'dark' || (mode === 'system' && prefersDark);
  root.classList.toggle('dark', shouldDark);
}

export const useAppStore = create<AppState>((set, get) => ({
  hydrated: false,
  locale: detectSystemLocale(),
  selectedDate: toLocalDateString(),
  toast: null,
  analysisProgress: {},
  profile: null,
  goals: null,
  apiSettings: createDefaultApiSettings(),
  apiKeys: {},
  meals: [],
  savedFoods: [],
  exercises: [],
  weights: [],
  waterLogs: [],
  barcodeCache: {},

  hydrate: async () => {
    const dump = await platformBridge.storage.loadAll();
    const apiSettings = migrateApiSettings(dump?.apiSettings);

    const apiKeys: Record<string, string> = {};
    for (const s of apiSettings) {
      apiKeys[s.secretKeyRef] = await platformBridge.vault.getSecret(s.secretKeyRef);
    }

    const profile = dump?.profile ?? null;
    applyThemeToDom(profile?.themeMode ?? 'light');

    const storedLocale = await platformBridge.vault.getSecret(LOCALE_STORAGE_REF);
    const resolvedLocale: AppLocale = profile?.locale
      ? normalizeLocale(profile.locale)
      : storedLocale
        ? normalizeLocale(storedLocale)
        : detectSystemLocale();
    document.documentElement.lang = resolvedLocale;

    const rawMeals = dump?.meals ?? [];
    // Drop orphaned "analyzing" meals left over from a closed or crashed session
    const cleanedMeals = rawMeals.filter((m) => m.status !== 'analyzing');
    const hadOrphanAnalyzing = cleanedMeals.length !== rawMeals.length;

    set({
      hydrated: true,
      locale: resolvedLocale,
      profile,
      goals: dump?.goals ?? (profile ? buildDefaultGoals(profile) : null),
      apiSettings,
      apiKeys,
      meals: cleanedMeals,
      savedFoods: dump?.savedFoods ?? [],
      exercises: dump?.exercises ?? [],
      weights: dump?.weights ?? [],
      waterLogs: dump?.waterLogs ?? [],
      barcodeCache: dump?.barcodeCache ?? {},
    });

    if (hadOrphanAnalyzing) {
      await get().persist();
    }
  },

  persist: async () => {
    const s = get();
    const dump: AppDataDump = {
      version: 1,
      exportedAt: new Date().toISOString(),
      profile: s.profile,
      goals: s.goals,
      apiSettings: s.apiSettings,
      meals: s.meals,
      savedFoods: s.savedFoods,
      exercises: s.exercises,
      weights: s.weights,
      waterLogs: s.waterLogs,
      barcodeCache: s.barcodeCache,
    };
    await platformBridge.storage.saveAll(dump);
  },

  exportBackupJson: () => {
    const s = get();
    const dump: AppDataDump = {
      version: 1,
      exportedAt: new Date().toISOString(),
      profile: s.profile,
      goals: s.goals,
      apiSettings: s.apiSettings, // Never includes raw API keys
      meals: s.meals,
      savedFoods: s.savedFoods,
      exercises: s.exercises,
      weights: s.weights,
      waterLogs: s.waterLogs,
      barcodeCache: s.barcodeCache,
    };
    return JSON.stringify(dump, null, 2);
  },

  importBackupJson: async (jsonText: string) => {
    const parsed = JSON.parse(jsonText) as AppDataDump;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.meals)) {
      throw new Error(
        get().locale === 'en' ? 'Invalid backup file.' : 'Archivo de respaldo inválido.',
      );
    }
    const apiSettings = migrateApiSettings(parsed.apiSettings?.length ? parsed.apiSettings : get().apiSettings);
    const nextLocale = parsed.profile?.locale ? normalizeLocale(parsed.profile.locale) : get().locale;
    document.documentElement.lang = nextLocale;
    await platformBridge.vault.setSecret(LOCALE_STORAGE_REF, nextLocale);
    set({
      locale: nextLocale,
      profile: parsed.profile ?? null,
      goals: parsed.goals ?? null,
      apiSettings,
      meals: parsed.meals ?? [],
      savedFoods: parsed.savedFoods ?? [],
      exercises: parsed.exercises ?? [],
      weights: parsed.weights ?? [],
      waterLogs: parsed.waterLogs ?? [],
      barcodeCache: parsed.barcodeCache ?? {},
    });
    if (parsed.profile?.themeMode) applyThemeToDom(parsed.profile.themeMode);
    await get().persist();
  },

  resetAllData: async () => {
    await platformBridge.storage.clearAll();
    const apiSettings = createDefaultApiSettings();
    set({
      profile: null,
      goals: null,
      apiSettings,
      meals: [],
      savedFoods: [],
      exercises: [],
      weights: [],
      waterLogs: [],
      barcodeCache: {},
      selectedDate: toLocalDateString(),
    });
    applyThemeToDom('light');
  },

  setSelectedDate: (dateStr) => set({ selectedDate: dateStr }),

  setLocale: async (nextLocale) => {
    document.documentElement.lang = nextLocale;
    await platformBridge.vault.setSecret(LOCALE_STORAGE_REF, nextLocale);
    const current = get().profile;
    if (current) {
      set({
        locale: nextLocale,
        profile: { ...current, locale: nextLocale, updatedAt: new Date().toISOString() },
      });
      await get().persist();
    } else {
      set({ locale: nextLocale });
    }
  },

  showToast: (message, tone = 'info') => {
    if (toastTimer !== null) {
      window.clearTimeout(toastTimer);
    }
    const id = crypto.randomUUID();
    set({ toast: { id, message, tone } });
    toastTimer = window.setTimeout(() => {
      if (get().toast?.id === id) {
        set({ toast: null });
      }
      toastTimer = null;
    }, 6500);
  },

  clearToast: () => {
    if (toastTimer !== null) {
      window.clearTimeout(toastTimer);
      toastTimer = null;
    }
    set({ toast: null });
  },

  completeOnboarding: async (profile, goals) => {
    const today = toLocalDateString();
    const activeLocale = get().locale;
    const initialWeight: WeightLog = {
      id: crypto.randomUUID(),
      logDate: today,
      weightKg: profile.currentWeightKg,
      note: activeLocale === 'en' ? 'Starting weight' : 'Peso inicial',
      createdAt: new Date().toISOString(),
    };
    applyThemeToDom(profile.themeMode);
    set({
      profile: { ...profile, locale: activeLocale, onboardingCompleted: true },
      goals,
      weights: [initialWeight],
      selectedDate: today,
    });
    await get().persist();
  },

  updateProfile: async (patch) => {
    const current = get().profile;
    if (!current) return;
    const updated: UserProfile = {
      ...current,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    if (patch.themeMode) applyThemeToDom(patch.themeMode);
    set({ profile: updated });
    await get().persist();
  },

  updateGoals: async (patch) => {
    const current = get().goals;
    if (!current) return;
    set({ goals: { ...current, ...patch } });
    await get().persist();
  },

  recalculateGoalsFromProfile: async () => {
    const { profile, goals } = get();
    if (!profile) return;
    const fresh = buildDefaultGoals(profile);
    set({
      goals: {
        ...fresh,
        addBurnedCalories: goals?.addBurnedCalories ?? fresh.addBurnedCalories,
        burnedCaloriesFactor: goals?.burnedCaloriesFactor ?? fresh.burnedCaloriesFactor,
        rolloverEnabled: goals?.rolloverEnabled ?? fresh.rolloverEnabled,
        rolloverCapKcal: goals?.rolloverCapKcal ?? fresh.rolloverCapKcal,
      },
    });
    await get().persist();
  },

  setThemeMode: async (mode) => {
    applyThemeToDom(mode);
    const current = get().profile;
    if (current) {
      set({ profile: { ...current, themeMode: mode, updatedAt: new Date().toISOString() } });
      await get().persist();
    }
  },

  setActiveProvider: async (settingsId) => {
    set((state) => ({
      apiSettings: state.apiSettings.map((s) => ({ ...s, isActive: s.id === settingsId })),
    }));
    await get().persist();
  },

  updateProviderSettings: async (settingsId, patch) => {
    set((state) => ({
      apiSettings: state.apiSettings.map((s) => (s.id === settingsId ? { ...s, ...patch } : s)),
    }));
    await get().persist();
  },

  saveApiKey: async (secretKeyRef, apiKey) => {
    await platformBridge.vault.setSecret(secretKeyRef, apiKey);
    set((state) => ({
      apiKeys: { ...state.apiKeys, [secretKeyRef]: apiKey.trim() },
    }));
  },

  getActiveProvider: () => {
    const { apiSettings, apiKeys } = get();
    const active = apiSettings.find((s) => s.isActive) ?? apiSettings[0];
    return { config: active, apiKey: apiKeys[active.secretKeyRef] ?? '' };
  },

  analyzePhotoMeal: async ({ file, mode, foodDescription, userContext, logDate, useDemo }) => {
    const { config, apiKey } = get().getActiveProvider();
    const dateStr = logDate ?? get().selectedDate;
    const activeLocale = get().locale;
    const isEn = activeLocale === 'en';
    const nowIso = new Date().toISOString();
    const mealId = crypto.randomUUID();

    const setProgress = (stage: AnalysisStage, percent: number) => {
      if (cancelledAnalysisIds.has(mealId)) return;
      set((state) => ({
        analysisProgress: {
          ...state.analysisProgress,
          [mealId]: { stage, percent },
        },
      }));
    };

    const removeProgress = () => {
      set((state) => {
        if (!(mealId in state.analysisProgress)) return state;
        const next = { ...state.analysisProgress };
        delete next[mealId];
        return { analysisProgress: next };
      });
    };

    const combinedContextNote = [foodDescription?.trim(), userContext?.trim()]
      .filter(Boolean)
      .join(' | ');

    const optimisticMeal: MealLog = {
      id: mealId,
      logDate: dateStr,
      loggedAt: nowIso,
      sourceType: mode === 'food_label' ? 'food_label' : 'photo',
      status: 'analyzing',
      mealName:
        mode === 'food_label'
          ? isEn
            ? 'Reading nutrition label...'
            : 'Leyendo etiqueta nutricional...'
          : foodDescription?.trim()
            ? `${isEn ? 'Analyzing' : 'Analizando'}: ${foodDescription.trim().slice(0, 42)}`
            : isEn
              ? 'Analyzing meal...'
              : 'Analizando comida...',
      mealCategory: 'lunch',
      servings: 1,
      totalCalories: 0,
      totalProteinG: 0,
      totalCarbsG: 0,
      totalFatG: 0,
      totalFiberG: 0,
      totalSugarG: 0,
      totalSodiumMg: 0,
      detectedHiddenRisks: [],
      userContextNote: combinedContextNote || undefined,
      aiProviderUsed: useDemo ? 'demo' : config.provider,
      aiModelUsed: useDemo ? 'demo-simulator' : config.modelName,
      isBookmarked: false,
      items: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const controller = new AbortController();
    activeAnalysisControllers.set(mealId, controller);

    set((state) => ({
      meals: [optimisticMeal, ...state.meals],
      analysisProgress: {
        ...state.analysisProgress,
        [mealId]: { stage: 'preparing', percent: 18 },
      },
    }));
    await get().persist();

    (async () => {
      let timedOut = false;
      try {
        const compressed = await compressImageFile(file, config.maxImagePx, config.jpegQuality);
        if (cancelledAnalysisIds.has(mealId) || controller.signal.aborted) return;

        set((state) => ({
          meals: state.meals.map((m) =>
            m.id === mealId
              ? {
                  ...m,
                  imageDataUrl: compressed.dataUrl,
                  thumbDataUrl: compressed.thumbDataUrl,
                }
              : m,
          ),
        }));

        setProgress('sending', 45);

        // Abort hung requests after 55s so the optimistic card cannot stay stuck
        const timeoutId = window.setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, ANALYSIS_TIMEOUT_MS);
        activeAnalysisTimeouts.set(mealId, timeoutId);

        let currentPct = 52;
        const intervalId = window.setInterval(() => {
          if (cancelledAnalysisIds.has(mealId)) return;
          const prevStage = get().analysisProgress[mealId]?.stage;
          const step = currentPct < 70 ? 5 : currentPct < 80 ? 3 : 1;
          currentPct = Math.min(86, currentPct + step);
          setProgress(prevStage === 'retrying' ? 'retrying' : 'waiting', currentPct);
        }, 1200);
        activeAnalysisIntervals.set(mealId, intervalId);

        let result;
        let actualModelUsed = useDemo ? 'demo-simulator' : config.modelName;
        if (useDemo) {
          await new Promise((r) => setTimeout(r, 1200));
          if (cancelledAnalysisIds.has(mealId) || controller.signal.aborted) return;
          result = buildDemoMealAnalysis(foodDescription || userContext, activeLocale);
        } else {
          const adapter = getAIAdapter(config.provider);
          result = await adapter.analyzeMeal(
            {
              mode,
              imageBase64: compressed.base64,
              imageMimeType: compressed.mimeType,
              foodDescription: foodDescription?.trim() || undefined,
              userContext: userContext?.trim() || undefined,
              locale: activeLocale,
              signal: controller.signal,
              onStatusChange: (stage) => {
                currentPct = Math.max(currentPct, 76);
                setProgress(stage, currentPct);
              },
              onModelFallback: ({ fromModel, toModel }) => {
                actualModelUsed = toModel;
                get().showToast(
                  isEn
                    ? `Temporary limit reached on ${formatShortModelName(fromModel)}; automatically analyzed with ${formatShortModelName(toModel)}`
                    : `Límite temporal alcanzado en ${formatShortModelName(fromModel)}; analizado automáticamente con ${formatShortModelName(toModel)}`,
                  'warning',
                );
              },
            },
            config,
            apiKey,
          );
        }

        if (cancelledAnalysisIds.has(mealId)) return;

        clearAnalysisTimersAndController(mealId);
        setProgress('saving', 96);

        const items = normalizeIngredients(result.ingredients);
        const totals = recalculateMealTotals(items, result.servings);

        set((state) => ({
          meals: state.meals.map((m) =>
            m.id === mealId
              ? {
                  ...m,
                  status: 'completed',
                  errorMessage: undefined,
                  aiModelUsed: actualModelUsed,
                  mealName: result.mealName,
                  mealCategory: result.mealCategory,
                  servings: result.servings,
                  ...totals,
                  healthScore: result.healthScore,
                  healthScoreReason: result.healthScoreReason,
                  confidenceOverall: result.confidenceOverall,
                  detectedHiddenRisks: result.detectedHiddenRisks,
                  items,
                  updatedAt: new Date().toISOString(),
                }
              : m,
          ),
        }));
        await get().persist();
      } catch (err) {
        if (cancelledAnalysisIds.has(mealId)) {
          return;
        }
        const message = timedOut
          ? isEn
            ? 'Request timed out (over 55s). Check your connection or try again.'
            : 'La solicitud tardó demasiado (más de 55s). Revisa tu conexión o intenta de nuevo.'
          : err instanceof Error
            ? err.message
            : isEn
              ? 'Error analyzing image.'
              : 'Error al analizar la imagen.';
        set((state) => ({
          meals: state.meals.map((m) =>
            m.id === mealId
              ? {
                  ...m,
                  status: 'failed',
                  mealName: isEn ? 'Analysis error' : 'Error en análisis',
                  errorMessage: message,
                  updatedAt: new Date().toISOString(),
                }
              : m,
          ),
        }));
        await get().persist();
      } finally {
        clearAnalysisTimersAndController(mealId);
        cancelledAnalysisIds.delete(mealId);
        removeProgress();
      }
    })();

    return mealId;
  },

  analyzeTextMeal: async ({ description, sourceType = 'text', logDate, useDemo }) => {
    const { config, apiKey } = get().getActiveProvider();
    const dateStr = logDate ?? get().selectedDate;
    const activeLocale = get().locale;
    const isEn = activeLocale === 'en';
    const nowIso = new Date().toISOString();
    const mealId = crypto.randomUUID();

    const setProgress = (stage: AnalysisStage, percent: number) => {
      if (cancelledAnalysisIds.has(mealId)) return;
      set((state) => ({
        analysisProgress: {
          ...state.analysisProgress,
          [mealId]: { stage, percent },
        },
      }));
    };

    const removeProgress = () => {
      set((state) => {
        if (!(mealId in state.analysisProgress)) return state;
        const next = { ...state.analysisProgress };
        delete next[mealId];
        return { analysisProgress: next };
      });
    };

    const optimisticMeal: MealLog = {
      id: mealId,
      logDate: dateStr,
      loggedAt: nowIso,
      sourceType,
      status: 'analyzing',
      mealName: description.slice(0, 48),
      mealCategory: 'lunch',
      servings: 1,
      totalCalories: 0,
      totalProteinG: 0,
      totalCarbsG: 0,
      totalFatG: 0,
      totalFiberG: 0,
      totalSugarG: 0,
      totalSodiumMg: 0,
      detectedHiddenRisks: [],
      userContextNote: description,
      aiProviderUsed: useDemo ? 'demo' : config.provider,
      aiModelUsed: useDemo ? 'demo-simulator' : config.modelName,
      isBookmarked: false,
      items: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const controller = new AbortController();
    activeAnalysisControllers.set(mealId, controller);

    set((state) => ({
      meals: [optimisticMeal, ...state.meals],
      analysisProgress: {
        ...state.analysisProgress,
        [mealId]: { stage: 'sending', percent: 40 },
      },
    }));
    await get().persist();

    (async () => {
      let timedOut = false;
      try {
        const timeoutId = window.setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, ANALYSIS_TIMEOUT_MS);
        activeAnalysisTimeouts.set(mealId, timeoutId);

        let currentPct = 50;
        const intervalId = window.setInterval(() => {
          if (cancelledAnalysisIds.has(mealId)) return;
          const prevStage = get().analysisProgress[mealId]?.stage;
          const step = currentPct < 72 ? 5 : 2;
          currentPct = Math.min(86, currentPct + step);
          setProgress(prevStage === 'retrying' ? 'retrying' : 'waiting', currentPct);
        }, 1200);
        activeAnalysisIntervals.set(mealId, intervalId);

        let result;
        let actualModelUsed = useDemo ? 'demo-simulator' : config.modelName;
        if (useDemo) {
          await new Promise((r) => setTimeout(r, 1000));
          if (cancelledAnalysisIds.has(mealId) || controller.signal.aborted) return;
          result = buildDemoMealAnalysis(description, activeLocale);
        } else {
          const adapter = getAIAdapter(config.provider);
          result = await adapter.analyzeMeal(
            {
              mode: 'text_describe',
              userContext: description,
              locale: activeLocale,
              signal: controller.signal,
              onStatusChange: (stage) => {
                currentPct = Math.max(currentPct, 76);
                setProgress(stage, currentPct);
              },
              onModelFallback: ({ fromModel, toModel }) => {
                actualModelUsed = toModel;
                get().showToast(
                  isEn
                    ? `Temporary limit reached on ${formatShortModelName(fromModel)}; automatically analyzed with ${formatShortModelName(toModel)}`
                    : `Límite temporal alcanzado en ${formatShortModelName(fromModel)}; analizado automáticamente con ${formatShortModelName(toModel)}`,
                  'warning',
                );
              },
            },
            config,
            apiKey,
          );
        }

        if (cancelledAnalysisIds.has(mealId)) return;

        clearAnalysisTimersAndController(mealId);
        setProgress('saving', 96);

        const items = normalizeIngredients(result.ingredients);
        const totals = recalculateMealTotals(items, result.servings);

        set((state) => ({
          meals: state.meals.map((m) =>
            m.id === mealId
              ? {
                  ...m,
                  status: 'completed',
                  aiModelUsed: actualModelUsed,
                  mealName: result.mealName,
                  mealCategory: result.mealCategory,
                  servings: result.servings,
                  ...totals,
                  healthScore: result.healthScore,
                  healthScoreReason: result.healthScoreReason,
                  confidenceOverall: result.confidenceOverall,
                  detectedHiddenRisks: result.detectedHiddenRisks,
                  items,
                  updatedAt: new Date().toISOString(),
                }
              : m,
          ),
        }));
        await get().persist();
      } catch (err) {
        if (cancelledAnalysisIds.has(mealId)) {
          return;
        }
        const message = timedOut
          ? isEn
            ? 'Request timed out (over 55s). Check your connection or try again.'
            : 'La solicitud tardó demasiado (más de 55s). Revisa tu conexión o intenta de nuevo.'
          : err instanceof Error
            ? err.message
            : isEn
              ? 'Error analyzing description.'
              : 'Error al analizar la descripción.';
        set((state) => ({
          meals: state.meals.map((m) =>
            m.id === mealId
              ? {
                  ...m,
                  status: 'failed',
                  mealName: isEn ? 'Analysis error' : 'Error en análisis',
                  errorMessage: message,
                  updatedAt: new Date().toISOString(),
                }
              : m,
          ),
        }));
        await get().persist();
      } finally {
        clearAnalysisTimersAndController(mealId);
        cancelledAnalysisIds.delete(mealId);
        removeProgress();
      }
    })();

    return mealId;
  },

  logBarcodeMeal: async (rawBarcode, logDate) => {
    const activeLocale = get().locale;
    const isEn = activeLocale === 'en';
    const clean = rawBarcode.replace(/\D/g, '');
    let product: BarcodeProduct | undefined = get().barcodeCache[clean];
    if (!product) {
      product = await lookupBarcodeOpenFoodFacts(clean, activeLocale);
      set((state) => ({
        barcodeCache: { ...state.barcodeCache, [product!.barcode]: product! },
      }));
    }

    const grams = product.servingSizeG || 100;
    const factor = grams / 100;
    const item: MealItem = {
      id: crypto.randomUUID(),
      name: product.productName,
      portionLabel: isEn ? `${grams}g (1 serving)` : `${grams}g (1 porción)`,
      grams,
      calories: Math.round(product.kcalPer100g * factor),
      proteinG: Number((product.proteinPer100g * factor).toFixed(1)),
      carbsG: Number((product.carbsPer100g * factor).toFixed(1)),
      fatG: Number((product.fatPer100g * factor).toFixed(1)),
      fiberG: Number((product.fiberPer100g * factor).toFixed(1)),
      sugarG: Number((product.sugarPer100g * factor).toFixed(1)),
      sodiumMg: Math.round(product.sodiumMgPer100g * factor),
      kcalPer100g: product.kcalPer100g,
      proteinPer100g: product.proteinPer100g,
      carbsPer100g: product.carbsPer100g,
      fatPer100g: product.fatPer100g,
      fiberPer100g: product.fiberPer100g,
      sugarPer100g: product.sugarPer100g,
      sodiumPer100g: product.sodiumMgPer100g,
      confidence: 'high',
      isHiddenIngredient: false,
    };

    const nowIso = new Date().toISOString();
    const totals = recalculateMealTotals([item], 1);
    const computedHealth = computeBarcodeHealthScore(product, activeLocale);

    const meal: MealLog = {
      id: crypto.randomUUID(),
      logDate: logDate ?? get().selectedDate,
      loggedAt: nowIso,
      sourceType: 'barcode',
      status: 'completed',
      mealName: product.productName,
      mealCategory: 'snack',
      servings: 1,
      ...totals,
      healthScore: computedHealth.score,
      healthScoreReason: computedHealth.reason,
      confidenceOverall: 'high',
      detectedHiddenRisks: [],
      thumbDataUrl: product.imageUrl,
      imageDataUrl: product.imageUrl,
      barcodeValue: product.barcode,
      isBookmarked: false,
      items: [item],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    set((state) => ({ meals: [meal, ...state.meals] }));
    await get().persist();
    return meal;
  },

  logManualMeal: async (params) => {
    const nowIso = new Date().toISOString();
    const isEn = get().locale === 'en';
    const item: MealItem = {
      id: crypto.randomUUID(),
      name: params.mealName,
      portionLabel: isEn ? '1 manual serving' : '1 porción manual',
      grams: 100,
      calories: Math.round(params.calories),
      proteinG: Number(params.proteinG.toFixed(1)),
      carbsG: Number(params.carbsG.toFixed(1)),
      fatG: Number(params.fatG.toFixed(1)),
      fiberG: Number((params.fiberG ?? 0).toFixed(1)),
      sugarG: Number((params.sugarG ?? 0).toFixed(1)),
      sodiumMg: Math.round(params.sodiumMg ?? 0),
      kcalPer100g: params.calories,
      proteinPer100g: params.proteinG,
      carbsPer100g: params.carbsG,
      fatPer100g: params.fatG,
      fiberPer100g: params.fiberG ?? 0,
      sugarPer100g: params.sugarG ?? 0,
      sodiumPer100g: params.sodiumMg ?? 0,
      confidence: 'high',
      isHiddenIngredient: false,
    };

    const totals = recalculateMealTotals([item], 1);
    const meal: MealLog = {
      id: crypto.randomUUID(),
      logDate: params.logDate ?? get().selectedDate,
      loggedAt: nowIso,
      sourceType: 'manual',
      status: 'completed',
      mealName: params.mealName,
      mealCategory: params.mealCategory,
      servings: 1,
      ...totals,
      confidenceOverall: 'high',
      detectedHiddenRisks: [],
      isBookmarked: false,
      items: [item],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    set((state) => ({ meals: [meal, ...state.meals] }));
    await get().persist();
    return meal.id;
  },

  fixMealWithAI: async (mealId, fixInstruction) => {
    const meal = get().meals.find((m) => m.id === mealId);
    if (!meal) return;
    const { config, apiKey } = get().getActiveProvider();
    const adapter = getAIAdapter(config.provider);

    const snapshot = {
      mealName: meal.mealName,
      servings: meal.servings,
      healthScore: meal.healthScore,
      healthScoreReason: meal.healthScoreReason,
      detectedHiddenRisks: meal.detectedHiddenRisks,
      items: meal.items,
    };

    const previousResultJson = JSON.stringify({
      mealName: meal.mealName,
      mealCategory: meal.mealCategory,
      servings: meal.servings,
      confidenceOverall: meal.confidenceOverall ?? 'medium',
      healthScore: meal.healthScore ?? 7,
      healthScoreReason: meal.healthScoreReason ?? '',
      detectedHiddenRisks: meal.detectedHiddenRisks,
      ingredients: meal.items.map((i) => ({
        name: i.name,
        portionLabel: i.portionLabel,
        estimatedGrams: i.grams,
        calories: i.calories,
        proteinG: i.proteinG,
        carbsG: i.carbsG,
        fatG: i.fatG,
        fiberG: i.fiberG,
        sugarG: i.sugarG,
        sodiumMg: i.sodiumMg,
        confidence: i.confidence,
        isHiddenIngredient: i.isHiddenIngredient,
        usdaSearchTerm: i.usdaSearchTerm ?? '',
      })),
    });

    const imgPayload =
      meal.imageDataUrl && meal.imageDataUrl.startsWith('data:image/')
        ? extractBase64FromDataUrl(meal.imageDataUrl)
        : undefined;

    let actualModelUsed = config.modelName;
    const activeLocale = get().locale;
    const isEn = activeLocale === 'en';
    const result = await adapter.analyzeMeal(
      {
        mode: 'fix_results',
        imageBase64: imgPayload?.base64,
        imageMimeType: imgPayload?.mimeType,
        previousResultJson,
        fixInstruction,
        locale: activeLocale,
        onModelFallback: ({ fromModel, toModel }) => {
          actualModelUsed = toModel;
          get().showToast(
            isEn
              ? `Temporary limit reached on ${formatShortModelName(fromModel)}; automatically analyzed with ${formatShortModelName(toModel)}`
              : `Límite temporal alcanzado en ${formatShortModelName(fromModel)}; analizado automáticamente con ${formatShortModelName(toModel)}`,
            'warning',
          );
        },
      },
      config,
      apiKey,
    );

    const items = normalizeIngredients(result.ingredients);
    const totals = recalculateMealTotals(items, result.servings);

    set((state) => ({
      meals: state.meals.map((m) =>
        m.id === mealId
          ? {
              ...m,
              aiModelUsed: actualModelUsed,
              mealName: result.mealName,
              mealCategory: result.mealCategory,
              servings: result.servings,
              ...totals,
              healthScore: result.healthScore,
              healthScoreReason: result.healthScoreReason,
              confidenceOverall: result.confidenceOverall,
              detectedHiddenRisks: result.detectedHiddenRisks,
              items,
              previousSnapshot: snapshot,
              updatedAt: new Date().toISOString(),
            }
          : m,
      ),
    }));
    await get().persist();
  },

  undoMealFix: async (mealId) => {
    const meal = get().meals.find((m) => m.id === mealId);
    if (!meal?.previousSnapshot) return;
    const snap = meal.previousSnapshot;
    const totals = recalculateMealTotals(snap.items, snap.servings);

    set((state) => ({
      meals: state.meals.map((m) =>
        m.id === mealId
          ? {
              ...m,
              mealName: snap.mealName,
              servings: snap.servings,
              healthScore: snap.healthScore,
              healthScoreReason: snap.healthScoreReason,
              detectedHiddenRisks: snap.detectedHiddenRisks ?? [],
              items: snap.items,
              ...totals,
              previousSnapshot: undefined,
              updatedAt: new Date().toISOString(),
            }
          : m,
      ),
    }));
    await get().persist();
  },

  updateMealMeta: async (mealId, patch) => {
    set((state) => ({
      meals: state.meals.map((m) => {
        if (m.id !== mealId) return m;
        const nextServings = patch.servings ?? m.servings;
        const totals = recalculateMealTotals(m.items, nextServings);
        return {
          ...m,
          ...patch,
          ...totals,
          updatedAt: new Date().toISOString(),
        };
      }),
    }));
    await get().persist();
  },

  updateMealDirectTotals: async (mealId, totals) => {
    set((state) => ({
      meals: state.meals.map((m) =>
        m.id === mealId
          ? {
              ...m,
              totalCalories: Math.max(0, Math.round(totals.calories)),
              totalProteinG: Math.max(0, Number(totals.proteinG.toFixed(1))),
              totalCarbsG: Math.max(0, Number(totals.carbsG.toFixed(1))),
              totalFatG: Math.max(0, Number(totals.fatG.toFixed(1))),
              updatedAt: new Date().toISOString(),
            }
          : m,
      ),
    }));
    await get().persist();
  },

  updateMealItemGrams: async (mealId, itemId, newGrams) => {
    set((state) => ({
      meals: state.meals.map((m) => {
        if (m.id !== mealId) return m;
        const items = m.items.map((item) =>
          item.id === itemId ? scaleIngredientByGrams(item, newGrams) : item,
        );
        const totals = recalculateMealTotals(items, m.servings);
        return { ...m, items, ...totals, updatedAt: new Date().toISOString() };
      }),
    }));
    await get().persist();
  },

  addMealItem: async (mealId, itemData) => {
    const newItem: MealItem = { ...itemData, id: crypto.randomUUID() };
    set((state) => ({
      meals: state.meals.map((m) => {
        if (m.id !== mealId) return m;
        const items = [...m.items, newItem];
        const totals = recalculateMealTotals(items, m.servings);
        return { ...m, items, ...totals, updatedAt: new Date().toISOString() };
      }),
    }));
    await get().persist();
  },

  removeMealItem: async (mealId, itemId) => {
    set((state) => ({
      meals: state.meals.map((m) => {
        if (m.id !== mealId) return m;
        const items = m.items.filter((i) => i.id !== itemId);
        const totals = recalculateMealTotals(items, m.servings);
        return { ...m, items, ...totals, updatedAt: new Date().toISOString() };
      }),
    }));
    await get().persist();
  },

  cancelMealAnalysis: async (mealId) => {
    cancelledAnalysisIds.add(mealId);
    const controller = activeAnalysisControllers.get(mealId);
    if (controller) {
      controller.abort();
    }
    clearAnalysisTimersAndController(mealId);
    set((state) => {
      const nextProgress = { ...state.analysisProgress };
      delete nextProgress[mealId];
      return {
        meals: state.meals.filter((m) => m.id !== mealId),
        analysisProgress: nextProgress,
      };
    });
    await get().persist();
  },

  deleteMeal: async (mealId) => {
    set((state) => ({ meals: state.meals.filter((m) => m.id !== mealId) }));
    await get().persist();
  },

  duplicateMealToDate: async (mealId, targetDate) => {
    const orig = get().meals.find((m) => m.id === mealId);
    if (!orig) {
      throw new Error(get().locale === 'en' ? 'Meal not found.' : 'Comida no encontrada.');
    }
    const nowIso = new Date().toISOString();
    const copy: MealLog = {
      ...orig,
      id: crypto.randomUUID(),
      logDate: targetDate ?? get().selectedDate,
      loggedAt: nowIso,
      items: orig.items.map((i) => ({ ...i, id: crypto.randomUUID() })),
      previousSnapshot: undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    set((state) => ({ meals: [copy, ...state.meals] }));
    await get().persist();
    return copy.id;
  },

  toggleBookmarkMeal: async (mealId) => {
    const meal = get().meals.find((m) => m.id === mealId);
    if (!meal) return;

    const nextBookmarked = !meal.isBookmarked;
    set((state) => {
      let savedFoods = state.savedFoods;
      if (nextBookmarked) {
        const exists = savedFoods.some(
          (sf) => sf.name.toLowerCase() === meal.mealName.toLowerCase(),
        );
        if (!exists) {
          const saved: SavedFood = {
            id: crypto.randomUUID(),
            name: meal.mealName,
            mealCategory: meal.mealCategory,
            defaultServings: meal.servings,
            totalCalories: meal.totalCalories,
            totalProteinG: meal.totalProteinG,
            totalCarbsG: meal.totalCarbsG,
            totalFatG: meal.totalFatG,
            totalFiberG: meal.totalFiberG,
            totalSugarG: meal.totalSugarG,
            totalSodiumMg: meal.totalSodiumMg,
            healthScore: meal.healthScore,
            thumbDataUrl: meal.thumbDataUrl,
            barcodeValue: meal.barcodeValue,
            items: meal.items.map((i) => ({ ...i })),
            useCount: 1,
            lastUsedAt: new Date().toISOString(),
            createdAt: new Date().toISOString(),
          };
          savedFoods = [saved, ...savedFoods];
        }
      }
      return {
        savedFoods,
        meals: state.meals.map((m) =>
          m.id === mealId ? { ...m, isBookmarked: nextBookmarked } : m,
        ),
      };
    });
    await get().persist();
  },

  logSavedFood: async (savedFoodId, logDate) => {
    const isEn = get().locale === 'en';
    const sf = get().savedFoods.find((s) => s.id === savedFoodId);
    if (!sf) {
      throw new Error(isEn ? 'Saved food not found.' : 'Comida guardada no encontrada.');
    }
    const nowIso = new Date().toISOString();
    const items = sf.items.map((i) => ({ ...i, id: crypto.randomUUID() }));
    const totals = recalculateMealTotals(items, sf.defaultServings);
    const meal: MealLog = {
      id: crypto.randomUUID(),
      logDate: logDate ?? get().selectedDate,
      loggedAt: nowIso,
      sourceType: 'saved_food',
      status: 'completed',
      mealName: sf.name,
      mealCategory: sf.mealCategory,
      servings: sf.defaultServings,
      ...totals,
      healthScore: sf.healthScore,
      healthScoreReason: isEn
        ? 'Logged from Saved Foods (0 AI tokens).'
        : 'Registrado desde Comidas Guardadas (0 tokens IA).',
      confidenceOverall: 'high',
      detectedHiddenRisks: [],
      thumbDataUrl: sf.thumbDataUrl,
      imageDataUrl: sf.thumbDataUrl,
      barcodeValue: sf.barcodeValue,
      isBookmarked: true,
      items,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    set((state) => ({
      meals: [meal, ...state.meals],
      savedFoods: state.savedFoods.map((s) =>
        s.id === savedFoodId
          ? { ...s, useCount: s.useCount + 1, lastUsedAt: nowIso }
          : s,
      ),
    }));
    await get().persist();
    return meal.id;
  },

  deleteSavedFood: async (savedFoodId) => {
    set((state) => ({
      savedFoods: state.savedFoods.filter((s) => s.id !== savedFoodId),
    }));
    await get().persist();
  },

  addWater: async (amountMl, logDate) => {
    const entry: WaterLog = {
      id: crypto.randomUUID(),
      logDate: logDate ?? get().selectedDate,
      amountMl,
      loggedAt: new Date().toISOString(),
    };
    set((state) => ({ waterLogs: [...state.waterLogs, entry] }));
    await get().persist();
  },

  addExercise: async (exercise) => {
    const nowIso = new Date().toISOString();
    const entry: ExerciseLog = {
      ...exercise,
      id: crypto.randomUUID(),
      loggedAt: nowIso,
      createdAt: nowIso,
    };
    set((state) => ({ exercises: [entry, ...state.exercises] }));
    await get().persist();
  },

  deleteExercise: async (id) => {
    set((state) => ({ exercises: state.exercises.filter((e) => e.id !== id) }));
    await get().persist();
  },

  logWeight: async (weightKg, logDate, note) => {
    const dateStr = logDate ?? toLocalDateString();
    const nowIso = new Date().toISOString();
    set((state) => {
      const existingIdx = state.weights.findIndex((w) => w.logDate === dateStr);
      let nextWeights: WeightLog[];
      if (existingIdx >= 0) {
        nextWeights = state.weights.map((w, idx) =>
          idx === existingIdx ? { ...w, weightKg, note: note ?? w.note } : w,
        );
      } else {
        nextWeights = [
          ...state.weights,
          { id: crypto.randomUUID(), logDate: dateStr, weightKg, note, createdAt: nowIso },
        ];
      }
      nextWeights.sort((a, b) => a.logDate.localeCompare(b.logDate));

      const latestWeight = nextWeights[nextWeights.length - 1]?.weightKg ?? weightKg;
      const profile = state.profile
        ? { ...state.profile, currentWeightKg: latestWeight, updatedAt: nowIso }
        : null;

      return { weights: nextWeights, profile };
    });
    await get().persist();
  },
}));
