import type {
  ExerciseLog,
  MealLog,
  UserGoals,
  UserProfile,
  WaterLog,
  WeightLog,
} from '../../types/domain';
import { addDays, toLocalDateString } from '../metabolism/engine';
import type { ValidatedCoachAdvice } from './schema';

export type CoachTimeframe = '7d' | '30d' | '365d';

export interface TopDishMetric {
  name: string;
  count: number;
  totalValue: number;
  avgPerServing: number;
}

export interface LocalCoachSummary {
  timeframe: CoachTimeframe;
  daysWindow: number;
  startDate: string;
  endDate: string;
  loggedDays: number;
  totalMeals: number;
  adherencePct: number;
  averages: {
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
    sugarG: number;
    sodiumMg: number;
    waterMl: number;
    burnedKcal: number;
    healthScore: number | null;
  };
  targets: {
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
    sugarGLimit: number;
    sodiumMgLimit: number;
    waterMl: number;
  };
  deltas: {
    caloriesDiff: number;
    proteinDiffG: number;
    carbsDiffG: number;
    fatDiffG: number;
  };
  profileContext: {
    goalType: UserProfile['goalType'];
    dietStyle: UserProfile['dietStyle'];
    weeklyRateKg: number;
    currentWeightKg: number;
    targetWeightKg: number;
    heightCm: number;
    activityLevel: UserProfile['activityLevel'];
  };
  weightChangeKg: number | null;
  mostFrequentMeals: Array<{
    name: string;
    timesLogged: number;
    avgCalories: number;
    avgProteinG: number;
    avgCarbsG: number;
    avgFatG: number;
  }>;
  topContributors: {
    calories: TopDishMetric[];
    proteinG: TopDishMetric[];
    carbsG: TopDishMetric[];
    fatG: TopDishMetric[];
    sugarG: TopDishMetric[];
  };
}

const TIMEFRAME_DAYS: Record<CoachTimeframe, number> = {
  '7d': 7,
  '30d': 30,
  '365d': 365,
};

function normalizeMealKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

