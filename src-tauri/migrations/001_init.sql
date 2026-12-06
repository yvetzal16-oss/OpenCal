PRAGMA foreign_keys = ON;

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
CREATE INDEX IF NOT EXISTS idx_meal_logs_date ON meal_logs(log_date, logged_at DESC);

CREATE TABLE IF NOT EXISTS meal_items (
    id TEXT PRIMARY KEY,
    meal_log_id TEXT NOT NULL REFERENCES meal_logs(id) ON DELETE CASCADE,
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
CREATE INDEX IF NOT EXISTS idx_meal_items_meal ON meal_items(meal_log_id, sort_order);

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
CREATE INDEX IF NOT EXISTS idx_exercise_logs_date ON exercise_logs(log_date);

CREATE TABLE IF NOT EXISTS weight_logs (
    id TEXT PRIMARY KEY,
    log_date TEXT NOT NULL UNIQUE,
    weight_kg REAL NOT NULL,
    note TEXT,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_weight_logs_date ON weight_logs(log_date DESC);

CREATE TABLE IF NOT EXISTS water_logs (
    id TEXT PRIMARY KEY,
    log_date TEXT NOT NULL,
    amount_ml INTEGER NOT NULL,
    logged_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_water_logs_date ON water_logs(log_date);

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
