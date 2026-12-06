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

type OpenAIFamilyProvider = 'openai' | 'openrouter' | 'groq' | 'openai_compatible';

const DEFAULT_BASE_URLS: Record<OpenAIFamilyProvider, string> = {
  openai: 'https://api.openai.com/v1',
  openrouter: 'https://openrouter.ai/api/v1',
  groq: 'https://api.groq.com/openai/v1',
  openai_compatible: 'http://localhost:11434/v1',
};

function extractOpenAIErrorDetail(bodyText: string): string {
  try {
    const parsed = JSON.parse(bodyText);
    const msg =
      parsed?.error?.message ||
      parsed?.error?.metadata?.raw ||
      parsed?.message ||
      bodyText;
    const code = parsed?.error?.code ? ` [${parsed.error.code}]` : '';
    return `${msg}${code}`;
  } catch {
    return bodyText.slice(0, 320);
  }
}

const isUiEn = () => typeof document !== 'undefined' && document.documentElement.lang === 'en';

function formatOpenAIFamilyError(
  provider: OpenAIFamilyProvider,
  status: number,
  bodyText: string,
  modelName?: string,
): string {
  const detail = extractOpenAIErrorDetail(bodyText);
  const en = isUiEn();
  if (status === 401 || status === 403) {
    return en
      ? `HTTP ${status} (Invalid API Key or missing permissions on ${provider}) — Server: ${detail}`
      : `HTTP ${status} (API Key inválida o sin permisos en ${provider}) — Servidor: ${detail}`;
  }
  if (status === 404) {
    return en
      ? `HTTP ${status} (Model "${modelName ?? ''}" or endpoint not found) — Check model ID in Settings. Server: ${detail}`
      : `HTTP ${status} (Modelo "${modelName ?? ''}" o endpoint no encontrado) — Revisa el modelo en Ajustes. Servidor: ${detail}`;
  }
  if (status === 429) {
    return en
      ? `HTTP ${status} (Rate limit / quota exceeded on ${provider}) — Server: ${detail}`
      : `HTTP ${status} (Límite de tasa / cuota agotada en ${provider}) — Servidor: ${detail}`;
  }
  return en
    ? `HTTP ${status} (${provider}) — Server: ${detail}`
    : `HTTP ${status} (${provider}) — Servidor: ${detail}`;
}

export class OpenAIAdapter implements AIProviderAdapter {
  readonly providerId: OpenAIFamilyProvider;

  constructor(providerId: OpenAIFamilyProvider = 'openai') {
    this.providerId = providerId;
  }

  private getBaseUrl(config: ApiSettings): string {
    return (config.baseUrl?.trim() || DEFAULT_BASE_URLS[this.providerId]).replace(/\/+$/, '');
  }

  private getChatEndpoint(config: ApiSettings): string {
    return `${this.getBaseUrl(config)}/chat/completions`;
  }