/** Aggregates up to 365 days of logs locally into a compact JSON payload to minimize LLM tokens. */
export function buildLocalCoachSummary(params: {
  timeframe: CoachTimeframe;
  meals: MealLog[];
  exercises: ExerciseLog[];
  weights: WeightLog[];
  waterLogs: WaterLog[];
  profile: UserProfile;
  goals: UserGoals;
}): LocalCoachSummary {
  const { timeframe, meals, exercises, weights, waterLogs, profile, goals } = params;
  const daysWindow = TIMEFRAME_DAYS[timeframe];
  const endDate = toLocalDateString();
  const startDate = addDays(endDate, -(daysWindow - 1));

  const periodMeals = meals.filter(
    (m) => m.status === 'completed' && m.logDate >= startDate && m.logDate <= endDate,
  );
  const periodExercises = exercises.filter(
    (e) => e.logDate >= startDate && e.logDate <= endDate,
  );
  const periodWater = waterLogs.filter(
    (w) => w.logDate >= startDate && w.logDate <= endDate,
  );
  const periodWeights = [...weights]
    .filter((w) => w.logDate >= startDate && w.logDate <= endDate)
    .sort((a, b) => a.logDate.localeCompare(b.logDate));

  const dailyMap = new Map<
    string,
    {
      calories: number;
      proteinG: number;
      carbsG: number;
      fatG: number;
      fiberG: number;
      sugarG: number;
      sodiumMg: number;
      healthScores: number[];
    }
  >();

  const dishMap = new Map<
    string,
    {
      displayName: string;
      count: number;
      calories: number;
      proteinG: number;
      carbsG: number;
      fatG: number;
      sugarG: number;
    }
  >();

  for (const meal of periodMeals) {
    const day = dailyMap.get(meal.logDate) ?? {
      calories: 0,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
      fiberG: 0,
      sugarG: 0,
      sodiumMg: 0,
      healthScores: [],
    };
    day.calories += meal.totalCalories;
    day.proteinG += meal.totalProteinG;
    day.carbsG += meal.totalCarbsG;
    day.fatG += meal.totalFatG;
    day.fiberG += meal.totalFiberG;
    day.sugarG += meal.totalSugarG;
    day.sodiumMg += meal.totalSodiumMg;
    if (typeof meal.healthScore === 'number') {
      day.healthScores.push(meal.healthScore);
    }
    dailyMap.set(meal.logDate, day);

    const key = normalizeMealKey(meal.mealName || 'Comida');
    const dish = dishMap.get(key) ?? {
      displayName: meal.mealName.trim(),
      count: 0,
      calories: 0,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
      sugarG: 0,
    };
    dish.count += 1;
    dish.calories += meal.totalCalories;
    dish.proteinG += meal.totalProteinG;
    dish.carbsG += meal.totalCarbsG;
    dish.fatG += meal.totalFatG;
    dish.sugarG += meal.totalSugarG;
    dishMap.set(key, dish);
  }

  const loggedDays = dailyMap.size;
  const denom = Math.max(1, loggedDays);

  let sumCal = 0;
  let sumP = 0;
  let sumC = 0;
  let sumF = 0;
  let sumFib = 0;
  let sumSug = 0;
  let sumSod = 0;
  let sumHealth = 0;
  let healthDays = 0;

  for (const d of dailyMap.values()) {
    sumCal += d.calories;
    sumP += d.proteinG;
    sumC += d.carbsG;
    sumF += d.fatG;
    sumFib += d.fiberG;
    sumSug += d.sugarG;
    sumSod += d.sodiumMg;
    if (d.healthScores.length > 0) {
      sumHealth += d.healthScores.reduce((a, b) => a + b, 0) / d.healthScores.length;
      healthDays += 1;
    }
  }

  const totalWater = periodWater.reduce((acc, w) => acc + w.amountMl, 0);
  const waterDays = Math.max(1, new Set(periodWater.map((w) => w.logDate)).size);
  const totalBurned = periodExercises.reduce((acc, e) => acc + e.caloriesBurned, 0);

  const avgCal = loggedDays > 0 ? Math.round(sumCal / denom) : 0;
  const avgP = loggedDays > 0 ? Number((sumP / denom).toFixed(1)) : 0;
  const avgC = loggedDays > 0 ? Number((sumC / denom).toFixed(1)) : 0;
  const avgF = loggedDays > 0 ? Number((sumF / denom).toFixed(1)) : 0;

  const dishes = Array.from(dishMap.values());
  const mostFrequentMeals = [...dishes]
    .sort((a, b) => b.count - a.count || b.calories - a.calories)
    .slice(0, 6)
    .map((d) => ({
      name: d.displayName,
      timesLogged: d.count,
      avgCalories: Math.round(d.calories / d.count),
      avgProteinG: Number((d.proteinG / d.count).toFixed(1)),
      avgCarbsG: Number((d.carbsG / d.count).toFixed(1)),
      avgFatG: Number((d.fatG / d.count).toFixed(1)),
    }));

  const pickTop = (
    selector: (d: (typeof dishes)[number]) => number,
    limit = 4,
  ): TopDishMetric[] =>
    [...dishes]
      .filter((d) => selector(d) > 0)
      .sort((a, b) => selector(b) - selector(a))
      .slice(0, limit)
      .map((d) => {
        const totalVal = Number(selector(d).toFixed(1));
        return {
          name: d.displayName,
          count: d.count,
          totalValue: totalVal,
          avgPerServing: Number((totalVal / d.count).toFixed(1)),
        };
      });

  const weightChangeKg =
    periodWeights.length >= 2
      ? Number(
          (
            periodWeights[periodWeights.length - 1].weightKg - periodWeights[0].weightKg
          ).toFixed(1),
        )
      : null;

  return {
    timeframe,
    daysWindow,
    startDate,
    endDate,
    loggedDays,
    totalMeals: periodMeals.length,
    adherencePct:
      loggedDays > 0 ? Math.round((avgCal / Math.max(1, goals.caloriesTarget)) * 100) : 0,
    averages: {
      calories: avgCal,
      proteinG: avgP,
      carbsG: avgC,
      fatG: avgF,
      fiberG: loggedDays > 0 ? Number((sumFib / denom).toFixed(1)) : 0,
      sugarG: loggedDays > 0 ? Number((sumSug / denom).toFixed(1)) : 0,
      sodiumMg: loggedDays > 0 ? Math.round(sumSod / denom) : 0,
      waterMl: periodWater.length > 0 ? Math.round(totalWater / waterDays) : 0,
      burnedKcal: Math.round(totalBurned / denom),
      healthScore: healthDays > 0 ? Number((sumHealth / healthDays).toFixed(1)) : null,
    },
    targets: {
      calories: goals.caloriesTarget,
      proteinG: goals.proteinGTarget,
      carbsG: goals.carbsGTarget,
      fatG: goals.fatGTarget,
      fiberG: goals.fiberGTarget,
      sugarGLimit: goals.sugarGLimit,
      sodiumMgLimit: goals.sodiumMgLimit,
      waterMl: goals.waterMlTarget,
    },
    deltas: {
      caloriesDiff: avgCal - goals.caloriesTarget,
      proteinDiffG: Number((avgP - goals.proteinGTarget).toFixed(1)),
      carbsDiffG: Number((avgC - goals.carbsGTarget).toFixed(1)),
      fatDiffG: Number((avgF - goals.fatGTarget).toFixed(1)),
    },
    profileContext: {
      goalType: profile.goalType,
      dietStyle: profile.dietStyle,
      weeklyRateKg: profile.weeklyRateKg,
      currentWeightKg: profile.currentWeightKg,
      targetWeightKg: profile.targetWeightKg,
      heightCm: profile.heightCm,
      activityLevel: profile.activityLevel,
    },
    weightChangeKg,
    mostFrequentMeals,
    topContributors: {
      calories: pickTop((d) => d.calories),
      proteinG: pickTop((d) => d.proteinG),
      carbsG: pickTop((d) => d.carbsG),
      fatG: pickTop((d) => d.fatG),
      sugarG: pickTop((d) => d.sugarG),
    },
  };
}

