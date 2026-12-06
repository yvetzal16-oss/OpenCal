import Database from '@tauri-apps/plugin-sql';
import { fetch as tauriFetch } from '@tauri-apps/plugin-http';
import { open as openDialog } from '@tauri-apps/plugin-dialog';
import { openUrl } from '@tauri-apps/plugin-opener';
import { invoke } from '@tauri-apps/api/core';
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
import type { PlatformBridge } from './bridge';

let dbPromise: Promise<Database> | null = null;
let saveQueue: Promise<void> = Promise.resolve();

async function getDb(): Promise<Database> {
  if (!dbPromise) {
    dbPromise = Database.load('sqlite:opencal.db');
  }
  return dbPromise;
}

async function persistMedia(filename: string, dataUrl?: string): Promise<string | null> {
  if (!dataUrl) return null;
  try {
    return await invoke<string>('save_media_data_url', { filename, dataUrl });
  } catch (err) {
    console.warn('Failed to save image to disk:', err);
    return null;
  }
}

async function loadMedia(relPath?: string | null): Promise<string | undefined> {
  if (!relPath) return undefined;
  try {
    const res = await invoke<string | null>('read_media_data_url', { relPath });
    return res ?? undefined;
  } catch {
    return undefined;
  }
}

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function loadAllFromSqlite(): Promise<AppDataDump | null> {
  const db = await getDb();

  const profiles = await db.select<Record<string, unknown>[]>(
    'SELECT * FROM user_profile WHERE id = 1',
  );
  const goalsRows = await db.select<Record<string, unknown>[]>(
    'SELECT * FROM user_goals WHERE id = 1',
  );
  const apiRows = await db.select<Record<string, unknown>[]>(
    'SELECT * FROM api_settings ORDER BY sort_order ASC',
  );
  const mealRows = await db.select<Record<string, unknown>[]>(
    'SELECT * FROM meal_logs ORDER BY logged_at DESC',
  );
  const itemRows = await db.select<Record<string, unknown>[]>(
    'SELECT * FROM meal_items ORDER BY sort_order ASC',
  );
  const savedRows = await db.select<Record<string, unknown>[]>(
    'SELECT * FROM saved_foods ORDER BY use_count DESC, created_at DESC',
  );
  const exerciseRows = await db.select<Record<string, unknown>[]>(
    'SELECT * FROM exercise_logs ORDER BY logged_at DESC',
  );
  const weightRows = await db.select<Record<string, unknown>[]>(
    'SELECT * FROM weight_logs ORDER BY log_date ASC',
  );
  const waterRows = await db.select<Record<string, unknown>[]>(
    'SELECT * FROM water_logs ORDER BY logged_at ASC',
  );
  const barcodeRows = await db.select<Record<string, unknown>[]>(
    'SELECT * FROM barcode_cache',
  );

  if (
    profiles.length === 0 &&
    mealRows.length === 0 &&
    apiRows.length === 0
  ) {
    return null;
  }

  const pRow = profiles[0];
  const profileLocale = pRow ? String(pRow.locale ?? 'es') : 'es';
  const profile: UserProfile | null = pRow
    ? {
        displayName: String(
          pRow.display_name ?? (profileLocale.toLowerCase().startsWith('en') ? 'User' : 'Usuario'),
        ),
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
        locale: profileLocale,
        onboardingCompleted: Number(pRow.onboarding_completed) === 1,
        createdAt: String(pRow.created_at),
        updatedAt: String(pRow.updated_at),
      }
    : null;

  const gRow = goalsRows[0];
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

  const apiSettings: ApiSettings[] = apiRows.map((r) => ({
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
  for (const r of itemRows) {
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
    mealRows.map(async (r) => {
      const id = String(r.id);
      const imageDataUrl = await loadMedia(r.image_path ? String(r.image_path) : null);
      const thumbDataUrl = await loadMedia(r.thumb_path ? String(r.thumb_path) : null);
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
        imageDataUrl,
        thumbDataUrl,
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
    savedRows.map(async (r) => ({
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
      thumbDataUrl: await loadMedia(r.thumb_path ? String(r.thumb_path) : null),
      barcodeValue: r.barcode_value ? String(r.barcode_value) : undefined,
      items: safeParseJson<MealItem[]>(r.items_json ? String(r.items_json) : null, []),
      useCount: Number(r.use_count),
      lastUsedAt: r.last_used_at ? String(r.last_used_at) : undefined,
      createdAt: String(r.created_at),
    })),
  );

  const exercises: ExerciseLog[] = exerciseRows.map((r) => ({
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

  const weights: WeightLog[] = weightRows.map((r) => ({
    id: String(r.id),
    logDate: String(r.log_date),
    weightKg: Number(r.weight_kg),
    note: r.note ? String(r.note) : undefined,
    createdAt: String(r.created_at),
  }));

  const waterLogs: WaterLog[] = waterRows.map((r) => ({
    id: String(r.id),
    logDate: String(r.log_date),
    amountMl: Number(r.amount_ml),
    loggedAt: String(r.logged_at),
  }));

  const barcodeCache: Record<string, BarcodeProduct> = {};
  for (const r of barcodeRows) {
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

async function saveAllToSqlite(data: AppDataDump): Promise<void> {
  const db = await getDb();

  await db.execute('DELETE FROM user_profile');
  if (data.profile) {
    const p = data.profile;
    await db.execute(
      `INSERT INTO user_profile (
        id, display_name, gender, birth_date, height_cm, starting_weight_kg,
        current_weight_kg, target_weight_kg, activity_level, activity_multiplier,
        goal_type, weekly_rate_kg, diet_style, unit_system, theme_mode, locale,
        onboarding_completed, created_at, updated_at
      ) VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)`,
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

  await db.execute('DELETE FROM user_goals');
  if (data.goals) {
    const g = data.goals;
    await db.execute(
      `INSERT INTO user_goals (
        id, effective_from, calories_target, protein_g_target, carbs_g_target, fat_g_target,
        fiber_g_target, sugar_g_limit, sodium_mg_limit, water_ml_target, steps_target,
        add_burned_calories, burned_calories_factor, rollover_enabled, rollover_cap_kcal, is_manual_override
      ) VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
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

  await db.execute('DELETE FROM api_settings');
  for (let i = 0; i < data.apiSettings.length; i++) {
    const s = data.apiSettings[i];
    await db.execute(
      `INSERT INTO api_settings (
        id, provider, display_name, model_name, base_url, secret_key_ref,
        is_active, max_image_px, jpeg_quality, last_tested_at, last_test_status, sort_order
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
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

  // Meal images are stored under <app_data_dir>/media/meals/ via Rust
  await db.execute('DELETE FROM meal_items');
  await db.execute('DELETE FROM meal_logs');
  for (const m of data.meals) {
    const imgPath = await persistMedia(`${m.id}.jpg`, m.imageDataUrl);
    const thumbPath = await persistMedia(`${m.id}_thumb.jpg`, m.thumbDataUrl);
    await db.execute(
      `INSERT INTO meal_logs (
        id, log_date, logged_at, source_type, status, error_message, meal_name, meal_category,
        servings, total_calories, total_protein_g, total_carbs_g, total_fat_g, total_fiber_g,
        total_sugar_g, total_sodium_mg, health_score, health_score_reason, confidence_overall,
        detected_hidden_risks_json, image_path, thumb_path, barcode_value, user_context_note,
        ai_provider_used, ai_model_used, previous_snapshot_json, is_bookmarked, created_at, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
        $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
        $21, $22, $23, $24, $25, $26, $27, $28, $29, $30
      )`,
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
      await db.execute(
        `INSERT INTO meal_items (
          id, meal_log_id, name, portion_label, grams, calories, protein_g, carbs_g, fat_g,
          fiber_g, sugar_g, sodium_mg, kcal_per_100g, protein_per_100g, carbs_per_100g,
          fat_per_100g, fiber_per_100g, sugar_per_100g, sodium_per_100g, confidence,
          is_hidden_ingredient, usda_search_term, sort_order
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
          $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
          $21, $22, $23
        )`,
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

  await db.execute('DELETE FROM saved_foods');
  for (const sf of data.savedFoods) {
    const thumbPath = await persistMedia(`saved_${sf.id}_thumb.jpg`, sf.thumbDataUrl);
    await db.execute(
      `INSERT INTO saved_foods (
        id, name, meal_category, default_servings, total_calories, total_protein_g,
        total_carbs_g, total_fat_g, total_fiber_g, total_sugar_g, total_sodium_mg,
        health_score, thumb_path, barcode_value, items_json, use_count, last_used_at, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)`,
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

  await db.execute('DELETE FROM exercise_logs');
  for (const ex of data.exercises) {
    await db.execute(
      `INSERT INTO exercise_logs (
        id, log_date, logged_at, exercise_type, title, duration_minutes, intensity, calories_burned, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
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

  await db.execute('DELETE FROM weight_logs');
  for (const w of data.weights) {
    await db.execute(
      `INSERT INTO weight_logs (id, log_date, weight_kg, note, created_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [w.id, w.logDate, w.weightKg, w.note ?? null, w.createdAt],
    );
  }

  await db.execute('DELETE FROM water_logs');
  for (const w of data.waterLogs) {
    await db.execute(
      `INSERT INTO water_logs (id, log_date, amount_ml, logged_at)
       VALUES ($1, $2, $3, $4)`,
      [w.id, w.logDate, w.amountMl, w.loggedAt],
    );
  }

  await db.execute('DELETE FROM barcode_cache');
  for (const prod of Object.values(data.barcodeCache)) {
    await db.execute(
      `INSERT INTO barcode_cache (
        barcode, product_name, brand, serving_size_g, kcal_per_100g, protein_per_100g,
        carbs_per_100g, fat_per_100g, fiber_per_100g, sugar_per_100g, sodium_mg_per_100g,
        nutriscore_grade, nova_group, health_score, health_score_reason, image_url, fetched_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)`,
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

export const tauriPlatformBridge: PlatformBridge = {
  runtime: 'tauri',

  storage: {
    async loadAll(): Promise<AppDataDump | null> {
      const fromDb = await loadAllFromSqlite();
      if (fromDb) return fromDb;

      // One-time migration from web LocalStorage on first Tauri boot
      try {
        const legacyRaw = window.localStorage.getItem('opencal_app_data_v1');
        if (legacyRaw) {
          const parsed = JSON.parse(legacyRaw) as AppDataDump;
          await saveAllToSqlite(parsed);
          // Migrate legacy LocalStorage secrets into the 0600 Tauri vault
          for (const key of Object.keys(window.localStorage)) {
            if (key.startsWith('opencal_secret::')) {
              const ref = key.replace('opencal_secret::', '');
              const val = window.localStorage.getItem(key) ?? '';
              if (val) {
                await invoke('vault_set_secret', { keyRef: ref, value: val });
              }
            }
          }
          return parsed;
        }
      } catch (err) {
        console.warn('Failed to auto-migrate data from LocalStorage:', err);
      }

      return null;
    },

    async saveAll(data: AppDataDump): Promise<void> {
      // Serialize concurrent writes to avoid SQLite write lock contention
      saveQueue = saveQueue.then(() => saveAllToSqlite(data)).catch((err) => {
        console.error('Failed to save to SQLite:', err);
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
        await db.execute(`DELETE FROM ${table}`);
      }
      window.localStorage.removeItem('opencal_app_data_v1');
    },
  },

  vault: {
    async getSecret(keyRef: string): Promise<string> {
      return await invoke<string>('vault_get_secret', { keyRef });
    },
    async setSecret(keyRef: string, value: string): Promise<void> {
      await invoke('vault_set_secret', { keyRef, value });
    },
    async deleteSecret(keyRef: string): Promise<void> {
      await invoke('vault_delete_secret', { keyRef });
    },
  },

  httpFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    return tauriFetch(input, init);
  },

  async pickImageFile(): Promise<File | null> {
    const isEn = typeof document !== 'undefined' && document.documentElement.lang === 'en';
    const selected = await openDialog({
      multiple: false,
      directory: false,
      title: isEn ? 'Select image' : 'Seleccionar imagen',
      filters: [
        {
          name: isEn ? 'Images' : 'Imágenes',
          extensions: ['png', 'jpg', 'jpeg', 'webp', 'heic', 'bmp'],
        },
      ],
    });

    if (!selected || Array.isArray(selected)) {
      return null;
    }

    const bytes = await invoke<number[]>('read_local_file_bytes', { path: selected });
    const fileName = selected.split(/[\\/]/).pop() || 'image.jpg';
    const ext = fileName.split('.').pop()?.toLowerCase() ?? 'jpg';
    const mimeMap: Record<string, string> = {
      png: 'image/png',
      webp: 'image/webp',
      heic: 'image/heic',
      bmp: 'image/bmp',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
    };
    const mimeType = mimeMap[ext] ?? 'image/jpeg';
    return new File([new Uint8Array(bytes)], fileName, { type: mimeType });
  },

  async openExternalUrl(url: string): Promise<void> {
    await openUrl(url);
  },
};
