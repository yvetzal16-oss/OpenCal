import {
  isNonFoodModel,
  type AIProviderAdapter,
  type DiscoveredModel,
  type MealAnalysisRequest,
} from '../index';
import type { ApiSettings } from '../../../types/domain';
import { platformBridge } from '../../platform/webLocalStorage';
import {
  buildUserInstruction,
  getCoachSystemPrompt,
  getMasterSystemPrompt,
  STANDARD_COACH_JSON_SCHEMA,
  STANDARD_MEAL_JSON_SCHEMA,
} from '../prompt';
import {
  coachAdviceSchema,
  exerciseEstimateSchema,
  mealAnalysisResponseSchema,
  parseRawJsonObject,
  type ValidatedCoachAdvice,
  type ValidatedExerciseEstimate,
  type ValidatedMealAnalysis,
} from '../schema';

const ANTHROPIC_BASE = 'https://api.anthropic.com/v1';

const isUiEn = () => typeof document !== 'undefined' && document.documentElement.lang === 'en';

function formatAnthropicError(status: number, bodyText: string, modelName?: string): string {
  let detail = bodyText.slice(0, 320);
  try {
    const parsed = JSON.parse(bodyText);
    detail = parsed?.error?.message || detail;
  } catch {
    // keep raw text
  }
  const en = isUiEn();
  if (status === 401 || status === 403) {
    return en
      ? `HTTP ${status} (Invalid Anthropic API Key) — Server: ${detail}`
      : `HTTP ${status} (API Key de Anthropic inválida) — Servidor: ${detail}`;
  }
  if (status === 404) {
    return en
      ? `HTTP ${status} (Model "${modelName ?? ''}" not found) — Check model ID in Settings. Server: ${detail}`
      : `HTTP ${status} (Modelo "${modelName ?? ''}" no encontrado) — Revisa el ID en Ajustes. Servidor: ${detail}`;
  }
  if (status === 429) {
    return en
      ? `HTTP ${status} (Quota / Rate limit exceeded on Anthropic) — Server: ${detail}`
      : `HTTP ${status} (Cuota/Límite excedido en Anthropic) — Servidor: ${detail}`;
  }
  return en
    ? `HTTP ${status} (Anthropic) — Server: ${detail}`
    : `HTTP ${status} (Anthropic) — Servidor: ${detail}`;
}

export class AnthropicAdapter implements AIProviderAdapter {
  readonly providerId = 'anthropic' as const;

