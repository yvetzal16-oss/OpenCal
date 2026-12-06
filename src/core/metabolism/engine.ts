import type {
  ActivityLevel,
  DietStyle,
  ExerciseLog,
  Gender,
  GoalType,
  MealItem,
  MealLog,
  UserGoals,
  UserProfile,
  WaterLog,
} from '../../types/domain';

export const ACTIVITY_MULTIPLIERS: Record<Exclude<ActivityLevel, 'custom'>, number> = {
  low: 1.25, // 0-2 workouts/week
  moderate: 1.5, // 3-5 workouts/week
  high: 1.725, // 6+ workouts/week
};

export const DIET_MACRO_RATIOS: Record<
  Exclude<DietStyle, 'custom'>,
  { protein: number; carbs: number; fat: number }
> = {
  balanced: { protein: 0.3, carbs: 0.4, fat: 0.3 },
  high_protein: { protein: 0.35, carbs: 0.4, fat: 0.25 },
  keto: { protein: 0.25, carbs: 0.05, fat: 0.7 },
  pescatarian: { protein: 0.25, carbs: 0.45, fat: 0.3 },
  vegetarian: { protein: 0.25, carbs: 0.45, fat: 0.3 },
  vegan: { protein: 0.22, carbs: 0.53, fat: 0.25 },
};

export function toLocalDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + delta);
  return toLocalDateString(dt);
}

export function calculateAge(birthDate: string): number {
  const [y, m, d] = birthDate.split('-').map(Number);
  if (!y || !m || !d) return 28;
  const today = new Date();
  let age = today.getFullYear() - y;
  const monthDiff = today.getMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < d)) {
    age--;
  }
  return Math.max(13, Math.min(100, age));
}

/** Mifflin-St Jeor Basal Metabolic Rate (kcal/day) */
export function calculateBMR(weightKg: number, heightCm: number, age: number, gender: Gender): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  if (gender === 'male') return Math.round(base + 5);
  if (gender === 'female') return Math.round(base - 161);
  return Math.round(base - 78);
}

export function calculateTDEE(
  weightKg: number,
  heightCm: number,
  age: number,
  gender: Gender,
  multiplier: number,
): number {
  return Math.round(calculateBMR(weightKg, heightCm, age, gender) * multiplier);
}

export interface MetabolicPlanResult {
  bmr: number;
  tdee: number;
  caloriesTarget: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  sugarGLimit: number;
  sodiumMgLimit: number;
  waterMlTarget: number;
  estimatedGoalDate: string | null;
  safetyFloorApplied: boolean;
}

export function generateMetabolicPlan(input: {
  gender: Gender;
  birthDate: string;
  heightCm: number;
  currentWeightKg: number;
  targetWeightKg: number;
  activityLevel: ActivityLevel;
  activityMultiplier?: number;
  goalType: GoalType;
  weeklyRateKg: number;
  dietStyle: DietStyle;
}): MetabolicPlanResult {
  const age = calculateAge(input.birthDate);
  const multiplier =
    input.activityLevel === 'custom'
      ? input.activityMultiplier ?? 1.5
      : ACTIVITY_MULTIPLIERS[input.activityLevel];

  const bmr = calculateBMR(input.currentWeightKg, input.heightCm, age, input.gender);
  const tdee = Math.round(bmr * multiplier);

  // 1 kg body tissue ≈ 7,700 kcal => 1,100 kcal/day per kg/week
  const signedRate =
    input.goalType === 'maintain'
      ? 0
      : input.goalType === 'lose'
        ? -Math.abs(input.weeklyRateKg)
        : Math.abs(input.weeklyRateKg);

  const rawTarget = Math.round(tdee + signedRate * 1100);
  const minSafe = input.gender === 'male' ? 1500 : input.gender === 'female' ? 1200 : 1350;
  const safetyFloorApplied = input.goalType === 'lose' && rawTarget < minSafe;
  const caloriesTarget = Math.max(minSafe, rawTarget);

  const ratios =
    input.dietStyle === 'custom' ? DIET_MACRO_RATIOS.balanced : DIET_MACRO_RATIOS[input.dietStyle];

  const proteinG = Math.round((caloriesTarget * ratios.protein) / 4);
  const carbsG = Math.round((caloriesTarget * ratios.carbs) / 4);
  const fatG = Math.round((caloriesTarget * ratios.fat) / 9);
  const fiberG = Math.max(20, Math.round((caloriesTarget / 1000) * 14));
  const sugarGLimit = Math.round((caloriesTarget * 0.1) / 4);
  const sodiumMgLimit = 2300;
  const waterMlTarget = Math.min(4000, Math.max(2000, Math.round((input.currentWeightKg * 35) / 100) * 100));

  let estimatedGoalDate: string | null = null;
  const weightDiff = Math.abs(input.targetWeightKg - input.currentWeightKg);
  if (input.goalType !== 'maintain' && weightDiff > 0.1 && Math.abs(signedRate) > 0.05) {
    const daysNeeded = Math.ceil((weightDiff / Math.abs(signedRate)) * 7);
    estimatedGoalDate = addDays(toLocalDateString(), Math.min(daysNeeded, 1095));
  }

  return {
    bmr,
    tdee,
    caloriesTarget,
    proteinG,
    carbsG,
    fatG,
    fiberG,
    sugarGLimit,
    sodiumMgLimit,
    waterMlTarget,
    estimatedGoalDate,
    safetyFloorApplied,
  };
}