export function buildDemoCoachAdvice(
  summary: LocalCoachSummary,
  locale: string = 'es',
): ValidatedCoachAdvice {
  const isEn = locale.toLowerCase().startsWith('en');
  const topCalDish =
    summary.topContributors.calories[0]?.name ?? (isEn ? 'your main meal' : 'tu plato principal');
  const topFatDish =
    summary.topContributors.fatG[0]?.name ?? (isEn ? 'your highest-fat dish' : 'tu plato más graso');
  const topProtDish =
    summary.topContributors.proteinG[0]?.name ?? (isEn ? 'your protein dish' : 'tu comida proteica');

  const isOverFat = summary.deltas.fatDiffG > 5;
  const isUnderProtein = summary.deltas.proteinDiffG < -10;

  if (isEn) {
    return {
      mood: summary.adherencePct >= 85 && summary.adherencePct <= 115 ? 'celebrating' : 'encouraging',
      headline:
        summary.adherencePct >= 85 && summary.adherencePct <= 115
          ? 'Strong consistency on your calories (Demo)'
          : 'Clear opportunities to fine-tune your macros (Demo)',
      summary: `Across ${summary.loggedDays} logged day(s), you averaged ${summary.averages.calories} kcal vs your ${summary.targets.calories} kcal goal (${summary.adherencePct}%). Connect your free Gemini key in Settings for deep personalized AI coaching.`,
      highlights: [
        `Top protein anchor: "${topProtDish}" helped drive your ${summary.averages.proteinG}g daily protein average.`,
        `You logged ${summary.totalMeals} meal(s) during this period with an average of ${summary.averages.fiberG}g fiber/day.`,
      ],
      insights: [
        isOverFat
          ? `You averaged +${summary.deltas.fatDiffG}g over your fat goal; the biggest contributor was "${topFatDish}".`
          : `Your highest calorie contributor in this window was "${topCalDish}".`,
        isUnderProtein
          ? `Protein was ${Math.abs(summary.deltas.proteinDiffG)}g below your ${summary.targets.proteinG}g target on average.`
          : `Your protein intake (${summary.averages.proteinG}g/day) stayed close to your ${summary.targets.proteinG}g target.`,
      ],
      actionableTips: [
        `For "${topCalDish}", adjust the portion size or cooking oil by 1 tsp to align closer with your ${summary.targets.calories} kcal goal.`,
        `Keep "${topProtDish}" in your rotation and pair it with a lean side or +1 egg if you need an extra protein boost.`,
        `Keep logging at least 5 days/week so future 30-day analyses spot even sharper trends.`,
      ],
    };
  }

  return {
    mood: summary.adherencePct >= 85 && summary.adherencePct <= 115 ? 'celebrating' : 'encouraging',
    headline:
      summary.adherencePct >= 85 && summary.adherencePct <= 115
        ? 'Muy buena constancia en tus calorías (Demo)'
        : 'Oportunidades claras para pulir tus macros (Demo)',
    summary: `En ${summary.loggedDays} día(s) registrados promediaste ${summary.averages.calories} kcal frente a tu meta de ${summary.targets.calories} kcal (${summary.adherencePct}%). Conecta tu clave gratuita de Gemini en Ajustes para análisis personalizado real.`,
    highlights: [
      `Tu mejor base de proteína fue "${topProtDish}", ayudando a promediar ${summary.averages.proteinG}g de proteína al día.`,
      `Registraste ${summary.totalMeals} comida(s) en este período con un promedio de ${summary.averages.fiberG}g de fibra diarios.`,
    ],
    insights: [
      isOverFat
        ? `Superaste tu meta de grasas en +${summary.deltas.fatDiffG}g/día; la principal fuente fue "${topFatDish}".`
        : `El plato que más calorías aportó en este período fue "${topCalDish}".`,
      isUnderProtein
        ? `Te faltaron en promedio ${Math.abs(summary.deltas.proteinDiffG)}g diarios para alcanzar tu meta de ${summary.targets.proteinG}g de proteína.`
        : `Tu aporte de proteína (${summary.averages.proteinG}g/día) se mantuvo muy cerca de tu meta de ${summary.targets.proteinG}g.`,
    ],
    actionableTips: [
      `En "${topCalDish}", ajusta ligeramente la porción o reduce 1 cdta de aceite para acercarte aún más a tus ${summary.targets.calories} kcal.`,
      `Mantén "${topProtDish}" en tu rotación semanal y añade 1 huevo extra o yogur griego cuando necesites cerrar tu meta de proteína.`,
      `Sigue registrando con constancia para que el resumen de 30 días detecte patrones todavía más precisos.`,
    ],
  };
}

