import { CapacitorHttp } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Preferences } from '@capacitor/preferences';
import { Share } from '@capacitor/share';
import { LocalNotifications } from '@capacitor/local-notifications';
import { BarcodeFormat, BarcodeScanner } from '@capacitor-mlkit/barcode-scanning';
import {
  CapacitorSQLite,
  SQLiteConnection,
  type SQLiteDBConnection,
} from '@capacitor-community/sqlite';
import type {
  ApiSettings,
  AppDataDump,
  BarcodeProduct,
  ExerciseLog,
  MealItem,
  MealLog,
  SavedFood,
  UserGoals,
  UserProfile,
  WaterLog,
  WeightLog,
} from '../../types/domain';
import type { DailyReminderConfig, PlatformBridge } from './bridge';

const DB_NAME = 'opencal';
const VAULT_PREFIX = 'opencal_secret::';

const INIT_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS user_profile (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    display_name TEXT NOT NULL DEFAULT 'Usuario',
    gender TEXT NOT NULL,
    birth_date TEXT NOT NULL,
    height_cm REAL NOT NULL,
    starting_weight_kg REAL NOT NULL,
    current_weight_kg REAL NOT NULL,
    target_weight_kg REAL NOT NULL,
    activity_level TEXT NOT NULL,
    activity_multiplier REAL NOT NULL DEFAULT 1.5,
    goal_type TEXT NOT NULL,
    weekly_rate_kg REAL NOT NULL DEFAULT 0.5,
    diet_style TEXT NOT NULL DEFAULT 'balanced',
    unit_system TEXT NOT NULL DEFAULT 'metric',
    theme_mode TEXT NOT NULL DEFAULT 'light',
    locale TEXT NOT NULL DEFAULT 'es',
    onboarding_completed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS user_goals (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    effective_from TEXT NOT NULL,
    calories_target INTEGER NOT NULL,
    protein_g_target REAL NOT NULL,
    carbs_g_target REAL NOT NULL,
    fat_g_target REAL NOT NULL,
    fiber_g_target REAL NOT NULL DEFAULT 28,
    sugar_g_limit REAL NOT NULL DEFAULT 50,
    sodium_mg_limit REAL NOT NULL DEFAULT 2300,
    water_ml_target INTEGER NOT NULL DEFAULT 2500,
    steps_target INTEGER NOT NULL DEFAULT 10000,
    add_burned_calories INTEGER NOT NULL DEFAULT 0,
    burned_calories_factor REAL NOT NULL DEFAULT 1.0,
    rollover_enabled INTEGER NOT NULL DEFAULT 0,
    rollover_cap_kcal INTEGER NOT NULL DEFAULT 200,
    is_manual_override INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS api_settings (
    id TEXT PRIMARY KEY,
    provider TEXT NOT NULL,
    display_name TEXT NOT NULL,
    model_name TEXT NOT NULL,
    base_url TEXT,
    secret_key_ref TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 0,
    max_image_px INTEGER NOT NULL DEFAULT 1024,
    jpeg_quality REAL NOT NULL DEFAULT 0.82,
    last_tested_at TEXT,
    last_test_status TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS meal_logs (
    id TEXT PRIMARY KEY,
    log_date TEXT NOT NULL,
    logged_at TEXT NOT NULL,
    source_type TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'completed',
    error_message TEXT,
    meal_name TEXT NOT NULL,
    meal_category TEXT NOT NULL DEFAULT 'lunch',
    servings REAL NOT NULL DEFAULT 1.0,
    total_calories REAL NOT NULL DEFAULT 0,
    total_protein_g REAL NOT NULL DEFAULT 0,
    total_carbs_g REAL NOT NULL DEFAULT 0,
    total_fat_g REAL NOT NULL DEFAULT 0,
    total_fiber_g REAL NOT NULL DEFAULT 0,
    total_sugar_g REAL NOT NULL DEFAULT 0,
    total_sodium_mg REAL NOT NULL DEFAULT 0,
    health_score INTEGER,
    health_score_reason TEXT,
    confidence_overall TEXT,
    detected_hidden_risks_json TEXT NOT NULL DEFAULT '[]',
    image_path TEXT,
    thumb_path TEXT,
    barcode_value TEXT,
    user_context_note TEXT,
    ai_provider_used TEXT,
    ai_model_used TEXT,
    previous_snapshot_json TEXT,
    is_bookmarked INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS meal_items (
    id TEXT PRIMARY KEY,
    meal_log_id TEXT NOT NULL,
    name TEXT NOT NULL,
    portion_label TEXT NOT NULL DEFAULT '',
    grams REAL NOT NULL DEFAULT 100,
    calories REAL NOT NULL DEFAULT 0,
    protein_g REAL NOT NULL DEFAULT 0,
    carbs_g REAL NOT NULL DEFAULT 0,
    fat_g REAL NOT NULL DEFAULT 0,
    fiber_g REAL NOT NULL DEFAULT 0,
    sugar_g REAL NOT NULL DEFAULT 0,
    sodium_mg REAL NOT NULL DEFAULT 0,
    kcal_per_100g REAL NOT NULL DEFAULT 0,
    protein_per_100g REAL NOT NULL DEFAULT 0,
    carbs_per_100g REAL NOT NULL DEFAULT 0,
    fat_per_100g REAL NOT NULL DEFAULT 0,
    fiber_per_100g REAL NOT NULL DEFAULT 0,
    sugar_per_100g REAL NOT NULL DEFAULT 0,
    sodium_per_100g REAL NOT NULL DEFAULT 0,
    confidence TEXT NOT NULL DEFAULT 'medium',
    is_hidden_ingredient INTEGER NOT NULL DEFAULT 0,
    usda_search_term TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS saved_foods (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    meal_category TEXT NOT NULL DEFAULT 'lunch',
    default_servings REAL NOT NULL DEFAULT 1.0,
    total_calories REAL NOT NULL DEFAULT 0,
    total_protein_g REAL NOT NULL DEFAULT 0,
    total_carbs_g REAL NOT NULL DEFAULT 0,
    total_fat_g REAL NOT NULL DEFAULT 0,
    total_fiber_g REAL NOT NULL DEFAULT 0,
    total_sugar_g REAL NOT NULL DEFAULT 0,
    total_sodium_mg REAL NOT NULL DEFAULT 0,
    health_score INTEGER,
    thumb_path TEXT,
    barcode_value TEXT,
    items_json TEXT NOT NULL DEFAULT '[]',
    use_count INTEGER NOT NULL DEFAULT 0,
    last_used_at TEXT,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS exercise_logs (
    id TEXT PRIMARY KEY,
    log_date TEXT NOT NULL,
    logged_at TEXT NOT NULL,
    exercise_type TEXT NOT NULL,
    title TEXT NOT NULL,
    duration_minutes INTEGER,
    intensity TEXT,
    calories_burned REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS weight_logs (
    id TEXT PRIMARY KEY,
    log_date TEXT NOT NULL UNIQUE,
    weight_kg REAL NOT NULL,
    note TEXT,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS water_logs (
    id TEXT PRIMARY KEY,
    log_date TEXT NOT NULL,
    amount_ml INTEGER NOT NULL,
    logged_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS barcode_cache (
    barcode TEXT PRIMARY KEY,
    product_name TEXT NOT NULL,
    brand TEXT,
    serving_size_g REAL NOT NULL DEFAULT 100,
    kcal_per_100g REAL NOT NULL DEFAULT 0,
    protein_per_100g REAL NOT NULL DEFAULT 0,
    carbs_per_100g REAL NOT NULL DEFAULT 0,
    fat_per_100g REAL NOT NULL DEFAULT 0,
    fiber_per_100g REAL NOT NULL DEFAULT 0,
    sugar_per_100g REAL NOT NULL DEFAULT 0,
    sodium_mg_per_100g REAL NOT NULL DEFAULT 0,
    nutriscore_grade TEXT,
    nova_group INTEGER,
    health_score INTEGER,
    health_score_reason TEXT,
    image_url TEXT,
    fetched_at TEXT NOT NULL
);
`;

const sqlite = new SQLiteConnection(CapacitorSQLite);
let dbInstancePromise: Promise<SQLiteDBConnection> | null = null;
let saveQueue: Promise<void> = Promise.resolve();

async function getDb(): Promise<SQLiteDBConnection> {
  if (!dbInstancePromise) {
    dbInstancePromise = (async () => {
      const ret = await sqlite.checkConnectionsConsistency();
      const isConn = (await sqlite.isConnection(DB_NAME, false)).result;
      const db =
        ret.result && isConn
          ? await sqlite.retrieveConnection(DB_NAME, false)
          : await sqlite.createConnection(DB_NAME, false, 'no-encryption', 1, false);
      await db.open();
      await db.execute(INIT_SCHEMA_SQL);
      return db;
    })();
  }
  return dbInstancePromise;
}

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function saveMediaFile(filename: string, dataUrl?: string): Promise<string | null> {
  if (!dataUrl) return null;
  if (dataUrl.startsWith('http://') || dataUrl.startsWith('https://') || dataUrl.startsWith('media/')) {
    return dataUrl;
  }
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return null;
  const base64 = dataUrl.slice(commaIdx + 1);
  const relPath = `media/meals/${filename}`;
  try {
    await Filesystem.writeFile({
      path: relPath,
      data: base64,
      directory: Directory.Data,
      recursive: true,
    });
    return relPath;
  } catch (err) {
    console.warn('Failed to save image to Android filesystem:', err);
    return null;
  }
}

async function readMediaFile(relPath?: string | null): Promise<string | undefined> {
  if (!relPath) return undefined;
  if (relPath.startsWith('http://') || relPath.startsWith('https://') || relPath.startsWith('data:')) {
    return relPath;
  }
  try {
    const res = await Filesystem.readFile({
      path: relPath,
      directory: Directory.Data,
    });
    const b64 = typeof res.data === 'string' ? res.data : '';
    if (!b64) return undefined;
    return `data:image/jpeg;base64,${b64}`;
  } catch {
    return undefined;
  }
}

function base64ToFile(base64: string, format: string): File {
  const cleanExt = (format || 'jpeg').toLowerCase();
  const mime = cleanExt === 'png' ? 'image/png' : cleanExt === 'webp' ? 'image/webp' : 'image/jpeg';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], `opencal_${Date.now()}.${cleanExt}`, { type: mime });
}

async function takeOrPickPhoto(source: CameraSource): Promise<File | null> {
  try {
    const photo = await Camera.getPhoto({
      source,
      resultType: CameraResultType.Base64,
      quality: 85,
      allowEditing: false,
      correctOrientation: true,
    });
    if (!photo.base64String) return null;
    return base64ToFile(photo.base64String, photo.format || 'jpeg');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // Capacitor Camera throws when the user cancels; treat as null
    if (/cancel/i.test(msg)) return null;
    throw err;
  }
}

async function loadAllFromMobileSqlite(): Promise<AppDataDump | null> {
  const db = await getDb();

  const profiles = (await db.query('SELECT * FROM user_profile WHERE id = 1')).values ?? [];
  const goalsRows = (await db.query('SELECT * FROM user_goals WHERE id = 1')).values ?? [];
  const apiRows = (await db.query('SELECT * FROM api_settings ORDER BY sort_order ASC')).values ?? [];
  const mealRows = (await db.query('SELECT * FROM meal_logs ORDER BY logged_at DESC')).values ?? [];
  const itemRows = (await db.query('SELECT * FROM meal_items ORDER BY sort_order ASC')).values ?? [];
  const savedRows = (await db.query('SELECT * FROM saved_foods ORDER BY use_count DESC, created_at DESC')).values ?? [];
  const exerciseRows = (await db.query('SELECT * FROM exercise_logs ORDER BY logged_at DESC')).values ?? [];
  const weightRows = (await db.query('SELECT * FROM weight_logs ORDER BY log_date ASC')).values ?? [];
  const waterRows = (await db.query('SELECT * FROM water_logs ORDER BY logged_at ASC')).values ?? [];
  const barcodeRows = (await db.query('SELECT * FROM barcode_cache')).values ?? [];

  if (profiles.length === 0 && mealRows.length === 0 && apiRows.length === 0) {
    return null;
  }

  const pRow = profiles[0] as Record<string, unknown> | undefined;
  const profile: UserProfile | null = pRow
    ? {
        displayName: String(pRow.display_name ?? 'Usuario'),
        gender: pRow.gender as UserProfile['gender'],
        birthDate: String(pRow.birth_date),
        heightCm: Number(pRow.height_cm),
        startingWeightKg: Number(pRow.starting_weight_kg),
        currentWeightKg: Number(pRow.current_weight_kg),
        targetWeightKg: Number(pRow.target_weight_kg),
        activityLevel: pRow.activity_level as UserProfile['activityLevel'],
        activityMultiplier: Number(pRow.activity_multiplier),
        goalType: pRow.goal_type as UserProfile['goalType'],
        weeklyRateKg: Number(pRow.weekly_rate_kg),
        dietStyle: pRow.diet_style as UserProfile['dietStyle'],
        unitSystem: pRow.unit_system as UserProfile['unitSystem'],
        themeMode: pRow.theme_mode as UserProfile['themeMode'],
        locale: String(pRow.locale ?? 'es'),
        onboardingCompleted: Number(pRow.onboarding_completed) === 1,
        createdAt: String(pRow.created_at),
        updatedAt: String(pRow.updated_at),
      }
    : null;

  const gRow = goalsRows[0] as Record<string, unknown> | undefined;
  const goals: UserGoals | null = gRow
    ? {
        effectiveFrom: String(gRow.effective_from),
        caloriesTarget: Number(gRow.calories_target),
        proteinGTarget: Number(gRow.protein_g_target),
        carbsGTarget: Number(gRow.carbs_g_target),
        fatGTarget: Number(gRow.fat_g_target),
        fiberGTarget: Number(gRow.fiber_g_target),
        sugarGLimit: Number(gRow.sugar_g_limit),
        sodiumMgLimit: Number(gRow.sodium_mg_limit),
        waterMlTarget: Number(gRow.water_ml_target),
        stepsTarget: Number(gRow.steps_target),
        addBurnedCalories: Number(gRow.add_burned_calories) === 1,
        burnedCaloriesFactor: Number(gRow.burned_calories_factor),
        rolloverEnabled: Number(gRow.rollover_enabled) === 1,
        rolloverCapKcal: Number(gRow.rollover_cap_kcal),
        isManualOverride: Number(gRow.is_manual_override) === 1,
      }
    : null;

  const apiSettings: ApiSettings[] = apiRows.map((r: Record<string, unknown>) => ({
    id: String(r.id),
    provider: r.provider as ApiSettings['provider'],
    displayName: String(r.display_name),
    modelName: String(r.model_name),
    baseUrl: r.base_url ? String(r.base_url) : undefined,
    secretKeyRef: String(r.secret_key_ref),
    isActive: Number(r.is_active) === 1,
    maxImagePx: Number(r.max_image_px),
    jpegQuality: Number(r.jpeg_quality),
    lastTestedAt: r.last_tested_at ? String(r.last_tested_at) : undefined,
    lastTestStatus: r.last_test_status
      ? (String(r.last_test_status) as 'ok' | 'error')
      : undefined,
  }));

  const itemsByMeal = new Map<string, MealItem[]>();
  for (const r of itemRows as Record<string, unknown>[]) {
    const mealId = String(r.meal_log_id);
    const arr = itemsByMeal.get(mealId) ?? [];
    arr.push({
      id: String(r.id),
      name: String(r.name),
      portionLabel: String(r.portion_label ?? ''),
      grams: Number(r.grams),
      calories: Number(r.calories),
      proteinG: Number(r.protein_g),
      carbsG: Number(r.carbs_g),
      fatG: Number(r.fat_g),
      fiberG: Number(r.fiber_g),
      sugarG: Number(r.sugar_g),
      sodiumMg: Number(r.sodium_mg),
      kcalPer100g: Number(r.kcal_per_100g),
      proteinPer100g: Number(r.protein_per_100g),
      carbsPer100g: Number(r.carbs_per_100g),
      fatPer100g: Number(r.fat_per_100g),
      fiberPer100g: Number(r.fiber_per_100g),
      sugarPer100g: Number(r.sugar_per_100g),
      sodiumPer100g: Number(r.sodium_per_100g),
      confidence: (r.confidence as MealItem['confidence']) ?? 'medium',
      isHiddenIngredient: Number(r.is_hidden_ingredient) === 1,
      usdaSearchTerm: r.usda_search_term ? String(r.usda_search_term) : undefined,
    });
    itemsByMeal.set(mealId, arr);
  }

  const meals: MealLog[] = await Promise.all(
    (mealRows as Record<string, unknown>[]).map(async (r) => {
      const id = String(r.id);
      return {
        id,
        logDate: String(r.log_date),
        loggedAt: String(r.logged_at),
        sourceType: r.source_type as MealLog['sourceType'],
        status: r.status as MealLog['status'],
        errorMessage: r.error_message ? String(r.error_message) : undefined,
        mealName: String(r.meal_name),
        mealCategory: r.meal_category as MealLog['mealCategory'],
        servings: Number(r.servings),
        totalCalories: Number(r.total_calories),
        totalProteinG: Number(r.total_protein_g),
        totalCarbsG: Number(r.total_carbs_g),
        totalFatG: Number(r.total_fat_g),
        totalFiberG: Number(r.total_fiber_g),
        totalSugarG: Number(r.total_sugar_g),
        totalSodiumMg: Number(r.total_sodium_mg),
        healthScore: r.health_score != null ? Number(r.health_score) : undefined,
        healthScoreReason: r.health_score_reason ? String(r.health_score_reason) : undefined,
        confidenceOverall: r.confidence_overall
          ? (String(r.confidence_overall) as MealLog['confidenceOverall'])
          : undefined,
        detectedHiddenRisks: safeParseJson<string[]>(
          r.detected_hidden_risks_json ? String(r.detected_hidden_risks_json) : null,
          [],
        ),
        imageDataUrl: await readMediaFile(r.image_path ? String(r.image_path) : null),
        thumbDataUrl: await readMediaFile(r.thumb_path ? String(r.thumb_path) : null),
        barcodeValue: r.barcode_value ? String(r.barcode_value) : undefined,
        userContextNote: r.user_context_note ? String(r.user_context_note) : undefined,
        aiProviderUsed: r.ai_provider_used ? String(r.ai_provider_used) : undefined,
        aiModelUsed: r.ai_model_used ? String(r.ai_model_used) : undefined,
        previousSnapshot: safeParseJson(
          r.previous_snapshot_json ? String(r.previous_snapshot_json) : null,
          undefined,
        ),
        isBookmarked: Number(r.is_bookmarked) === 1,
        items: itemsByMeal.get(id) ?? [],
        createdAt: String(r.created_at),
        updatedAt: String(r.updated_at),
      };
    }),
  );

  const savedFoods: SavedFood[] = await Promise.all(
    (savedRows as Record<string, unknown>[]).map(async (r) => ({
      id: String(r.id),
      name: String(r.name),
      mealCategory: r.meal_category as SavedFood['mealCategory'],
      defaultServings: Number(r.default_servings),
      totalCalories: Number(r.total_calories),
      totalProteinG: Number(r.total_protein_g),
      totalCarbsG: Number(r.total_carbs_g),
      totalFatG: Number(r.total_fat_g),
      totalFiberG: Number(r.total_fiber_g),
      totalSugarG: Number(r.total_sugar_g),
      totalSodiumMg: Number(r.total_sodium_mg),
      healthScore: r.health_score != null ? Number(r.health_score) : undefined,
      thumbDataUrl: await readMediaFile(r.thumb_path ? String(r.thumb_path) : null),
      barcodeValue: r.barcode_value ? String(r.barcode_value) : undefined,
      items: safeParseJson<MealItem[]>(r.items_json ? String(r.items_json) : null, []),
      useCount: Number(r.use_count),
      lastUsedAt: r.last_used_at ? String(r.last_used_at) : undefined,
      createdAt: String(r.created_at),
    })),
  );

  const exercises: ExerciseLog[] = (exerciseRows as Record<string, unknown>[]).map((r) => ({
    id: String(r.id),
    logDate: String(r.log_date),
    loggedAt: String(r.logged_at),
    exerciseType: r.exercise_type as ExerciseLog['exerciseType'],
    title: String(r.title),
    durationMinutes: r.duration_minutes != null ? Number(r.duration_minutes) : undefined,
    intensity: r.intensity ? (String(r.intensity) as ExerciseLog['intensity']) : undefined,
    caloriesBurned: Number(r.calories_burned),
    createdAt: String(r.created_at),
  }));

  const weights: WeightLog[] = (weightRows as Record<string, unknown>[]).map((r) => ({
    id: String(r.id),
    logDate: String(r.log_date),
    weightKg: Number(r.weight_kg),
    note: r.note ? String(r.note) : undefined,
    createdAt: String(r.created_at),
  }));

  const waterLogs: WaterLog[] = (waterRows as Record<string, unknown>[]).map((r) => ({
    id: String(r.id),
    logDate: String(r.log_date),
    amountMl: Number(r.amount_ml),
    loggedAt: String(r.logged_at),
  }));

  const barcodeCache: Record<string, BarcodeProduct> = {};
  for (const r of barcodeRows as Record<string, unknown>[]) {
    const code = String(r.barcode);
    barcodeCache[code] = {
      barcode: code,
      productName: String(r.product_name),
      brand: r.brand ? String(r.brand) : undefined,
      servingSizeG: Number(r.serving_size_g),
      kcalPer100g: Number(r.kcal_per_100g),
      proteinPer100g: Number(r.protein_per_100g),
      carbsPer100g: Number(r.carbs_per_100g),
      fatPer100g: Number(r.fat_per_100g),
      fiberPer100g: Number(r.fiber_per_100g),
      sugarPer100g: Number(r.sugar_per_100g),
      sodiumMgPer100g: Number(r.sodium_mg_per_100g),
      nutriscoreGrade: r.nutriscore_grade ? String(r.nutriscore_grade) : undefined,
      novaGroup: r.nova_group != null ? Number(r.nova_group) : undefined,
      healthScore: r.health_score != null ? Number(r.health_score) : undefined,
      healthScoreReason: r.health_score_reason ? String(r.health_score_reason) : undefined,
      imageUrl: r.image_url ? String(r.image_url) : undefined,
      fetchedAt: String(r.fetched_at),
    };
  }

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    profile,
    goals,
    apiSettings,
    meals,
    savedFoods,
    exercises,
    weights,
    waterLogs,
    barcodeCache,
  };
}

async function saveAllToMobileSqlite(data: AppDataDump): Promise<void> {
  const db = await getDb();

  await db.run('DELETE FROM user_profile');
  if (data.profile) {
    const p = data.profile;
    await db.run(
      `INSERT INTO user_profile (
        id, display_name, gender, birth_date, height_cm, starting_weight_kg,
        current_weight_kg, target_weight_kg, activity_level, activity_multiplier,
        goal_type, weekly_rate_kg, diet_style, unit_system, theme_mode, locale,
        onboarding_completed, created_at, updated_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        p.displayName,
        p.gender,
        p.birthDate,
        p.heightCm,
        p.startingWeightKg,
        p.currentWeightKg,
        p.targetWeightKg,
        p.activityLevel,
        p.activityMultiplier,
        p.goalType,
        p.weeklyRateKg,
        p.dietStyle,
        p.unitSystem,
        p.themeMode,
        p.locale,
        p.onboardingCompleted ? 1 : 0,
        p.createdAt,
        p.updatedAt,
      ],
    );
  }

  await db.run('DELETE FROM user_goals');
  if (data.goals) {
    const g = data.goals;
    await db.run(
      `INSERT INTO user_goals (
        id, effective_from, calories_target, protein_g_target, carbs_g_target, fat_g_target,
        fiber_g_target, sugar_g_limit, sodium_mg_limit, water_ml_target, steps_target,
        add_burned_calories, burned_calories_factor, rollover_enabled, rollover_cap_kcal, is_manual_override
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        g.effectiveFrom,
        g.caloriesTarget,
        g.proteinGTarget,
        g.carbsGTarget,
        g.fatGTarget,
        g.fiberGTarget,
        g.sugarGLimit,
        g.sodiumMgLimit,
        g.waterMlTarget,
        g.stepsTarget,
        g.addBurnedCalories ? 1 : 0,
        g.burnedCaloriesFactor,
        g.rolloverEnabled ? 1 : 0,
        g.rolloverCapKcal,
        g.isManualOverride ? 1 : 0,
      ],
    );
  }

  await db.run('DELETE FROM api_settings');
  for (let i = 0; i < data.apiSettings.length; i++) {
    const s = data.apiSettings[i];
    await db.run(
      `INSERT INTO api_settings (
        id, provider, display_name, model_name, base_url, secret_key_ref,
        is_active, max_image_px, jpeg_quality, last_tested_at, last_test_status, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        s.id,
        s.provider,
        s.displayName,
        s.modelName,
        s.baseUrl ?? null,
        s.secretKeyRef,
        s.isActive ? 1 : 0,
        s.maxImagePx,
        s.jpegQuality,
        s.lastTestedAt ?? null,
        s.lastTestStatus ?? null,
        i,
      ],
    );
  }

  await db.run('DELETE FROM meal_items');
  await db.run('DELETE FROM meal_logs');
  for (const m of data.meals) {
    const imgPath = await saveMediaFile(`${m.id}.jpg`, m.imageDataUrl);
    const thumbPath = await saveMediaFile(`${m.id}_thumb.jpg`, m.thumbDataUrl);
    await db.run(
      `INSERT INTO meal_logs (
        id, log_date, logged_at, source_type, status, error_message, meal_name, meal_category,
        servings, total_calories, total_protein_g, total_carbs_g, total_fat_g, total_fiber_g,
        total_sugar_g, total_sodium_mg, health_score, health_score_reason, confidence_overall,
        detected_hidden_risks_json, image_path, thumb_path, barcode_value, user_context_note,
        ai_provider_used, ai_model_used, previous_snapshot_json, is_bookmarked, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        m.id,
        m.logDate,
        m.loggedAt,
        m.sourceType,
        m.status,
        m.errorMessage ?? null,
        m.mealName,
        m.mealCategory,
        m.servings,
        m.totalCalories,
        m.totalProteinG,
        m.totalCarbsG,
        m.totalFatG,
        m.totalFiberG,
        m.totalSugarG,
        m.totalSodiumMg,
        m.healthScore ?? null,
        m.healthScoreReason ?? null,
        m.confidenceOverall ?? null,
        JSON.stringify(m.detectedHiddenRisks ?? []),
        imgPath,
        thumbPath,
        m.barcodeValue ?? null,
        m.userContextNote ?? null,
        m.aiProviderUsed ?? null,
        m.aiModelUsed ?? null,
        m.previousSnapshot ? JSON.stringify(m.previousSnapshot) : null,
        m.isBookmarked ? 1 : 0,
        m.createdAt,
        m.updatedAt,
      ],
    );

    for (let idx = 0; idx < m.items.length; idx++) {
      const it = m.items[idx];
      await db.run(
        `INSERT INTO meal_items (
          id, meal_log_id, name, portion_label, grams, calories, protein_g, carbs_g, fat_g,
          fiber_g, sugar_g, sodium_mg, kcal_per_100g, protein_per_100g, carbs_per_100g,
          fat_per_100g, fiber_per_100g, sugar_per_100g, sodium_per_100g, confidence,
          is_hidden_ingredient, usda_search_term, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          it.id,
          m.id,
          it.name,
          it.portionLabel,
          it.grams,
          it.calories,
          it.proteinG,
          it.carbsG,
          it.fatG,
          it.fiberG,
          it.sugarG,
          it.sodiumMg,
          it.kcalPer100g,
          it.proteinPer100g,
          it.carbsPer100g,
          it.fatPer100g,
          it.fiberPer100g,
          it.sugarPer100g,
          it.sodiumPer100g,
          it.confidence,
          it.isHiddenIngredient ? 1 : 0,
          it.usdaSearchTerm ?? null,
          idx,
        ],
      );
    }
  }

  await db.run('DELETE FROM saved_foods');
  for (const sf of data.savedFoods) {
    const thumbPath = await saveMediaFile(`saved_${sf.id}_thumb.jpg`, sf.thumbDataUrl);
    await db.run(
      `INSERT INTO saved_foods (
        id, name, meal_category, default_servings, total_calories, total_protein_g,
        total_carbs_g, total_fat_g, total_fiber_g, total_sugar_g, total_sodium_mg,
        health_score, thumb_path, barcode_value, items_json, use_count, last_used_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        sf.id,
        sf.name,
        sf.mealCategory,
        sf.defaultServings,
        sf.totalCalories,
        sf.totalProteinG,
        sf.totalCarbsG,
        sf.totalFatG,
        sf.totalFiberG,
        sf.totalSugarG,
        sf.totalSodiumMg,
        sf.healthScore ?? null,
        thumbPath,
        sf.barcodeValue ?? null,
        JSON.stringify(sf.items ?? []),
        sf.useCount,
        sf.lastUsedAt ?? null,
        sf.createdAt,
      ],
    );
  }

  await db.run('DELETE FROM exercise_logs');
  for (const ex of data.exercises) {
    await db.run(
      `INSERT INTO exercise_logs (
        id, log_date, logged_at, exercise_type, title, duration_minutes, intensity, calories_burned, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        ex.id,
        ex.logDate,
        ex.loggedAt,
        ex.exerciseType,
        ex.title,
        ex.durationMinutes ?? null,
        ex.intensity ?? null,
        ex.caloriesBurned,
        ex.createdAt,
      ],
    );
  }

  await db.run('DELETE FROM weight_logs');
  for (const w of data.weights) {
    await db.run(
      `INSERT INTO weight_logs (id, log_date, weight_kg, note, created_at) VALUES (?, ?, ?, ?, ?)`,
      [w.id, w.logDate, w.weightKg, w.note ?? null, w.createdAt],
    );
  }

  await db.run('DELETE FROM water_logs');
  for (const w of data.waterLogs) {
    await db.run(
      `INSERT INTO water_logs (id, log_date, amount_ml, logged_at) VALUES (?, ?, ?, ?)`,
      [w.id, w.logDate, w.amountMl, w.loggedAt],
    );
  }

  await db.run('DELETE FROM barcode_cache');
  for (const prod of Object.values(data.barcodeCache)) {
    await db.run(
      `INSERT INTO barcode_cache (
        barcode, product_name, brand, serving_size_g, kcal_per_100g, protein_per_100g,
        carbs_per_100g, fat_per_100g, fiber_per_100g, sugar_per_100g, sodium_mg_per_100g,
        nutriscore_grade, nova_group, health_score, health_score_reason, image_url, fetched_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        prod.barcode,
        prod.productName,
        prod.brand ?? null,
        prod.servingSizeG,
        prod.kcalPer100g,
        prod.proteinPer100g,
        prod.carbsPer100g,
        prod.fatPer100g,
        prod.fiberPer100g,
        prod.sugarPer100g,
        prod.sodiumMgPer100g,
        prod.nutriscoreGrade ?? null,
        prod.novaGroup ?? null,
        prod.healthScore ?? null,
        prod.healthScoreReason ?? null,
        prod.imageUrl ?? null,
        prod.fetchedAt,
      ],
    );
  }
}

function normalizeHeaders(headers?: HeadersInit): Record<string, string> {
  const out: Record<string, string> = {};
  if (!headers) return out;
  if (headers instanceof Headers) {
    headers.forEach((v, k) => {
      out[k] = v;
    });
  } else if (Array.isArray(headers)) {
    for (const [k, v] of headers) out[k] = v;
  } else {
    Object.assign(out, headers);
  }
  return out;
}

export const capacitorPlatformBridge: PlatformBridge = {
  runtime: 'capacitor',

  storage: {
    async loadAll(): Promise<AppDataDump | null> {
      return await loadAllFromMobileSqlite();
    },

    async saveAll(data: AppDataDump): Promise<void> {
      saveQueue = saveQueue.then(() => saveAllToMobileSqlite(data)).catch((err) => {
        console.error('Failed to save to Android SQLite:', err);
      });
      await saveQueue;
    },

    async clearAll(): Promise<void> {
      const db = await getDb();
      for (const table of [
        'meal_items',
        'meal_logs',
        'saved_foods',
        'exercise_logs',
        'weight_logs',
        'water_logs',
        'barcode_cache',
        'user_goals',
        'user_profile',
        'api_settings',
      ]) {
        await db.run(`DELETE FROM ${table}`);
      }
    },
  },

  vault: {
    async getSecret(keyRef: string): Promise<string> {
      const { value } = await Preferences.get({ key: `${VAULT_PREFIX}${keyRef}` });
      return value ?? '';
    },
    async setSecret(keyRef: string, value: string): Promise<void> {
      const trimmed = value.trim();
      if (!trimmed) {
        await Preferences.remove({ key: `${VAULT_PREFIX}${keyRef}` });
      } else {
        await Preferences.set({ key: `${VAULT_PREFIX}${keyRef}`, value: trimmed });
      }
    },
    async deleteSecret(keyRef: string): Promise<void> {
      await Preferences.remove({ key: `${VAULT_PREFIX}${keyRef}` });
    },
  },

  async httpFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const method = (init?.method ?? 'GET').toUpperCase();
    const headers = normalizeHeaders(init?.headers);

    let data: unknown = undefined;
    if (typeof init?.body === 'string') {
      if (headers['Content-Type']?.includes('application/json') || headers['content-type']?.includes('application/json')) {
        try {
          data = JSON.parse(init.body);
        } catch {
          data = init.body;
        }
      } else {
        data = init.body;
      }
    }

    if (init?.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const requestPromise = CapacitorHttp.request({
      url,
      method,
      headers,
      data,
      responseType: 'text',
      connectTimeout: 20000,
      readTimeout: 55000,
    });

    const res = init?.signal
      ? await new Promise<Awaited<typeof requestPromise>>((resolve, reject) => {
          const onAbort = () => reject(new DOMException('Aborted', 'AbortError'));
          init.signal!.addEventListener('abort', onAbort, { once: true });
          requestPromise.then(
            (val) => {
              init.signal!.removeEventListener('abort', onAbort);
              resolve(val);
            },
            (err) => {
              init.signal!.removeEventListener('abort', onAbort);
              reject(err);
            },
          );
        })
      : await requestPromise;

    const textPayload =
      typeof res.data === 'string' ? res.data : JSON.stringify(res.data ?? '');

    return new Response(textPayload, {
      status: res.status,
      headers: res.headers,
    });
  },

  async capturePhoto(): Promise<File | null> {
    return await takeOrPickPhoto(CameraSource.Camera);
  },

  async pickImageFile(): Promise<File | null> {
    return await takeOrPickPhoto(CameraSource.Photos);
  },

  async scanBarcodeNative(): Promise<string | null> {
    const isEn = typeof document !== 'undefined' && document.documentElement.lang === 'en';
    const { available } = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable();
    if (!available) {
      await BarcodeScanner.installGoogleBarcodeScannerModule();
      throw new Error(
        isEn
          ? 'Google Play Services is installing the ML Kit scanner module in the background. Wait 10 seconds and tap "Scan barcode" again.'
          : 'Google Play Services está instalando el módulo del escáner ML Kit en segundo plano. Espera 10 segundos y vuelve a tocar "Escanear código".',
      );
    }

    try {
      const result = await BarcodeScanner.scan({
        formats: [
          BarcodeFormat.Ean13,
          BarcodeFormat.Ean8,
          BarcodeFormat.UpcA,
          BarcodeFormat.UpcE,
          BarcodeFormat.Code128,
          BarcodeFormat.Code39,
          BarcodeFormat.Itf,
        ],
        autoZoom: true,
      });
      const first = result.barcodes?.[0];
      const raw = first?.rawValue || first?.displayValue || '';
      return raw ? raw.replace(/\D/g, '') || raw.trim() : null;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/cancel/i.test(msg)) return null;
      throw err;
    }
  },

  async shareJsonFile(filename: string, jsonContent: string): Promise<void> {
    const isEn = typeof document !== 'undefined' && document.documentElement.lang === 'en';
    await Filesystem.writeFile({
      path: filename,
      data: jsonContent,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    const { uri } = await Filesystem.getUri({
      path: filename,
      directory: Directory.Cache,
    });
    await Share.share({
      title: isEn ? 'OpenCal Backup' : 'Respaldo OpenCal',
      text: isEn ? 'OpenCal local backup file (JSON)' : 'Archivo de respaldo local de OpenCal (JSON)',
      url: uri,
      dialogTitle: isEn ? 'Share or save OpenCal backup' : 'Compartir o guardar respaldo OpenCal',
    });
  },

  async openExternalUrl(url: string): Promise<void> {
    window.open(url, '_blank', 'noopener,noreferrer');
  },

  notifications: {
    async syncDailyReminders(reminders: DailyReminderConfig[]) {
      const isEn = typeof document !== 'undefined' && document.documentElement.lang === 'en';
      const anyEnabled = reminders.some((r) => r.enabled);
      const ids = reminders.map((r) => ({ id: r.id }));

      // Cancel all pending notifications so deleted or edited reminders do not linger
      try {
        const pending = await LocalNotifications.getPending();
        const pendingIds = (pending.notifications ?? []).map((n) => ({ id: n.id }));
        const combinedMap = new Map<number, { id: number }>();
        for (const item of [...ids, ...pendingIds]) {
          combinedMap.set(item.id, item);
        }
        const toCancel = Array.from(combinedMap.values());
        if (toCancel.length > 0) {
          await LocalNotifications.cancel({ notifications: toCancel });
        }
      } catch {
        // Ignore if none were scheduled
      }

      if (!anyEnabled) {
        return {
          granted: true,
          scheduledCount: 0,
          message: isEn ? 'Reminders turned off.' : 'Recordatorios desactivados.',
        };
      }

      let perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted') {
        perm = await LocalNotifications.requestPermissions();
      }
      if (perm.display !== 'granted') {
        return {
          granted: false,
          scheduledCount: 0,
          message: isEn
            ? 'Notification permission denied. Enable it in Android Settings for OpenCal.'
            : 'Permiso de notificaciones denegado. Actívalo en los ajustes de Android para OpenCal.',
        };
      }

      try {
        await LocalNotifications.createChannel({
          id: 'opencal_reminders',
          name: isEn ? 'OpenCal Reminders' : 'Recordatorios OpenCal',
          description: isEn ? 'Daily meal & streak alerts' : 'Avisos diarios de comidas y racha',
          importance: 3,
        });
      } catch {
        // Channel creation is Android-only / idempotent
      }

      const toSchedule = reminders
        .filter((r) => r.enabled)
        .map((r) => ({
          id: r.id,
          title: r.title,
          body: r.body,
          channelId: 'opencal_reminders',
          schedule: {
            on: { hour: r.hour, minute: r.minute },
            repeats: true,
            allowWhileIdle: true,
          },
        }));

      await LocalNotifications.schedule({ notifications: toSchedule });
      return {
        granted: true,
        scheduledCount: toSchedule.length,
        message: isEn
          ? `${toSchedule.length} daily reminder(s) scheduled on your device.`
          : `${toSchedule.length} recordatorio(s) diarios programados en tu dispositivo.`,
      };
    },
  },
};