export function calculateBMI(weightKg: number, heightCm: number): {
  value: number;
  category: 'underweight' | 'healthy' | 'overweight' | 'obese';
  label: string;
} {
  const heightM = heightCm / 100;
  const value = Number((weightKg / (heightM * heightM)).toFixed(1));
  if (value < 18.5) return { value, category: 'underweight', label: 'Bajo peso' };
  if (value < 25) return { value, category: 'healthy', label: 'Saludable' };
  if (value < 30) return { value, category: 'overweight', label: 'Sobrepeso' };
  return { value, category: 'obese', label: 'Obesidad' };
}

export function recalculateMealTotals(items: MealItem[], servings: number) {
  const mult = Math.max(0.1, servings);
  const sum = items.reduce(
    (acc, item) => {
      acc.calories += item.calories;
      acc.proteinG += item.proteinG;
      acc.carbsG += item.carbsG;
      acc.fatG += item.fatG;
      acc.fiberG += item.fiberG;
      acc.sugarG += item.sugarG;
      acc.sodiumMg += item.sodiumMg;
      return acc;
    },
    { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, sugarG: 0, sodiumMg: 0 },
  );

  return {
    totalCalories: Math.round(sum.calories * mult),
    totalProteinG: Number((sum.proteinG * mult).toFixed(1)),
    totalCarbsG: Number((sum.carbsG * mult).toFixed(1)),
    totalFatG: Number((sum.fatG * mult).toFixed(1)),
    totalFiberG: Number((sum.fiberG * mult).toFixed(1)),
    totalSugarG: Number((sum.sugarG * mult).toFixed(1)),
    totalSodiumMg: Math.round(sum.sodiumMg * mult),
  };
}

export function scaleIngredientByGrams(item: MealItem, newGrams: number): MealItem {
  const grams = Math.max(0, Number(newGrams) || 0);
  const factor = grams / 100;
  return {
    ...item,
    grams,
    calories: Math.round(item.kcalPer100g * factor),
    proteinG: Number((item.proteinPer100g * factor).toFixed(1)),
    carbsG: Number((item.carbsPer100g * factor).toFixed(1)),
    fatG: Number((item.fatPer100g * factor).toFixed(1)),
    fiberG: Number((item.fiberPer100g * factor).toFixed(1)),
    sugarG: Number((item.sugarPer100g * factor).toFixed(1)),
    sodiumMg: Math.round(item.sodiumPer100g * factor),
  };
}

