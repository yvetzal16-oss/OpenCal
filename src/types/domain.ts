export type Gender = 'male' | 'female' | 'other';
export type ActivityLevel = 'low' | 'moderate' | 'high' | 'custom';
export type GoalType = 'lose' | 'maintain' | 'gain';
export type DietStyle =
  | 'balanced'
  | 'high_protein'
  | 'keto'
  | 'pescatarian'
  | 'vegetarian'
  | 'vegan'
  | 'custom';
export type UnitSystem = 'metric' | 'imperial';
export type ThemeMode = 'light' | 'dark' | 'system';

export type AIProviderId =
  | 'gemini'
  | 'openrouter'
  | 'groq'
  | 'openai_compatible'
  | 'openai'
  | 'anthropic';
export type AnalysisMode = 'scan_food' | 'food_label' | 'text_describe' | 'fix_results';
export type MealCategory = 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'drink';
export type MealSourceType =
  | 'photo'
  | 'food_label'
  | 'barcode'
  | 'text'
  | 'voice'
  | 'manual'
  | 'saved_food';
export type MealStatus = 'analyzing' | 'completed' | 'failed';
export type ConfidenceLevel = 'high' | 'medium' | 'low';

export interface UserProfile {
  displayName: string;
  gender: Gender;
  birthDate: string; // YYYY-MM-DD
  heightCm: number;
  startingWeightKg: number;
  currentWeightKg: number;
  targetWeightKg: number;
  activityLevel: ActivityLevel;
  activityMultiplier: number;
  goalType: GoalType;
  weeklyRateKg: number; // negative for loss, positive for gain, 0 for maintain
  dietStyle: DietStyle;
  unitSystem: UnitSystem;
  themeMode: ThemeMode;
  locale: string;
  onboardingCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserGoals {
  effectiveFrom: string; // YYYY-MM-DD
  caloriesTarget: number;
  proteinGTarget: number;
  carbsGTarget: number;
  fatGTarget: number;
  fiberGTarget: number;
  sugarGLimit: number;
  sodiumMgLimit: number;
  waterMlTarget: number;
  stepsTarget: number;
  addBurnedCalories: boolean;
  burnedCaloriesFactor: number; // 0.5 or 1.0
  rolloverEnabled: boolean;
  rolloverCapKcal: number;
  isManualOverride: boolean;
}

export interface ApiSettings {
  id: string;
  provider: AIProviderId;
  displayName: string;
  modelName: string;
  baseUrl?: string;
  secretKeyRef: string;
  isActive: boolean;
  maxImagePx: number;
  jpegQuality: number;
  lastTestedAt?: string;
  lastTestStatus?: 'ok' | 'error';
}

export interface MealItem {
  id: string;
  name: string;
  portionLabel: string;
  grams: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  sugarG: number;
  sodiumMg: number;
  // Per-100g baseline used to recalculate macros when grams change
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  fiberPer100g: number;
  sugarPer100g: number;
  sodiumPer100g: number;
  confidence: ConfidenceLevel;
  isHiddenIngredient: boolean;
  usdaSearchTerm?: string;
}

export interface MealLogSnapshot {
  mealName: string;
  servings: number;
  healthScore?: number;
  healthScoreReason?: string;
  detectedHiddenRisks?: string[];
  items: MealItem[];
}

export interface MealLog {
  id: string;
  logDate: string; // YYYY-MM-DD
  loggedAt: string; // ISO string
  sourceType: MealSourceType;
  status: MealStatus;
  errorMessage?: string;
  mealName: string;
  mealCategory: MealCategory;
  servings: number;
  totalCalories: number;
  totalProteinG: number;
  totalCarbsG: number;
  totalFatG: number;
  totalFiberG: number;
  totalSugarG: number;
  totalSodiumMg: number;
  healthScore?: number;
  healthScoreReason?: string;
  confidenceOverall?: ConfidenceLevel;
  detectedHiddenRisks: string[];
  imageDataUrl?: string; // Data URL in memory/web; persisted as a relative file path on Tauri/Capacitor
  thumbDataUrl?: string;
  barcodeValue?: string;
  userContextNote?: string;
  aiProviderUsed?: string;
  aiModelUsed?: string;
  previousSnapshot?: MealLogSnapshot;
  isBookmarked: boolean;
  items: MealItem[];
  createdAt: string;
  updatedAt: string;
}

export interface SavedFood {
  id: string;
  name: string;
  mealCategory: MealCategory;
  defaultServings: number;
  totalCalories: number;
  totalProteinG: number;
  totalCarbsG: number;
  totalFatG: number;
  totalFiberG: number;
  totalSugarG: number;
  totalSodiumMg: number;
  healthScore?: number;
  thumbDataUrl?: string;
  barcodeValue?: string;
  items: MealItem[];
  useCount: number;
  lastUsedAt?: string;
  createdAt: string;
}

export interface ExerciseLog {
  id: string;
  logDate: string; // YYYY-MM-DD
  loggedAt: string;
  exerciseType: 'run' | 'weights' | 'ai_describe' | 'manual';
  title: string;
  durationMinutes?: number;
  intensity?: 'low' | 'medium' | 'high';
  caloriesBurned: number;
  createdAt: string;
}

export interface WeightLog {
  id: string;
  logDate: string; // YYYY-MM-DD
  weightKg: number;
  note?: string;
  createdAt: string;
}

export interface WaterLog {
  id: string;
  logDate: string; // YYYY-MM-DD
  amountMl: number;
  loggedAt: string;
}

export interface BarcodeProduct {
  barcode: string;
  productName: string;
  brand?: string;
  servingSizeG: number;
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  fiberPer100g: number;
  sugarPer100g: number;
  sodiumMgPer100g: number;
  nutriscoreGrade?: string;
  novaGroup?: number;
  healthScore?: number;
  healthScoreReason?: string;
  imageUrl?: string;
  fetchedAt: string;
}

export interface AppDataDump {
  version: number;
  exportedAt: string;
  profile: UserProfile | null;
  goals: UserGoals | null;
  apiSettings: ApiSettings[];
  meals: MealLog[];
  savedFoods: SavedFood[];
  exercises: ExerciseLog[];
  weights: WeightLog[];
  waterLogs: WaterLog[];
  barcodeCache: Record<string, BarcodeProduct>;
}