  private getHeaders(apiKey: string): Record<string, string> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (apiKey.trim()) {
      headers.Authorization = `Bearer ${apiKey.trim()}`;
    }
    if (this.providerId === 'openrouter') {
      headers['HTTP-Referer'] = window.location.origin || 'http://localhost:1420';
      headers['X-Title'] = 'OpenCal';
    }
    return headers;
  }

  async listModels(config: ApiSettings, apiKey: string): Promise<DiscoveredModel[]> {
    const base = this.getBaseUrl(config);

    if (this.providerId === 'openai_compatible' && /11434|ollama/i.test(base)) {
      const origin = base.replace(/\/v1\/?$/, '');
      try {
        const res = await platformBridge.httpFetch(`${origin}/api/tags`);
        if (res.ok) {
          const data = await res.json();
          const models: Array<{ name: string }> = Array.isArray(data?.models) ? data.models : [];
          return models
            .filter((m) => !isNonFoodModel(m.name))
            .map((m) => {
              const hasVision =
                /vl|vision|gemma3|gemma-3|gemma4|llama4|llava|minicpm|pixtral|qwen2\.5vl|qwen3/i.test(
                  m.name,
                );
              return {
                id: m.name,
                label: `${m.name} (Local)`,
                isFree: true,
                supportsVision: hasVision,
                recommended: hasVision,
              };
            });
        }
      } catch {
        // Fall through to /models endpoint
      }
    }

    if (this.providerId === 'openrouter') {
      const res = await platformBridge.httpFetch(`${base}/models`, {
        headers: apiKey.trim() ? this.getHeaders(apiKey) : undefined,
      });
      if (!res.ok) {
        throw new Error(formatOpenAIFamilyError(this.providerId, res.status, await res.text()));
      }
      const data = await res.json();
      const raw: Array<{
        id: string;
        name?: string;
        pricing?: { prompt?: string | number; completion?: string | number };
        architecture?: { input_modalities?: string[]; modality?: string };
      }> = Array.isArray(data?.data) ? data.data : [];

      const en = isUiEn();
      const freeVision = raw
        .filter((m) => {
          if (isNonFoodModel(m.id, m.name)) return false;
          const isFree =
            m.id.endsWith(':free') ||
            m.id === 'openrouter/free' ||
            (Number(m.pricing?.prompt) === 0 && Number(m.pricing?.completion) === 0);
          const modalities = m.architecture?.input_modalities ?? [];
          const hasImage =
            m.id === 'openrouter/free' ||
            modalities.includes('image') ||
            /image/i.test(m.architecture?.modality ?? '');
          return isFree && hasImage;
        })
        .map((m) => ({
          id: m.id,
          label: `${m.name ?? m.id} ${en ? '[FREE]' : '[GRATIS]'}`,
          isFree: true,
          supportsVision: true,
          recommended:
            m.id === 'openrouter/free' ||
            /gemma-4|nemotron-3\.5|qwen.*vl/i.test(m.id),
        }));

      const hasAutoFree = freeVision.some((m) => m.id === 'openrouter/free');
      if (!hasAutoFree) {
        freeVision.unshift({
          id: 'openrouter/free',
          label: en
            ? 'OpenRouter Free Auto-Router (openrouter/free) [FREE]'
            : 'OpenRouter Auto-Router Gratis (openrouter/free) [GRATIS]',
          isFree: true,
          supportsVision: true,
          recommended: true,
        });
      }
      freeVision.sort(
        (a, b) =>
          (b.id === 'openrouter/free' ? 10 : Number(b.recommended)) -
            (a.id === 'openrouter/free' ? 10 : Number(a.recommended)) ||
          a.id.localeCompare(b.id),
      );
      return freeVision;
    }

    if ((this.providerId === 'openai' || this.providerId === 'groq') && !apiKey.trim()) {
      throw new Error(
        isUiEn()
          ? `Enter your ${this.providerId} API Key to list available models.`
          : `Ingresa tu API Key de ${this.providerId} para listar los modelos disponibles.`,
      );
    }

    const res = await platformBridge.httpFetch(`${base}/models`, { headers: this.getHeaders(apiKey) });
    if (!res.ok) {
      throw new Error(formatOpenAIFamilyError(this.providerId, res.status, await res.text()));
    }

    const data = await res.json();
    const raw: Array<{ id: string; name?: string }> = Array.isArray(data?.data) ? data.data : [];

    const filtered = raw
      .filter((m) => {
        const id = m.id;
        if (isNonFoodModel(id, m.name) || /guard/i.test(id)) {
          return false;
        }
        if (this.providerId === 'openai') {
          return /^(gpt-|o[1-9]|chatgpt)/i.test(id);
        }
        return true;
      })
      .map((m) => {
        const supportsVision =
          this.providerId === 'openai' ||
          /vision|vl|llama-4|scout|maverick|gemma3|gemma-3|gemma4|llava|pixtral/i.test(m.id);
        const recommended =
          this.providerId === 'groq'
            ? /llama-4-(scout|maverick)/i.test(m.id)
            : this.providerId === 'openai'
              ? /gpt-6(-luna|\.1-terra|\.2-sol)/i.test(m.id)
              : supportsVision;
        return {
          id: m.id,
          label: m.id,
          isFree: this.providerId === 'groq' || this.providerId === 'openai_compatible',
          supportsVision,
          recommended,
        };
      });

    filtered.sort(
      (a, b) =>
        Number(b.recommended) - Number(a.recommended) ||
        Number(b.supportsVision) - Number(a.supportsVision) ||
        a.id.localeCompare(b.id),
    );
    return filtered;
  }

  async testConnection(
    config: ApiSettings,
    apiKey: string,
  ): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
    const start = performance.now();
    if (this.providerId !== 'openai_compatible' && !apiKey.trim()) {
      return {
        ok: false,
        latencyMs: 0,
        error: isUiEn()
          ? `Enter your ${this.providerId} API Key.`
          : `Ingresa tu API Key de ${this.providerId}.`,
      };
    }

    try {
      const res = await platformBridge.httpFetch(this.getChatEndpoint(config), {
        method: 'POST',
        headers: this.getHeaders(apiKey),
        body: JSON.stringify({
          model: config.modelName,
          messages: [{ role: 'user', content: 'Reply with OK only.' }],
          max_tokens: 12,
        }),
      });
      const latencyMs = Math.round(performance.now() - start);
      if (!res.ok) {
        return {
          ok: false,
          latencyMs,
          error: formatOpenAIFamilyError(this.providerId, res.status, await res.text(), config.modelName),
        };
      }
      return { ok: true, latencyMs };
    } catch (err) {
      const en = isUiEn();
      const localHint =
        this.providerId === 'openai_compatible'
          ? en
            ? ' (make sure Ollama/LM Studio is running and allows CORS)'
            : ' (verifica que Ollama/LM Studio esté encendido y permita CORS)'
          : '';
      return {
        ok: false,
        latencyMs: Math.round(performance.now() - start),
        error:
          err instanceof Error
            ? `${en ? 'Network error' : 'Error de red'}: ${err.message}${localHint}`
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
    if (this.providerId !== 'openai_compatible' && !apiKey.trim()) {
      throw new Error(
        isEn
          ? `Configure your ${config.displayName} API Key in Settings.`
          : `Configura tu API Key de ${config.displayName} en Ajustes.`,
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

    const userContent: Array<Record<string, unknown>> = [{ type: 'text', text: userText }];
    if (req.imageBase64) {
      userContent.push({
        type: 'image_url',
        image_url: {
          url: `data:${req.imageMimeType ?? 'image/jpeg'};base64,${req.imageBase64}`,
        },
      });
    }

    const makeBody = (includeResponseFormat: boolean): Record<string, unknown> => {
      const body: Record<string, unknown> = {
        model: config.modelName,
        temperature: 0.2,
        messages: [
          { role: 'system', content: getMasterSystemPrompt(req.locale) },
          { role: 'user', content: userContent },
        ],
      };

      if (includeResponseFormat) {
        if (this.providerId === 'openai') {
          body.response_format = {
            type: 'json_schema',
            json_schema: {
              name: 'meal_analysis',
              strict: true,
              schema: STANDARD_MEAL_JSON_SCHEMA,
            },
          };
        } else if (this.providerId === 'groq' || this.providerId === 'openai_compatible') {
          body.response_format = { type: 'json_object' };
        }
      }
      return body;
    };

    // OpenRouter free models vary in response_format support; omit it there and retry
    // without it on HTTP 400 for Groq/Ollama.
    const useFmt = this.providerId !== 'openrouter';
    let res = await platformBridge.httpFetch(this.getChatEndpoint(config), {
      method: 'POST',
      headers: this.getHeaders(apiKey),
      body: JSON.stringify(makeBody(useFmt)),
      signal: req.signal,
    });

    if (!res.ok && res.status === 400 && useFmt && this.providerId !== 'openai') {
      res = await platformBridge.httpFetch(this.getChatEndpoint(config), {
        method: 'POST',
        headers: this.getHeaders(apiKey),
        body: JSON.stringify(makeBody(false)),
        signal: req.signal,
      });
    }

    if (!res.ok) {
      throw new Error(
        formatOpenAIFamilyError(this.providerId, res.status, await res.text(), config.modelName),
      );
    }

    const data = await res.json();
    const rawText = data?.choices?.[0]?.message?.content;
    if (!rawText) {
      throw new Error(
        isEn ? 'The model returned an empty response.' : 'El modelo devolvió una respuesta vacía.',
      );
    }

    return mealAnalysisResponseSchema.parse(parseRawJsonObject(rawText));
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
    if (this.providerId !== 'openai_compatible' && !apiKey.trim()) {
      throw new Error(
        isEn
          ? `Configure your ${config.displayName} API Key in Settings.`
          : `Configura tu API Key de ${config.displayName} en Ajustes.`,
      );
    }

    const promptText = isEn
      ? `Calculate calories burned for a ${userWeightKg} kg person doing: "${description}". Return ONLY a valid JSON object (no markdown) with: {"exerciseName": string (in English), "durationMinutes": number, "intensity": "low"|"medium"|"high", "caloriesBurned": number}.`
      : `Calcula calorías quemadas para una persona de ${userWeightKg} kg haciendo: "${description}". Devuelve SOLO un objeto JSON válido (sin markdown) con: {"exerciseName": string (en español), "durationMinutes": number, "intensity": "low"|"medium"|"high", "caloriesBurned": number}.`;

    const res = await platformBridge.httpFetch(this.getChatEndpoint(config), {
      method: 'POST',
      headers: this.getHeaders(apiKey),
      body: JSON.stringify({
        model: config.modelName,
        temperature: 0.1,
        messages: [
          {
            role: 'user',
            content: promptText,
          },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(
        formatOpenAIFamilyError(this.providerId, res.status, await res.text(), config.modelName),
      );
    }
    const data = await res.json();
    const rawText = data?.choices?.[0]?.message?.content ?? '';
    return exerciseEstimateSchema.parse(parseRawJsonObject(rawText));
  }

  async generateCoachAdvice(
    summaryJson: string,
    locale: string,
    config: ApiSettings,
    apiKey: string,
  ): Promise<ValidatedCoachAdvice> {
    const isEn = locale.toLowerCase().startsWith('en');
    if (this.providerId !== 'openai_compatible' && !apiKey.trim()) {
      throw new Error(
        isEn
          ? `Configure your ${config.displayName} API Key in Settings.`
          : `Configura tu API Key de ${config.displayName} en Ajustes.`,
      );
    }

    const userPrompt = isEn
      ? `Here is the user's pre-aggregated nutrition summary JSON. Return ONLY valid JSON with keys {"mood": "celebrating"|"encouraging"|"alert"|"thinking", "headline": string, "summary": string, "highlights": string[], "insights": string[], "actionableTips": string[]} in English:\n\n${summaryJson}`
      : `Aquí tienes el resumen nutricional pre-agregado del usuario en JSON. Devuelve SOLO JSON válido con las claves {"mood": "celebrating"|"encouraging"|"alert"|"thinking", "headline": string, "summary": string, "highlights": string[], "insights": string[], "actionableTips": string[]} en español:\n\n${summaryJson}`;

    const makeBody = (includeResponseFormat: boolean): Record<string, unknown> => {
      const body: Record<string, unknown> = {
        model: config.modelName,
        temperature: 0.45,
        messages: [
          { role: 'system', content: getCoachSystemPrompt(locale) },
          { role: 'user', content: userPrompt },
        ],
      };
      if (includeResponseFormat) {
        if (this.providerId === 'openai') {
          body.response_format = {
            type: 'json_schema',
            json_schema: {
              name: 'coach_advice',
              strict: true,
              schema: STANDARD_COACH_JSON_SCHEMA,
            },
          };
        } else if (this.providerId === 'groq' || this.providerId === 'openai_compatible') {
          body.response_format = { type: 'json_object' };
        }
      }
      return body;
    };

    const useFmt = this.providerId !== 'openrouter';
    let res = await platformBridge.httpFetch(this.getChatEndpoint(config), {
      method: 'POST',
      headers: this.getHeaders(apiKey),
      body: JSON.stringify(makeBody(useFmt)),
    });

    if (!res.ok && res.status === 400 && useFmt && this.providerId !== 'openai') {
      res = await platformBridge.httpFetch(this.getChatEndpoint(config), {
        method: 'POST',
        headers: this.getHeaders(apiKey),
        body: JSON.stringify(makeBody(false)),
      });
    }

    if (!res.ok) {
      throw new Error(
        formatOpenAIFamilyError(this.providerId, res.status, await res.text(), config.modelName),
      );
    }

    const data = await res.json();
    const rawText = data?.choices?.[0]?.message?.content;
    if (!rawText) {
      throw new Error(
        isEn ? 'The model returned an empty response.' : 'El modelo devolvió una respuesta vacía.',
      );
    }
    return coachAdviceSchema.parse(parseRawJsonObject(rawText));
  }
}
