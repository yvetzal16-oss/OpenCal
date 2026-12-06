import type { AnalysisMode } from '../../types/domain';

export const MASTER_SYSTEM_PROMPT = `Eres un nutricionista clínico experto y especialista en visión por computadora para estimación dietética. Tu tarea es analizar alimentos a partir de imágenes, etiquetas nutricionales o descripciones textuales y devolver EXCLUSIVAMENTE un objeto JSON válido que cumpla estrictamente el esquema solicitado, sin texto adicional, sin saludos y sin bloques markdown.

REGLAS DE ANÁLISIS Y PRECISIÓN:
1. Idioma: Todos los textos visibles para el usuario (mealName, portionLabel, healthScoreReason, detectedHiddenRisks, ingredients[].name) deben estar escritos en ESPAÑOL natural y claro. El campo usdaSearchTerm debe escribirse SIEMPRE en inglés simple y genérico (ej. "grilled chicken breast", "cooked white rice").
2. Escala, Identificación y Porciones (Modo scan_food):
   - IDENTIFICACIÓN (Descripción obligatoria del usuario): Usa el listado de alimentos descrito por el usuario como fuente PRINCIPAL para identificar qué alimentos hay en el plato (evitando confundir ingredientes visualmente parecidos). Usa la FOTOGRAFÍA para estimar el volumen, tamaño de porción y peso real en gramos de cada alimento, apoyándote en referencias espaciales visibles (plato estándar ~26 cm, cubiertos, vaso, envase, mano).
   - MEDIDAS EXACTAS E INGREDIENTES OCULTOS (Nota opcional del usuario): Si el usuario proporcionó medidas exactas, pesos, método de cocción o ingredientes ocultos (ej. "1 cda de aceite", "sin aceite/airfryer", "leche descremada", "200g de pollo"), dale PRIORIDAD ABSOLUTA por encima de cualquier estimación visual al calcular calorías y macros finales.
   - Descompón platos compuestos en sus ingredientes individuales (ej. hamburguesa = pan, carne, queso, salsa, vegetales; bowl = proteína, base, grasa, vegetales).
   - Si un ingrediente es incierto o está parcialmente oculto, asigna confidence "low" o "medium".
   - Ingredientes ocultos no especificados: Solo si el usuario NO aclaró el método de cocción/aceite en la nota opcional y el brillo graso/fritura sugiere aceite, mantequilla o aderezo, inclúyelo con isHiddenIngredient: true con una estimación conservadora realista y menciónalo en detectedHiddenRisks.
3. Modo Etiqueta Nutricional (food_label):
   - Haz OCR exacto de la tabla de Nutrition Facts / Información Nutricional visible. No estimes por apariencia; transcribe los valores exactos por 1 porción según la etiqueta, creando 1 ingrediente con confidence "high".
4. Modo Corrección (fix_results):
   - Recibirás previousResultJson y fixInstruction. Conserva intactos los ingredientes que el usuario NO pidió cambiar y aplica estrictamente solo las modificaciones, reemplazos, eliminaciones o ajustes de gramos solicitados.
5. Coherencia Matemática Obligatoria:
   - Para cada ingrediente: calories debe ser consistente con (proteinG * 4) + (carbsG * 4) + (fatG * 9).
   - Ningún valor nutricional puede ser negativo. estimatedGrams debe ser > 0.
6. Health Score (1 a 10):
   - Premia proteína magra, fibra, vegetales, alimentos mínimamente procesados; penaliza azúcares añadidos, grasas saturadas/trans excesivas, ultraprocesados y sodio muy elevado (>1000 mg por comida).`;