/** Static sample coaching preview shown before the user reaches 3 logged days. */
export function buildExampleCoachAdvice(locale: string = 'es'): ValidatedCoachAdvice {
  const isEn = locale.toLowerCase().startsWith('en');
  if (isEn) {
    return {
      mood: 'encouraging',
      headline: 'Solid calorie control, with fat running slightly high',
      summary:
        'Over the last 7 days you averaged 2,080 kcal against your 2,000 kcal goal (104% adherence) and logged 6 out of 7 days. Your protein was consistent, while hidden cooking fats pushed you slightly over your daily fat target.',
      highlights: [
        'Your recurring "Grilled Chicken & Rice Bowl" (logged 4×) kept your daily protein average at 138g.',
        'Great logging consistency (6/7 days) with an average Health Score of 8.1/10.',
      ],
      insights: [
        'You exceeded your daily fat goal by +14g/day; the biggest contributors were "Avocado Toast with Butter" and "Creamy Chicken Pasta".',
        'Fiber averaged 19g/day — 9g below your target — mainly on days without fruit or oats.',
      ],
      actionableTips: [
        'In your "Avocado Toast with Butter", skip the butter (avocado already gives healthy fats) to save ~90 kcal and 10g fat immediately.',
        'Swap heavy cream in "Creamy Chicken Pasta" for Greek yogurt or blended cottage cheese to add +14g protein while cutting fat in half.',
        'Add 1 tbsp chia seeds or a side of berries to your breakfast to easily close your daily fiber gap.',
      ],
    };
  }

  return {
    mood: 'encouraging',
    headline: 'Buen control calórico, con ligero exceso de grasas',
    summary:
      'En los últimos 7 días promediaste 2,080 kcal frente a tu meta de 2,000 kcal (104% de adherencia) registrando 6 de 7 días. Tu proteína fue muy constante, pero algunas grasas añadidas te hicieron superar tu meta diaria de grasas.',
    highlights: [
      'Tu "Bowl de Pollo y Arroz" (registrado 4 veces) fue tu mejor ancla y mantuvo tu proteína en 138g/día.',
      'Excelente constancia (6/7 días registrados) con un Health Score promedio de 8.1/10.',
    ],
    insights: [
      'Esta semana superaste tu meta de grasas en +14g/día; las principales fuentes fueron "Tostadas con aguacate y mantequilla" y "Pasta cremosa con pollo".',
      'Tu fibra promedió 19g/día (9g por debajo de tu meta), sobre todo los días sin avena o fruta.',
    ],
    actionableTips: [
      'En tus "Tostadas con aguacate y mantequilla", omite la mantequilla (el aguacate ya aporta grasa saludable) para ahorrar ~90 kcal y 10g de grasa al instante.',
      'En tu "Pasta cremosa con pollo", sustituye parte de la crema por yogur griego natural para sumar +14g de proteína y reducir la grasa a la mitad.',
      'Añade 1 cucharada de chía o una porción de fruta a tu desayuno habitual para cerrar tu meta diaria de fibra sin esfuerzo.',
    ],
  };
}