  private headers(apiKey: string): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'x-api-key': apiKey.trim(),
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    };
  }

  async listModels(_config: ApiSettings, apiKey: string): Promise<DiscoveredModel[]> {
    if (!apiKey.trim()) {
      throw new Error(
        isUiEn()
          ? 'Enter your Anthropic API Key to fetch available models.'
          : 'Ingresa tu API Key de Anthropic para consultar los modelos disponibles.',
      );
    }
    const res = await platformBridge.httpFetch(`${ANTHROPIC_BASE}/models?limit=50`, {
      headers: this.headers(apiKey),
    });
    if (!res.ok) {
      throw new Error(formatAnthropicError(res.status, await res.text()));
    }
    const data = await res.json();
    const raw: Array<{ id: string; display_name?: string }> = Array.isArray(data?.data)
      ? data.data
      : [];
    return raw
      .filter((m) => !isNonFoodModel(m.id, m.display_name))
      .map((m) => ({
        id: m.id,
        label: m.display_name ? `${m.display_name} (${m.id})` : m.id,
        isFree: false,
        supportsVision: true,
        recommended: /haiku-5|sonnet-5/i.test(m.id),
      }));
  }

  async testConnection(
    config: ApiSettings,
    apiKey: string,
  ): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
    const start = performance.now();
    if (!apiKey.trim()) {
      return {
        ok: false,
        latencyMs: 0,
        error: isUiEn() ? 'Enter your Anthropic API Key.' : 'Ingresa tu API Key de Anthropic.',
      };
    }
    try {
      const res = await platformBridge.httpFetch(`${ANTHROPIC_BASE}/messages`, {
        method: 'POST',
        headers: this.headers(apiKey),
        body: JSON.stringify({
          model: config.modelName,
          max_tokens: 16,
          messages: [{ role: 'user', content: 'Reply with OK only.' }],
        }),
      });
      const latencyMs = Math.round(performance.now() - start);
      if (!res.ok) {
        return {
          ok: false,
          latencyMs,
          error: formatAnthropicError(res.status, await res.text(), config.modelName),
        };
      }
      return { ok: true, latencyMs };
    } catch (err) {
      const en = isUiEn();
      return {
        ok: false,
        latencyMs: Math.round(performance.now() - start),
        error:
          err instanceof Error
            ? `${en ? 'Network error' : 'Error de red'}: ${err.message}`
            : en
              ? 'Network error.'
              : 'Error de red.',
      };
    }
  }

  async analyzeMeal(
    req: MealAnalysisRequest,
    config: ApiSettings,
    apiKey: string,
  ): Promise<ValidatedMealAnalysis> {
    const isEn = req.locale.toLowerCase().startsWith('en');
    if (!apiKey.trim()) {
      throw new Error(
        isEn
          ? 'Configure your Anthropic API Key in Settings.'
          : 'Configura tu API Key de Anthropic en Ajustes.',
      );
    }

    const userText = buildUserInstruction({
      mode: req.mode,
      locale: req.locale,
      foodDescription: req.foodDescription,
      userContext: req.userContext,
      previousResultJson: req.previousResultJson,
      fixInstruction: req.fixInstruction,
    });

    const content: Array<Record<string, unknown>> = [];
    if (req.imageBase64) {
      content.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: req.imageMimeType ?? 'image/jpeg',
          data: req.imageBase64,
        },
      });
    }
    content.push({ type: 'text', text: userText });

    const res = await platformBridge.httpFetch(`${ANTHROPIC_BASE}/messages`, {
      method: 'POST',
      headers: this.headers(apiKey),
      signal: req.signal,
      body: JSON.stringify({
        model: config.modelName,
        max_tokens: 2048,
        temperature: 0.2,
        system: getMasterSystemPrompt(req.locale),
        tools: [
          {
            name: 'record_meal_analysis',
            description: 'Records the structured nutritional analysis of the meal.',
            input_schema: STANDARD_MEAL_JSON_SCHEMA,
          },
        ],
        tool_choice: { type: 'tool', name: 'record_meal_analysis' },
        messages: [{ role: 'user', content }],
      }),
    });

    if (!res.ok) {
      throw new Error(formatAnthropicError(res.status, await res.text(), config.modelName));
    }

    const data = await res.json();
    const toolBlock = data?.content?.find((b: { type: string }) => b.type === 'tool_use');
    if (toolBlock?.input) {
      return mealAnalysisResponseSchema.parse(toolBlock.input);
    }

    const textBlock = data?.content?.find((b: { type: string }) => b.type === 'text');
    if (textBlock?.text) {
      return mealAnalysisResponseSchema.parse(parseRawJsonObject(textBlock.text));
    }

    throw new Error(
      isEn
        ? 'Claude did not return structured meal data.'
        : 'Claude no devolvió datos estructurados.',
    );
  }

  async estimateExercise(
    description: string,
    userWeightKg: number,
    config: ApiSettings,
    apiKey: string,
    _onModelFallback?: unknown,
    locale: string = 'es',
  ): Promise<ValidatedExerciseEstimate> {
    const isEn = locale.toLowerCase().startsWith('en');
    if (!apiKey.trim()) {
      throw new Error(
        isEn
          ? 'Configure your Anthropic API Key in Settings.'
          : 'Configura tu API Key de Anthropic en Ajustes.',
      );
    }
    const promptText = isEn
      ? `Calculate calories burned for a ${userWeightKg} kg person doing: "${description}". Return ONLY JSON: {"exerciseName": string (in English), "durationMinutes": number, "intensity": "low"|"medium"|"high", "caloriesBurned": number}.`
      : `Calcula calorías quemadas para una persona de ${userWeightKg} kg haciendo: "${description}". Devuelve SOLO JSON: {"exerciseName": string (en español), "durationMinutes": number, "intensity": "low"|"medium"|"high", "caloriesBurned": number}.`;
    const res = await platformBridge.httpFetch(`${ANTHROPIC_BASE}/messages`, {
      method: 'POST',
      headers: this.headers(apiKey),
      body: JSON.stringify({
        model: config.modelName,
        max_tokens: 512,
        messages: [
          {
            role: 'user',
            content: promptText,
          },
        ],
      }),
    });
    if (!res.ok) {
      throw new Error(formatAnthropicError(res.status, await res.text(), config.modelName));
    }
    const data = await res.json();
    const text = data?.content?.[0]?.text ?? '';
    return exerciseEstimateSchema.parse(parseRawJsonObject(text));
  }

  async generateCoachAdvice(
    summaryJson: string,
    locale: string,
    config: ApiSettings,
    apiKey: string,
  ): Promise<ValidatedCoachAdvice> {
    const isEn = locale.toLowerCase().startsWith('en');
    if (!apiKey.trim()) {
      throw new Error(
        isEn
          ? 'Configure your Anthropic API Key in Settings.'
          : 'Configura tu API Key de Anthropic en Ajustes.',
      );
    }

    const res = await platformBridge.httpFetch(`${ANTHROPIC_BASE}/messages`, {
      method: 'POST',
      headers: this.headers(apiKey),
      body: JSON.stringify({
        model: config.modelName,
        max_tokens: 1536,
        temperature: 0.45,
        system: getCoachSystemPrompt(locale),
        tools: [
          {
            name: 'deliver_coach_advice',
            description: 'Delivers structured personalized nutrition coaching advice.',
            input_schema: STANDARD_COACH_JSON_SCHEMA,
          },
        ],
        tool_choice: { type: 'tool', name: 'deliver_coach_advice' },
        messages: [
          {
            role: 'user',
            content: isEn
              ? `Analyze this pre-aggregated nutrition summary and deliver personalized coaching in English:\n\n${summaryJson}`
              : `Analiza este resumen nutricional pre-agregado y entrega consejos personalizados en español:\n\n${summaryJson}`,
          },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(formatAnthropicError(res.status, await res.text(), config.modelName));
    }

    const data = await res.json();
    const toolBlock = data?.content?.find((b: { type: string }) => b.type === 'tool_use');
    if (toolBlock?.input) {
      return coachAdviceSchema.parse(toolBlock.input);
    }
    const textBlock = data?.content?.find((b: { type: string }) => b.type === 'text');
    if (textBlock?.text) {
      return coachAdviceSchema.parse(parseRawJsonObject(textBlock.text));
    }
    throw new Error(
      isEn
        ? 'Claude did not return structured coaching data.'
        : 'Claude no devolvió datos estructurados.',
    );
  }
}