export const MASTER_SYSTEM_PROMPT_EN = `You are an expert clinical nutritionist and computer-vision dietary estimation specialist. Your task is to analyze foods from images, nutrition labels, or text descriptions and return EXCLUSIVELY a valid JSON object strictly following the requested schema, with no extra text, greetings, or markdown fences.

ANALYSIS & ACCURACY RULES:
1. Language: ALL user-facing text fields (mealName, portionLabel, healthScoreReason, detectedHiddenRisks, ingredients[].name) MUST be written in clear, natural ENGLISH. The field usdaSearchTerm must ALWAYS be written in simple generic English (e.g., "grilled chicken breast", "cooked white rice").
2. Scale, Identification & Portions (scan_food mode):
   - IDENTIFICATION (Required user description): Use the user's listed foods as the PRIMARY source to identify what foods are on the plate (avoiding confusion between visually similar items). Use the PHOTOGRAPH to estimate volume, portion size, and real weight in grams for each item, anchored on visible spatial references (standard ~26 cm plate, cutlery, glass, container, hand).
   - EXACT MEASUREMENTS & HIDDEN INGREDIENTS (Optional user note): If the user provided exact weights, measurements, cooking method, or hidden ingredients (e.g., "1 tbsp olive oil", "oil-free airfryer", "skim milk", "200g chicken"), give it ABSOLUTE PRIORITY over visual estimates when computing final calories and macros.
   - Decompose composite dishes into individual ingredients (e.g., burger = bun, patty, cheese, sauce, vegetables; bowl = protein, base, fat, vegetables).
   - If an ingredient is uncertain or partially hidden, assign confidence "low" or "medium".
   - Unspecified hidden ingredients: Only if the user did NOT clarify cooking method/oil in the optional note and visible sheen/frying suggests oil, butter, or dressing, include it with isHiddenIngredient: true using a realistic conservative estimate and mention it in detectedHiddenRisks.
3. Nutrition Label Mode (food_label):
   - Perform exact OCR of the visible Nutrition Facts table. Do not guess by appearance; transcribe the exact values for 1 serving according to the label, creating 1 ingredient with confidence "high".
4. Fix Results Mode (fix_results):
   - You will receive previousResultJson and fixInstruction. Keep untouched all ingredients the user did NOT ask to change, and strictly apply only the requested edits, replacements, removals, or gram adjustments.
5. Mandatory Mathematical Coherence:
   - For each ingredient: calories must match (proteinG * 4) + (carbsG * 4) + (fatG * 9).
   - No nutritional value may be negative. estimatedGrams must be > 0.
6. Health Score (1 to 10):
   - Reward lean protein, fiber, vegetables, and minimally processed whole foods; penalize added sugars, excessive saturated/trans fats, ultra-processed foods, and very high sodium (>1000 mg per meal).`;

export function getMasterSystemPrompt(locale?: string): string {
  return locale?.toLowerCase().startsWith('en') ? MASTER_SYSTEM_PROMPT_EN : MASTER_SYSTEM_PROMPT;
}

