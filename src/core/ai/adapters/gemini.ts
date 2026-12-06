import {
  GEMINI_FALLBACK_MODEL,
  isNonFoodModel,
  type AIProviderAdapter,
  type DiscoveredModel,
  type MealAnalysisRequest,
  type ModelFallbackInfo,
} from '../index';
import type { ApiSettings } from '../../../types/domain';
import { platformBridge } from '../../platform/webLocalStorage';
import {
  buildUserInstruction,
  GEMINI_COACH_SCHEMA,
  GEMINI_EXERCISE_SCHEMA,
  GEMINI_MEAL_RESPONSE_SCHEMA,
  getCoachSystemPrompt,
  getMasterSystemPrompt,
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

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';

function extractServerMessage(bodyText: string): string {
  try {
    const parsed = JSON.parse(bodyText);
    const msg = parsed?.error?.message || parsed?.message || bodyText;
    const statusText = parsed?.error?.status ? ` (${parsed.error.status})` : '';
    return `${msg}${statusText}`;
  } catch {
    return bodyText.slice(0, 320);
  }
}

const isUiEn = () => typeof document !== 'undefined' && document.documentElement.lang === 'en';

function formatGeminiError(status: number, bodyText: string, modelName?: string): string {
  const detail = extractServerMessage(bodyText);
  const en = isUiEn();
  if (status === 400 && /api key|key_invalid/i.test(detail)) {
    return en
      ? `HTTP ${status} (Invalid API Key) — Server: ${detail}`
      : `HTTP ${status} (API Key inválida) — Servidor: ${detail}`;
  }
  if (status === 401 || status === 403) {
    return en
      ? `HTTP ${status} (Access denied / API Key) — Server: ${detail}`
      : `HTTP ${status} (Acceso denegado / API Key) — Servidor: ${detail}`;
  }
  if (status === 404) {
    return en
      ? `HTTP ${status} (Model "${modelName ?? ''}" not found) — Check the model ID in Settings. Server: ${detail}`
      : `HTTP ${status} (Modelo "${modelName ?? ''}" no encontrado) — Revisa el ID en Ajustes. Servidor: ${detail}`;
  }
  if (status === 429) {
    return en
      ? `HTTP ${status} (Quota / Rate limit exceeded) — Server: ${detail}`
      : `HTTP ${status} (Cuota/Límite excedido) — Servidor: ${detail}`;
  }
  return en ? `HTTP ${status} — Server: ${detail}` : `HTTP ${status} — Servidor: ${detail}`;
}

export class GeminiAdapter implements AIProviderAdapter {
  readonly providerId = 'gemini' as const;

  async listModels(_config: ApiSettings, apiKey: string): Promise<DiscoveredModel[]> {
    if (!apiKey.trim()) {
      throw new Error(
        isUiEn()
          ? 'Enter your Google AI Studio API Key to fetch available models.'
          : 'Ingresa tu API Key de Google AI Studio para consultar los modelos disponibles.',
      );
    }

    const url = `${GEMINI_BASE}/models?key=${encodeURIComponent(apiKey.trim())}&pageSize=100`;
    const res = await platformBridge.httpFetch(url);
    if (!res.ok) {
      throw new Error(formatGeminiError(res.status, await res.text()));
    }

    const data = await res.json();
    const rawModels: Array<{
      name?: string;
      displayName?: string;
      description?: string;
      supportedGenerationMethods?: string[];
    }> = Array.isArray(data?.models) ? data.models : [];

    const candidates = rawModels.filter((m) => {
      const id = (m.name ?? '').replace(/^models\//, '');
      const displayName = m.displayName ?? '';
      const methods = m.supportedGenerationMethods ?? [];
      if (!methods.includes('generateContent')) return false;
      if (isNonFoodModel(id, displayName)) return false;
      if (/vision-001/i.test(id)) return false;
      return /^gemini/i.test(id) || /^gemma/i.test(id);
    });

    // Hide deprecated 1.x/2.x series when 3.x+ models are available.
    const hasGemini3OrNewer = candidates.some((m) => {
      const id = (m.name ?? '').replace(/^models\//, '');
      return /^gemini-[3-9]/i.test(id);
    });

    const filtered = candidates
      .filter((m) => {
        if (!hasGemini3OrNewer) return true;
        const id = (m.name ?? '').replace(/^models\//, '');
        return !/^gemini-(1\.0|1\.5|2\.0|2\.5|pro-vision)/i.test(id);
      })
      .map((m) => {
        const id = (m.name ?? '').replace(/^models\//, '');
        const isRecommended =
          /^gemini-3(\.\d+)?-flash(-lite)?$/i.test(id) ||
          /^gemini-3\.(5|8|1)-flash/i.test(id);
        return {
          id,
          label: m.displayName ? `${m.displayName} (${id})` : id,
          isFree: true,
          supportsVision: !/gemma-2/i.test(id),
          recommended: isRecommended,
        };
      });

    filtered.sort((a, b) => {
      const score = (item: DiscoveredModel) => {
        let s = item.recommended ? 100 : 0;
        if (/gemini-3\.5-flash-lite/i.test(item.id)) s += 50;
        if (/gemini-3\.8-flash/i.test(item.id)) s += 40;
        if (/flash/i.test(item.id)) s += 20;
        if (/lite/i.test(item.id)) s += 5;
        if (/exp|preview|neon/i.test(item.id)) s -= 10;
        return s;
      };
      return score(b) - score(a) || a.id.localeCompare(b.id);
    });

    return filtered;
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
        error: isUiEn()
          ? 'Enter your Google AI Studio API Key.'
          : 'Ingresa tu API Key de Google AI Studio.',
      };
    }

    const url = `${GEMINI_BASE}/models/${encodeURIComponent(config.modelName)}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
    try {
      const res = await platformBridge.httpFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: 'Reply with OK only.' }] }],
          generationConfig: { maxOutputTokens: 8, temperature: 0 },
        }),
      });
      const latencyMs = Math.round(performance.now() - start);
      if (!res.ok) {
        return {
          ok: false,
          latencyMs,
          error: formatGeminiError(res.status, await res.text(), config.modelName),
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
              ? 'Network error connecting to Gemini.'
              : 'Error de red al conectar con Gemini.',
      };
    }
  }

  async analyzeMeal(
    req: MealAnalysisRequest,
    config: ApiSettings,
    apiKey: string,
  ): Promise<ValidatedMealAnalysis> {
    const en = req.locale.toLowerCase().startsWith('en');
    if (!apiKey.trim()) {
      throw new Error(
        en
          ? 'Configure your free Gemini API Key in Settings to analyze with AI.'
          : 'Configura tu API Key gratuita de Gemini en Ajustes para analizar con IA.',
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

    const parts: Array<Record<string, unknown>> = [{ text: userText }];
    if (req.imageBase64) {
      parts.push({
        inlineData: {
          mimeType: req.imageMimeType ?? 'image/jpeg',
          data: req.imageBase64,
        },
      });
    }

    const payload = JSON.stringify({
      systemInstruction: {
        parts: [{ text: getMasterSystemPrompt(req.locale) }],
      },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: GEMINI_MEAL_RESPONSE_SCHEMA,
      },
    });

    const postGenerate = (modelName: string) => {
      const url = `${GEMINI_BASE}/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
      return platformBridge.httpFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        signal: req.signal,
      });
    };

    let activeModel = config.modelName;
    let fallbackFromModel: string | null = null;
    let res = await postGenerate(activeModel);

    if (!res.ok && res.status === 429 && activeModel !== GEMINI_FALLBACK_MODEL) {
      req.onStatusChange?.('retrying');
      const retryRes = await postGenerate(GEMINI_FALLBACK_MODEL);
      if (retryRes.ok) {
        fallbackFromModel = activeModel;
        activeModel = GEMINI_FALLBACK_MODEL;
        res = retryRes;
      } else {
        throw new Error(formatGeminiError(retryRes.status, await retryRes.text(), GEMINI_FALLBACK_MODEL));
      }
    }

    if (!res.ok) {
      throw new Error(formatGeminiError(res.status, await res.text(), activeModel));
    }

    const data = await res.json();
    const rawText: string | undefined = data?.candidates?.[0]?.content?.parts
      ?.map((p: { text?: string }) => p.text ?? '')
      .join('');

    if (!rawText) {
      const blockReason = data?.promptFeedback?.blockReason;
      throw new Error(
        blockReason
          ? en
            ? `Gemini blocked the request (${blockReason}). Try another photo or description.`
            : `Gemini bloqueó la solicitud (${blockReason}). Intenta otra foto o descripción.`
          : en
            ? 'Gemini returned an empty response. Please try again.'
            : 'Gemini devolvió una respuesta vacía. Intenta nuevamente.',
      );
    }

    const parsed = parseRawJsonObject(rawText);
    const validated = mealAnalysisResponseSchema.parse(parsed);

    if (fallbackFromModel) {
      req.onModelFallback?.({ fromModel: fallbackFromModel, toModel: activeModel });
    }

    return validated;
  }

  async estimateExercise(
    description: string,
    userWeightKg: number,
    config: ApiSettings,
    apiKey: string,
    onModelFallback?: (info: ModelFallbackInfo) => void,
    locale: string = 'es',
  ): Promise<ValidatedExerciseEstimate> {
    const isEn = locale.toLowerCase().startsWith('en');
    if (!apiKey.trim()) {
      throw new Error(
        isEn
          ? 'Configure your Gemini API Key in Settings to estimate workouts from text.'
          : 'Configura tu API Key de Gemini para estimar ejercicios por texto.',
      );
    }

    const promptText = isEn
      ? `You are an exercise physiologist. Calculate realistic calories burned for a ${userWeightKg} kg person describing this workout: "${description}". Return strict JSON with exerciseName (in English), durationMinutes, intensity (low|medium|high), and caloriesBurned.`
      : `Eres un fisiólogo del ejercicio. Calcula las calorías quemadas de forma realista para una persona de ${userWeightKg} kg que describe este entrenamiento: "${description}". Devuelve JSON estricto con exerciseName (en español), durationMinutes, intensity (low|medium|high) y caloriesBurned.`;

    const payload = JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: promptText,
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: GEMINI_EXERCISE_SCHEMA,
      },
    });

    const postGenerate = (modelName: string) => {
      const url = `${GEMINI_BASE}/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
      return platformBridge.httpFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      });
    };

    let activeModel = config.modelName;
    let fallbackFromModel: string | null = null;
    let res = await postGenerate(activeModel);

    if (!res.ok && res.status === 429 && activeModel !== GEMINI_FALLBACK_MODEL) {
      const retryRes = await postGenerate(GEMINI_FALLBACK_MODEL);
      if (retryRes.ok) {
        fallbackFromModel = activeModel;
        activeModel = GEMINI_FALLBACK_MODEL;
        res = retryRes;
      } else {
        throw new Error(formatGeminiError(retryRes.status, await retryRes.text(), GEMINI_FALLBACK_MODEL));
      }
    }

    if (!res.ok) {
      throw new Error(formatGeminiError(res.status, await res.text(), activeModel));
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    const validated = exerciseEstimateSchema.parse(parseRawJsonObject(rawText));

    if (fallbackFromModel) {
      onModelFallback?.({ fromModel: fallbackFromModel, toModel: activeModel });
    }

    return validated;
  }

  async generateCoachAdvice(
    summaryJson: string,
    locale: string,
    config: ApiSettings,
    apiKey: string,
    onModelFallback?: (info: ModelFallbackInfo) => void,
  ): Promise<ValidatedCoachAdvice> {
    const isEn = locale.toLowerCase().startsWith('en');
    if (!apiKey.trim()) {
      throw new Error(
        isEn
          ? 'Configure your free Gemini API Key in Settings to get personalized AI advice.'
          : 'Configura tu API Key gratuita de Gemini en Ajustes para recibir consejos personalizados con IA.',
      );
    }

    const payload = JSON.stringify({
      systemInstruction: {
        parts: [{ text: getCoachSystemPrompt(locale) }],
      },
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: isEn
                ? `Here is the user's pre-aggregated nutrition summary JSON. Analyze it and return personalized coaching JSON in English:\n\n${summaryJson}`
                : `Aquí tienes el resumen nutricional pre-agregado del usuario en JSON. Analízalo y devuelve el JSON de consejos personalizados en español:\n\n${summaryJson}`,
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.45,
        responseMimeType: 'application/json',
        responseSchema: GEMINI_COACH_SCHEMA,
      },
    });

    const postGenerate = (modelName: string) => {
      const url = `${GEMINI_BASE}/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
      return platformBridge.httpFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      });
    };

    let activeModel = config.modelName;
    let fallbackFromModel: string | null = null;
    let res = await postGenerate(activeModel);

    if (!res.ok && res.status === 429 && activeModel !== GEMINI_FALLBACK_MODEL) {
      const retryRes = await postGenerate(GEMINI_FALLBACK_MODEL);
      if (retryRes.ok) {
        fallbackFromModel = activeModel;
        activeModel = GEMINI_FALLBACK_MODEL;
        res = retryRes;
      } else {
        throw new Error(
          formatGeminiError(retryRes.status, await retryRes.text(), GEMINI_FALLBACK_MODEL),
        );
      }
    }

    if (!res.ok) {
      throw new Error(formatGeminiError(res.status, await res.text(), activeModel));
    }

    const data = await res.json();
    const rawText: string | undefined = data?.candidates?.[0]?.content?.parts
      ?.map((p: { text?: string }) => p.text ?? '')
      .join('');
    if (!rawText) {
      throw new Error(
        isEn
          ? 'Gemini returned an empty response. Please try again.'
          : 'Gemini devolvió una respuesta vacía. Intenta nuevamente.',
      );
    }

    const validated = coachAdviceSchema.parse(parseRawJsonObject(rawText));
    if (fallbackFromModel) {
      onModelFallback?.({ fromModel: fallbackFromModel, toModel: activeModel });
    }
    return validated;
  }
}