export function computeDailySummary(
  dateStr: string,
  meals: MealLog[],
  exercises: ExerciseLog[],
  waterLogs: WaterLog[],
  goals: UserGoals,
) {
  const dayMeals = meals.filter((m) => m.logDate === dateStr && m.status === 'completed');
  const dayExercises = exercises.filter((e) => e.logDate === dateStr);
  const dayWater = waterLogs.filter((w) => w.logDate === dateStr);

  const consumedCalories = Math.round(dayMeals.reduce((s, m) => s + m.totalCalories, 0));
  const consumedProtein = Number(dayMeals.reduce((s, m) => s + m.totalProteinG, 0).toFixed(1));
  const consumedCarbs = Number(dayMeals.reduce((s, m) => s + m.totalCarbsG, 0).toFixed(1));
  const consumedFat = Number(dayMeals.reduce((s, m) => s + m.totalFatG, 0).toFixed(1));
  const consumedFiber = Number(dayMeals.reduce((s, m) => s + m.totalFiberG, 0).toFixed(1));
  const consumedSugar = Number(dayMeals.reduce((s, m) => s + m.totalSugarG, 0).toFixed(1));
  const consumedSodium = Math.round(dayMeals.reduce((s, m) => s + m.totalSodiumMg, 0));
  const burnedCalories = Math.round(dayExercises.reduce((s, e) => s + e.caloriesBurned, 0));
  const waterMl = Math.max(0, dayWater.reduce((s, w) => s + w.amountMl, 0));

  // Only roll over unused calories if at least one meal was logged yesterday
  let rolloverKcal = 0;
  if (goals.rolloverEnabled) {
    const yesterday = addDays(dateStr, -1);
    const yesterdayMeals = meals.filter((m) => m.logDate === yesterday && m.status === 'completed');
    if (yesterdayMeals.length > 0) {
      const yesterdayConsumed = yesterdayMeals.reduce((s, m) => s + m.totalCalories, 0);
      const unused = Math.max(0, goals.caloriesTarget - yesterdayConsumed);
      rolloverKcal = Math.min(Math.round(unused), goals.rolloverCapKcal);
    }
  }

  const burnedBonus = goals.addBurnedCalories ? Math.round(burnedCalories * goals.burnedCaloriesFactor) : 0;
  const effectiveCalorieBudget = goals.caloriesTarget + rolloverKcal + burnedBonus;
  const remainingCalories = effectiveCalorieBudget - consumedCalories;

  const scoredMeals = dayMeals.filter((m) => typeof m.healthScore === 'number');
  const avgHealthScore =
    scoredMeals.length > 0
      ? Number(
          (
            scoredMeals.reduce((s, m) => s + (m.healthScore ?? 0), 0) / scoredMeals.length
          ).toFixed(1),
        )
      : null;

  return {
    dateStr,
    consumedCalories,
    effectiveCalorieBudget,
    remainingCalories,
    rolloverKcal,
    burnedCalories,
    burnedBonus,
    consumedProtein,
    consumedCarbs,
    consumedFat,
    consumedFiber,
    consumedSugar,
    consumedSodium,
    waterMl,
    avgHealthScore,
    mealCount: dayMeals.length,
  };
}

/** Consecutive logging streak ending today, or yesterday if nothing is logged today yet. */
export function calculateStreak(meals: MealLog[]): number {
  const loggedDates = new Set(
    meals.filter((m) => m.status === 'completed').map((m) => m.logDate),
  );
  if (loggedDates.size === 0) return 0;

  const today = toLocalDateString();
  let cursor = loggedDates.has(today) ? today : addDays(today, -1);
  if (!loggedDates.has(cursor)) return 0;

  let streak = 0;
  while (loggedDates.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

/** MET-based calorie burn estimate (kcal = MET * weightKg * hours). */
export function estimateExerciseCaloriesLocal(
  type: 'run' | 'weights',
  durationMinutes: number,
  intensity: 'low' | 'medium' | 'high',
  weightKg: number,
): number {
  const metTable = {
    run: { low: 6.0, medium: 9.0, high: 12.0 },
    weights: { low: 3.5, medium: 5.0, high: 6.5 },
  };
  const met = metTable[type][intensity];
  return Math.round(met * weightKg * (durationMinutes / 60));
}

export function buildDefaultGoals(profile: UserProfile): UserGoals {
  const plan = generateMetabolicPlan({
    gender: profile.gender,
    birthDate: profile.birthDate,
    heightCm: profile.heightCm,
    currentWeightKg: profile.currentWeightKg,
    targetWeightKg: profile.targetWeightKg,
    activityLevel: profile.activityLevel,
    activityMultiplier: profile.activityMultiplier,
    goalType: profile.goalType,
    weeklyRateKg: profile.weeklyRateKg,
    dietStyle: profile.dietStyle,
  });

  return {
    effectiveFrom: toLocalDateString(),
    caloriesTarget: plan.caloriesTarget,
    proteinGTarget: plan.proteinG,
    carbsGTarget: plan.carbsG,
    fatGTarget: plan.fatG,
    fiberGTarget: plan.fiberG,
    sugarGLimit: plan.sugarGLimit,
    sodiumMgLimit: plan.sodiumMgLimit,
    waterMlTarget: plan.waterMlTarget,
    stepsTarget: 10000,
    addBurnedCalories: false,
    burnedCaloriesFactor: 1.0,
    rolloverEnabled: false,
    rolloverCapKcal: 200,
    isManualOverride: false,
  };
}