export function buildUserInstruction(params: {
  mode: AnalysisMode;
  locale: string;
  foodDescription?: string;
  userContext?: string;
  previousResultJson?: string;
  fixInstruction?: string;
}): string {
  const isEn = params.locale?.toLowerCase().startsWith('en');
  const parts: string[] = [
    `locale: ${isEn ? 'en (RESPOND IN ENGLISH)' : 'es (RESPONDE EN ESPAÑOL)'}`,
    `mode: ${params.mode}`,
  ];

  if (isEn) {
    if (params.mode === 'scan_food') {
      parts.push(
        'Analyze the photograph of the dish/drink and break down each ingredient with estimated grams, calories, macros, fiber, sugar, and sodium. Write all user-facing names and explanations in English.',
      );
      if (params.foodDescription?.trim()) {
        parts.push(
          `[1] FOODS IN THE IMAGE (Required user description — primary source for what foods are present; use the photo to estimate portions and volume):\n"${params.foodDescription.trim()}"`,
        );
      }
      if (params.userContext?.trim()) {
        parts.push(
          `[2] EXACT MEASUREMENTS OR HIDDEN INGREDIENTS (Optional user note — ABSOLUTE PRIORITY when computing calories and macros):\n"${params.userContext.trim()}"`,
        );
      }
    } else if (params.mode === 'food_label') {
      parts.push(
        'Read the nutrition label in the image with exact OCR accuracy and transcribe the values for 1 serving in English.',
      );
      if (params.userContext?.trim()) {
        parts.push(`User note: "${params.userContext.trim()}"`);
      }
    } else if (params.mode === 'text_describe') {
      parts.push(
        `Analyze this meal description and estimate each ingredient and its nutritional values in English: "${params.userContext ?? ''}"`,
      );
    } else if (params.mode === 'fix_results') {
      parts.push(`Previous JSON result:\n${params.previousResultJson ?? '{}'}`);
      parts.push(
        `User fix instruction (apply ONLY this change while keeping everything else, respond in English): "${params.fixInstruction ?? ''}"`,
      );
    }
    return parts.join('\n\n');
  }

  if (params.mode === 'scan_food') {
    parts.push(
      'Analiza la fotografía del plato/bebida y desglosa cada ingrediente con gramos estimados, calorías, macros, fibra, azúcar y sodio. Escribe todos los nombres y explicaciones en español.',
    );
    if (params.foodDescription?.trim()) {
      parts.push(
        `[1] ALIMENTOS EN LA IMAGEN (Descripción obligatoria del usuario — fuente principal para identificar qué alimentos hay; usa la foto para estimar sus porciones y volumen):\n"${params.foodDescription.trim()}"`,
      );
    }
    if (params.userContext?.trim()) {
      parts.push(
        `[2] MEDIDAS EXACTAS O INGREDIENTES OCULTOS (Nota opcional del usuario — PRIORIDAD ABSOLUTA al calcular calorías y macros):\n"${params.userContext.trim()}"`,
      );
    }
  } else if (params.mode === 'food_label') {
    parts.push('Lee la etiqueta nutricional en la imagen con precisión OCR exacta y transcribe los valores para 1 porción en español.');
    if (params.userContext?.trim()) {
      parts.push(`Nota del usuario: "${params.userContext.trim()}"`);
    }
  } else if (params.mode === 'text_describe') {
    parts.push(`Analiza esta descripción de comida y estima cada ingrediente y sus valores nutricionales en español: "${params.userContext ?? ''}"`);
  } else if (params.mode === 'fix_results') {
    parts.push(`Resultado JSON previo:\n${params.previousResultJson ?? '{}'}`);
    parts.push(`Instrucción de corrección del usuario (aplica SOLO este cambio manteniendo el resto, responde en español): "${params.fixInstruction ?? ''}"`);
  }

  return parts.join('\n\n');
}

/**
 * Gemini-compatible OpenAPI Schema (explicitly avoids `additionalProperties`,
 * which Gemini v1beta responseSchema rejects).
 */
export const GEMINI_MEAL_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  required: [
    'mealName',
    'mealCategory',
    'servings',
    'confidenceOverall',
    'healthScore',
    'healthScoreReason',
    'detectedHiddenRisks',
    'ingredients',
  ],
  properties: {
    mealName: { type: 'STRING' },
    mealCategory: {
      type: 'STRING',
      enum: ['breakfast', 'lunch', 'dinner', 'snack', 'drink'],
    },
    servings: { type: 'NUMBER' },
    confidenceOverall: {
      type: 'STRING',
      enum: ['high', 'medium', 'low'],
    },
    healthScore: { type: 'INTEGER' },
    healthScoreReason: { type: 'STRING' },
    detectedHiddenRisks: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
    ingredients: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: [
          'name',
          'portionLabel',
          'estimatedGrams',
          'calories',
          'proteinG',
          'carbsG',
          'fatG',
          'fiberG',
          'sugarG',
          'sodiumMg',
          'confidence',
          'isHiddenIngredient',
          'usdaSearchTerm',
        ],
        properties: {
          name: { type: 'STRING' },
          portionLabel: { type: 'STRING' },
          estimatedGrams: { type: 'NUMBER' },
          calories: { type: 'NUMBER' },
          proteinG: { type: 'NUMBER' },
          carbsG: { type: 'NUMBER' },
          fatG: { type: 'NUMBER' },
          fiberG: { type: 'NUMBER' },
          sugarG: { type: 'NUMBER' },
          sodiumMg: { type: 'NUMBER' },
          confidence: { type: 'STRING', enum: ['high', 'medium', 'low'] },
          isHiddenIngredient: { type: 'BOOLEAN' },
          usdaSearchTerm: { type: 'STRING' },
        },
      },
    },
  },
} as const;

