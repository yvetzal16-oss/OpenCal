import { z } from 'zod';
import type { MealItem } from '../../types/domain';

export const ingredientEstimateSchema = z.object({
  name: z.string().min(1),
  portionLabel: z.string().default('1 porción'),
  estimatedGrams: z.coerce.number().min(0).default(100),
  calories: z.coerce.number().min(0).default(0),
  proteinG: z.coerce.number().min(0).default(0),
  carbsG: z.coerce.number().min(0).default(0),
  fatG: z.coerce.number().min(0).default(0),
  fiberG: z.coerce.number().min(0).default(0),
  sugarG: z.coerce.number().min(0).default(0),
  sodiumMg: z.coerce.number().min(0).default(0),
  confidence: z.enum(['high', 'medium', 'low']).default('medium'),
  isHiddenIngredient: z.boolean().default(false),
  usdaSearchTerm: z.string().optional().default(''),
});

export const mealAnalysisResponseSchema = z.object({
  mealName: z.string().min(1),
  mealCategory: z.enum(['breakfast', 'lunch', 'dinner', 'snack', 'drink']).default('lunch'),
  servings: z.coerce.number().positive().default(1),
  confidenceOverall: z.enum(['high', 'medium', 'low']).default('medium'),
  healthScore: z.coerce.number().min(1).max(10).transform((n) => Math.round(n)).default(7),
  healthScoreReason: z.string().default('Comida analizada correctamente.'),
  detectedHiddenRisks: z.array(z.string()).default([]),
  ingredients: z.array(ingredientEstimateSchema).min(1),
});

export type ValidatedMealAnalysis = z.infer<typeof mealAnalysisResponseSchema>;

export const exerciseEstimateSchema = z.object({
  exerciseName: z.string().min(1),
  durationMinutes: z.coerce.number().min(1).default(30),
  intensity: z.enum(['low', 'medium', 'high']).default('medium'),
  caloriesBurned: z.coerce.number().min(1).default(150),
});

export type ValidatedExerciseEstimate = z.infer<typeof exerciseEstimateSchema>;

export const coachAdviceSchema = z.object({
  mood: z.enum(['celebrating', 'encouraging', 'alert', 'thinking']).default('encouraging'),
  headline: z.string().min(1),
  summary: z.string().min(1),
  highlights: z.array(z.string()).default([]),
  insights: z.array(z.string()).default([]),
  actionableTips: z.array(z.string()).min(1),
});

export type ValidatedCoachAdvice = z.infer<typeof coachAdviceSchema>;

/** Extracts a JSON object from LLM output that may include markdown fences or surrounding text. */
export function parseRawJsonObject(rawText: string): unknown {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('La respuesta del modelo no contiene un objeto JSON válido.');
  }
}

export function normalizeIngredients(
  rawIngredients: ValidatedMealAnalysis['ingredients'],
): MealItem[] {
  return rawIngredients.map((ing) => {
    const grams = Math.max(1, Math.round(ing.estimatedGrams || 100));
    const macroKcal = ing.proteinG * 4 + ing.carbsG * 4 + ing.fatG * 9;
    // Fall back to Atwater macro calories (4/4/9) if the model returned 0 kcal.
    const calories = ing.calories > 0 ? Math.round(ing.calories) : Math.round(macroKcal);

    const scale = 100 / grams;
    return {
      id: crypto.randomUUID(),
      name: ing.name.trim(),
      portionLabel: ing.portionLabel.trim() || `${grams}g`,
      grams,
      calories,
      proteinG: Number(ing.proteinG.toFixed(1)),
      carbsG: Number(ing.carbsG.toFixed(1)),
      fatG: Number(ing.fatG.toFixed(1)),
      fiberG: Number(ing.fiberG.toFixed(1)),
      sugarG: Number(ing.sugarG.toFixed(1)),
      sodiumMg: Math.round(ing.sodiumMg),
      kcalPer100g: Number((calories * scale).toFixed(2)),
      proteinPer100g: Number((ing.proteinG * scale).toFixed(2)),
      carbsPer100g: Number((ing.carbsG * scale).toFixed(2)),
      fatPer100g: Number((ing.fatG * scale).toFixed(2)),
      fiberPer100g: Number((ing.fiberG * scale).toFixed(2)),
      sugarPer100g: Number((ing.sugarG * scale).toFixed(2)),
      sodiumPer100g: Number((ing.sodiumMg * scale).toFixed(2)),
      confidence: ing.confidence,
      isHiddenIngredient: ing.isHiddenIngredient,
      usdaSearchTerm: ing.usdaSearchTerm,
    };
  });
}