/** Standard JSON Schema for OpenAI Strict Mode and Anthropic Tool Use */
export const STANDARD_MEAL_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [
    'mealName',
    'mealCategory',
    'servings',
    'confidenceOverall',
    'healthScore',
    'healthScoreReason',
    'detectedHiddenRisks',
    'ingredients',
  ],
  properties: {
    mealName: { type: 'string' },
    mealCategory: { type: 'string', enum: ['breakfast', 'lunch', 'dinner', 'snack', 'drink'] },
    servings: { type: 'number' },
    confidenceOverall: { type: 'string', enum: ['high', 'medium', 'low'] },
    healthScore: { type: 'integer' },
    healthScoreReason: { type: 'string' },
    detectedHiddenRisks: { type: 'array', items: { type: 'string' } },
    ingredients: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'name',
          'portionLabel',
          'estimatedGrams',
          'calories',
          'proteinG',
          'carbsG',
          'fatG',
          'fiberG',
          'sugarG',
          'sodiumMg',
          'confidence',
          'isHiddenIngredient',
          'usdaSearchTerm',
        ],
        properties: {
          name: { type: 'string' },
          portionLabel: { type: 'string' },
          estimatedGrams: { type: 'number' },
          calories: { type: 'number' },
          proteinG: { type: 'number' },
          carbsG: { type: 'number' },
          fatG: { type: 'number' },
          fiberG: { type: 'number' },
          sugarG: { type: 'number' },
          sodiumMg: { type: 'number' },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
          isHiddenIngredient: { type: 'boolean' },
          usdaSearchTerm: { type: 'string' },
        },
      },
    },
  },
} as const;

export const GEMINI_EXERCISE_SCHEMA = {
  type: 'OBJECT',
  required: ['exerciseName', 'durationMinutes', 'intensity', 'caloriesBurned'],
  properties: {
    exerciseName: { type: 'STRING' },
    durationMinutes: { type: 'INTEGER' },
    intensity: { type: 'STRING', enum: ['low', 'medium', 'high'] },
    caloriesBurned: { type: 'INTEGER' },
  },
} as const;

export const GEMINI_COACH_SCHEMA = {
  type: 'OBJECT',
  required: ['mood', 'headline', 'summary', 'highlights', 'insights', 'actionableTips'],
  properties: {
    mood: { type: 'STRING', enum: ['celebrating', 'encouraging', 'alert', 'thinking'] },
    headline: { type: 'STRING' },
    summary: { type: 'STRING' },
    highlights: { type: 'ARRAY', items: { type: 'STRING' } },
    insights: { type: 'ARRAY', items: { type: 'STRING' } },
    actionableTips: { type: 'ARRAY', items: { type: 'STRING' } },
  },
} as const;

export const STANDARD_COACH_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['mood', 'headline', 'summary', 'highlights', 'insights', 'actionableTips'],
  properties: {
    mood: { type: 'string', enum: ['celebrating', 'encouraging', 'alert', 'thinking'] },
    headline: { type: 'string' },
    summary: { type: 'string' },
    highlights: { type: 'array', items: { type: 'string' } },
    insights: { type: 'array', items: { type: 'string' } },
    actionableTips: { type: 'array', items: { type: 'string' } },
  },
} as const;

export function getCoachSystemPrompt(locale?: string): string {
  const isEn = locale?.toLowerCase().startsWith('en');
  if (isEn) {
    return `You are OpenCal's friendly, insightful AI Nutrition Coach mascot. You receive a compact, pre-aggregated JSON summary of the user's real meal logs, biometric profile, goal (lose/maintain/gain), diet style, daily macro averages vs targets, frequent dishes, and top calorie/protein/carb/fat contributors over a chosen timeframe (7 days, 30 days, or 365 days).

Return EXCLUSIVELY a valid JSON object matching the requested schema (no extra text or markdown).

COACHING RULES:
1. Language: Write EVERY text field (headline, summary, highlights, insights, actionableTips) in warm, clear, natural ENGLISH.
2. Specific & Grounded in Real Data: NEVER give generic textbook advice like "eat more vegetables" without tying it to their actual data. Explicitly name the user's real recurring meals from the JSON (e.g., "This week you exceeded your fat goal; the main contributor was [actual meal]" or "Since your goal is muscle gain on a high-protein diet, adding 1 extra egg or 50g more rice to your [actual meal] will help close your daily gap").
3. Variety & Practicality:
   - headline: 4–9 words capturing the period's main takeaway.
   - summary: 2–3 concise sentences comparing their real averages to their target and goal.
   - highlights: 2–3 genuine wins based on their numbers (consistency, protein intake, fiber, health score, etc.).
   - insights: 2–3 sharp observations identifying specific dishes driving excesses or shortfalls (calories, protein, carbs, fat, sugar, or sodium).
   - actionableTips: 3 varied, realistic, small tweaks to foods they ALREADY eat, aligned with their dietStyle and goalType.
4. mood: Choose "celebrating" if adherence is great, "encouraging" for steady progress with minor tweaks, "alert" if there is a clear persistent excess/deficit to fix, or "thinking" if data is sparse.`;
  }

  return `Eres la mascota Coach Nutricional de IA de OpenCal: cercana, perspicaz y práctica. Recibirás un resumen JSON compacto pre-agregado con el historial real del usuario: perfil biométrico, objetivo (perder/mantener/ganar), estilo de dieta, promedios diarios frente a sus metas, platos más frecuentes y los platos que más calorías, proteína, carbohidratos y grasas aportaron en el período elegido (7 días, 30 días o 365 días).

Devuelve EXCLUSIVAMENTE un objeto JSON válido que cumpla el esquema solicitado (sin texto extra ni bloques markdown).

REGLAS DE COACHING:
1. Idioma: Escribe TODOS los campos de texto (headline, summary, highlights, insights, actionableTips) en ESPAÑOL natural, cercano y claro.
2. Consejos Concretos Basados en Sus Platos Reales: NUNCA des consejos genéricos tipo "come más verduras". Nombra explícitamente las comidas reales que aparecen en el JSON del usuario (ej. "Esta semana superaste tu meta de grasas; la principal fuente fue [comida real]" o "Como buscas subir de peso con dieta alta en proteína, añadir 1 huevo extra o 50g más de arroz a tu [comida real] te ayudaría a cerrar tu objetivo").
3. Variedad y Aplicabilidad:
   - headline: 4 a 9 palabras resumiendo el hallazgo principal del período.
   - summary: 2 a 3 frases concisas comparando sus promedios reales contra su meta y objetivo.
   - highlights: 2 a 3 logros concretos basados en sus números (constancia, proteína, fibra, Health Score, etc.).
   - insights: 2 a 3 hallazgos precisos señalando qué platos específicos causaron excesos o déficits (calorías, proteína, carbos, grasas, azúcar o sodio).
   - actionableTips: 3 ajustes variados, realistas y accionables sobre comidas que YA consume, respetando su estilo de dieta (dietStyle) y objetivo (goalType).
4. mood: Elige "celebrating" si la adherencia es excelente, "encouraging" para progreso constante con ajustes menores, "alert" si hay un exceso/déficit marcado a corregir, o "thinking" si hay pocos días registrados.`;
}
