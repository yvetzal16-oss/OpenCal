import type { AIProviderId, AnalysisMode, ApiSettings } from '../../types/domain';
import type {
  ValidatedCoachAdvice,
  ValidatedExerciseEstimate,
  ValidatedMealAnalysis,
} from './schema';
import { GeminiAdapter } from './adapters/gemini';
import { OpenAIAdapter } from './adapters/openai';
import { AnthropicAdapter } from './adapters/anthropic';

export interface ModelFallbackInfo {
  fromModel: string;
  toModel: string;
}

export interface MealAnalysisRequest {
  mode: AnalysisMode;
  imageBase64?: string;
  imageMimeType?: 'image/jpeg' | 'image/webp' | 'image/png';
  foodDescription?: string; // Required in scan_food mode: foods present in the photo
  userContext?: string; // Optional in scan_food mode: exact measurements or hidden ingredients
  previousResultJson?: string;
  fixInstruction?: string;
  locale: string;
  signal?: AbortSignal;
  onStatusChange?: (stage: 'retrying') => void;
  onModelFallback?: (info: ModelFallbackInfo) => void;
}

export interface DiscoveredModel {
  id: string;
  label: string;
  isFree: boolean;
  supportsVision: boolean;
  recommended?: boolean;
}

export interface CuratedModelOption {
  id: string;
  label: string;
  description: string;
  descriptionEn: string;
}

export const GEMINI_FALLBACK_MODEL = 'gemini-3.5-flash-lite';

/** Excludes media-generation, audio, embedding, and experimental models from full API catalogs. */
export const NON_FOOD_MODEL_EXCLUDE_REGEX =
  /image|imagen|banana|nano|veo|lyria|tts|audio|speech|embedding|aqa|robotics|computer-use|learnlm|preview-image|whisper|dall-e|moderation|realtime|transcribe|playai|live|deep-research/i;

export function isNonFoodModel(id: string, displayName?: string): boolean {
  return (
    NON_FOOD_MODEL_EXCLUDE_REGEX.test(id) ||
    (Boolean(displayName) && NON_FOOD_MODEL_EXCLUDE_REGEX.test(displayName!))
  );
}

export function formatShortModelName(modelId: string): string {
  if (/^gemini-3\.8-flash$/i.test(modelId)) return '3.8 Flash';
  if (/^gemini-3\.5-flash-lite$/i.test(modelId)) return '3.5 Flash-Lite';
  if (/^gemini-3\.1-flash-lite$/i.test(modelId)) return '3.1 Flash-Lite';
  return modelId.replace(/^gemini-/i, 'Gemini ');
}

export function isQuotaErrorMessage(msg?: string | null): boolean {
  if (!msg) return false;
  return /\b429\b|RESOURCE_EXHAUSTED|quota|rate.?limit|cuota|límite/i.test(msg);
}

export interface AIProviderAdapter {
  readonly providerId: AIProviderId;
  listModels(config: ApiSettings, apiKey: string): Promise<DiscoveredModel[]>;
  testConnection(
    config: ApiSettings,
    apiKey: string,
  ): Promise<{ ok: boolean; latencyMs: number; error?: string }>;
  analyzeMeal(
    req: MealAnalysisRequest,
    config: ApiSettings,
    apiKey: string,
  ): Promise<ValidatedMealAnalysis>;
  estimateExercise(
    description: string,
    userWeightKg: number,
    config: ApiSettings,
    apiKey: string,
    onModelFallback?: (info: ModelFallbackInfo) => void,
    locale?: string,
  ): Promise<ValidatedExerciseEstimate>;
  generateCoachAdvice(
    summaryJson: string,
    locale: string,
    config: ApiSettings,
    apiKey: string,
    onModelFallback?: (info: ModelFallbackInfo) => void,
  ): Promise<ValidatedCoachAdvice>;
}

const adapters: Record<AIProviderId, AIProviderAdapter> = {
  gemini: new GeminiAdapter(),
  openrouter: new OpenAIAdapter('openrouter'),
  groq: new OpenAIAdapter('groq'),
  openai_compatible: new OpenAIAdapter('openai_compatible'),
  openai: new OpenAIAdapter('openai'),
  anthropic: new AnthropicAdapter(),
};

export function getAIAdapter(provider: AIProviderId): AIProviderAdapter {
  return adapters[provider];
}

export interface ProviderPreset {
  provider: AIProviderId;
  label: string;
  tier: 'free' | 'paid';
  tierBadge: string;
  tierBadgeEn: string;
  subtitle: string;
  subtitleEn: string;
  defaultModel: string;
  quotaFallbackModel: string;
  curatedModels: CuratedModelOption[];
  suggestedModels: string[];
  defaultBaseUrl?: string;
  keyUrl: string;
  keyHint: string;
  keyHintEn: string;
  requiresKey: boolean;
}

export const PROVIDER_PRESETS: Record<AIProviderId, ProviderPreset> = {
  gemini: {
    provider: 'gemini',
    label: 'Google Gemini',
    tier: 'free',
    tierBadge: 'GRATIS · Recomendado',
    tierBadgeEn: 'FREE · Recommended',
    subtitle: 'Capa gratuita en Google AI Studio con visión nativa y respaldo automático',
    subtitleEn: 'Free tier on Google AI Studio with native vision & automatic fallback',
    defaultModel: 'gemini-3.8-flash',
    quotaFallbackModel: GEMINI_FALLBACK_MODEL,
    curatedModels: [
      {
        id: 'gemini-3.8-flash',
        label: 'gemini-3.8-flash',
        description: 'Recomendado · Mejor precisión',
        descriptionEn: 'Recommended · Best accuracy',
      },
      {
        id: 'gemini-3.5-flash-lite',
        label: 'gemini-3.5-flash-lite',
        description: 'Más rápido · Mayor cuota gratis',
        descriptionEn: 'Faster · Higher free quota',
      },
    ],
    suggestedModels: ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
    keyUrl: 'https://aistudio.google.com/apikey',
    keyHint: 'AIzaSy...',
    keyHintEn: 'AIzaSy...',
    requiresKey: true,
  },
  openrouter: {
    provider: 'openrouter',
    label: 'OpenRouter (free)',
    tier: 'free',
    tierBadge: 'GRATIS · Modelos gratuitos',
    tierBadgeEn: 'FREE · Free models',
    subtitle: 'Acceso gratuito a múltiples modelos de visión con una sola clave',
    subtitleEn: 'Free access to multiple vision models with a single key',
    defaultModel: 'openrouter/free',
    quotaFallbackModel: 'openrouter/free',
    curatedModels: [
      {
        id: 'openrouter/free',
        label: 'openrouter/free',
        description: 'Recomendado · Auto-router gratis',
        descriptionEn: 'Recommended · Free auto-router',
      },
      {
        id: 'google/gemma-4-31b-it:free',
        label: 'google/gemma-4-31b-it:free',
        description: 'Alta precisión visual (gratis)',
        descriptionEn: 'High visual accuracy (free)',
      },
      {
        id: 'nvidia/nemotron-3.5-super-vl:free',
        label: 'nvidia/nemotron-3.5-super-vl:free',
        description: 'Visión gratuita',
        descriptionEn: 'Free vision model',
      },
    ],
    suggestedModels: [
      'openrouter/free',
      'google/gemma-4-31b-it:free',
      'nvidia/nemotron-3.5-super-vl:free',
    ],
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    keyUrl: 'https://openrouter.ai/keys',
    keyHint: 'sk-or-v1-...',
    keyHintEn: 'sk-or-v1-...',
    requiresKey: true,
  },
  groq: {
    provider: 'groq',
    label: 'Groq (Llama 4 Vision)',
    tier: 'free',
    tierBadge: 'GRATIS · Ultra-rápido',
    tierBadgeEn: 'FREE · Ultra-fast',
    subtitle: 'Capa gratuita sin tarjeta con Llama 4 Scout/Maverick',
    subtitleEn: 'No-card free tier with Llama 4 Scout/Maverick',
    defaultModel: 'meta-llama/llama-4-scout-17b-16e-instruct',
    quotaFallbackModel: 'meta-llama/llama-4-scout-17b-16e-instruct',
    curatedModels: [
      {
        id: 'meta-llama/llama-4-scout-17b-16e-instruct',
        label: 'Llama 4 Scout 17B',
        description: 'Recomendado · Ultra-rápido',
        descriptionEn: 'Recommended · Ultra-fast',
      },
      {
        id: 'meta-llama/llama-4-maverick-17b-128e-instruct',
        label: 'Llama 4 Maverick 17B',
        description: 'Mayor precisión visual',
        descriptionEn: 'Higher visual accuracy',
      },
    ],
    suggestedModels: [
      'meta-llama/llama-4-scout-17b-16e-instruct',
      'meta-llama/llama-4-maverick-17b-128e-instruct',
    ],
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    keyUrl: 'https://console.groq.com/keys',
    keyHint: 'gsk_...',
    keyHintEn: 'gsk_...',
    requiresKey: true,
  },
  openai_compatible: {
    provider: 'openai_compatible',
    label: 'Ollama / Local',
    tier: 'free',
    tierBadge: 'GRATIS · Offline $0',
    tierBadgeEn: 'FREE · Offline $0',
    subtitle: 'Modelos locales en tu PC (Ollama, LM Studio o custom)',
    subtitleEn: 'Local models on your PC (Ollama, LM Studio, or custom)',
    defaultModel: 'qwen2.5vl:7b',
    quotaFallbackModel: 'qwen2.5vl:7b',
    curatedModels: [
      {
        id: 'qwen2.5vl:7b',
        label: 'qwen2.5vl:7b',
        description: 'Recomendado · Mejor visión local',
        descriptionEn: 'Recommended · Best local vision',
      },
      {
        id: 'llama3.2-vision',
        label: 'llama3.2-vision',
        description: 'Alternativa equilibrada local',
        descriptionEn: 'Balanced local alternative',
      },
      {
        id: 'gemma3:12b',
        label: 'gemma3:12b',
        description: 'Alta calidad local',
        descriptionEn: 'High local quality',
      },
    ],
    suggestedModels: ['qwen2.5vl:7b', 'llama3.2-vision', 'gemma3:12b'],
    defaultBaseUrl: 'http://localhost:11434/v1',
    keyUrl: 'https://ollama.com',
    keyHint: 'Opcional para Ollama local',
    keyHintEn: 'Optional for local Ollama',
    requiresKey: false,
  },
  openai: {
    provider: 'openai',
    label: 'OpenAI (ChatGPT)',
    tier: 'paid',
    tierBadge: 'DE PAGO · Por uso',
    tierBadgeEn: 'PAID · Pay-as-you-go',
    subtitle: 'Requiere saldo/tarjeta en OpenAI Platform',
    subtitleEn: 'Requires credits/card on OpenAI Platform',
    defaultModel: 'gpt-6-luna',
    quotaFallbackModel: 'gpt-6-luna',
    curatedModels: [
      {
        id: 'gpt-6-luna',
        label: 'gpt-6-luna',
        description: 'Recomendado · Rápido y económico',
        descriptionEn: 'Recommended · Fast & economical',
      },
      {
        id: 'gpt-6.1-terra',
        label: 'gpt-6.1-terra',
        description: 'Optimizado para visión',
        descriptionEn: 'Vision-optimized',
      },
      {
        id: 'gpt-6.2-sol',
        label: 'gpt-6.2-sol',
        description: 'Balanceado · Máxima precisión',
        descriptionEn: 'Balanced · Maximum accuracy',
      },
    ],
    suggestedModels: ['gpt-6-luna', 'gpt-6.1-terra', 'gpt-6.2-sol'],
    defaultBaseUrl: 'https://api.openai.com/v1',
    keyUrl: 'https://platform.openai.com/api-keys',
    keyHint: 'sk-...',
    keyHintEn: 'sk-...',
    requiresKey: true,
  },
  anthropic: {
    provider: 'anthropic',
    label: 'Anthropic (Claude)',
    tier: 'paid',
    tierBadge: 'DE PAGO · Por uso',
    tierBadgeEn: 'PAID · Pay-as-you-go',
    subtitle: 'Requiere saldo/tarjeta en Anthropic Console',
    subtitleEn: 'Requires credits/card on Anthropic Console',
    defaultModel: 'claude-haiku-5-5',
    quotaFallbackModel: 'claude-haiku-5-5',
    curatedModels: [
      {
        id: 'claude-haiku-5-5',
        label: 'claude-haiku-5-5',
        description: 'Recomendado · Rápido y económico',
        descriptionEn: 'Recommended · Fast & economical',
      },
      {
        id: 'claude-sonnet-5-5',
        label: 'claude-sonnet-5-5',
        description: 'Balanceado · Visión',
        descriptionEn: 'Balanced · Vision',
      },
      {
        id: 'claude-opus-5-5',
        label: 'claude-opus-5-5',
        description: 'Máxima capacidad',
        descriptionEn: 'Maximum capability',
      },
    ],
    suggestedModels: ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5'],
    keyUrl: 'https://console.anthropic.com/settings/keys',
    keyHint: 'sk-ant-...',
    keyHintEn: 'sk-ant-...',
    requiresKey: true,
  },
};

export function getLocalizedProviderName(provider: AIProviderId, locale: string): string {
  const isEn = locale.toLowerCase().startsWith('en');
  switch (provider) {
    case 'gemini':
      return isEn ? 'Google Gemini (Free)' : 'Google Gemini (Gratis)';
    case 'openrouter':
      return 'OpenRouter (free)';
    case 'groq':
      return isEn ? 'Groq (Free)' : 'Groq (Gratis)';
    case 'openai_compatible':
      return 'Ollama / Local';
    case 'openai':
      return isEn ? 'OpenAI (Paid)' : 'OpenAI (De pago)';
    case 'anthropic':
      return isEn ? 'Anthropic Claude (Paid)' : 'Anthropic Claude (De pago)';
  }
}

export function createDefaultApiSettings(): ApiSettings[] {
  return [
    {
      id: 'preset-gemini',
      provider: 'gemini',
      displayName: 'Google Gemini (Gratis)',
      modelName: PROVIDER_PRESETS.gemini.defaultModel,
      secretKeyRef: 'opencal_key_gemini',
      isActive: true,
      maxImagePx: 1024,
      jpegQuality: 0.82,
    },
    {
      id: 'preset-openrouter',
      provider: 'openrouter',
      displayName: 'OpenRouter (free)',
      modelName: PROVIDER_PRESETS.openrouter.defaultModel,
      baseUrl: PROVIDER_PRESETS.openrouter.defaultBaseUrl,
      secretKeyRef: 'opencal_key_openrouter',
      isActive: false,
      maxImagePx: 1024,
      jpegQuality: 0.82,
    },
    {
      id: 'preset-groq',
      provider: 'groq',
      displayName: 'Groq (Gratis)',
      modelName: PROVIDER_PRESETS.groq.defaultModel,
      baseUrl: PROVIDER_PRESETS.groq.defaultBaseUrl,
      secretKeyRef: 'opencal_key_groq',
      isActive: false,
      maxImagePx: 1024,
      jpegQuality: 0.82,
    },
    {
      id: 'preset-local',
      provider: 'openai_compatible',
      displayName: 'Ollama / Local',
      modelName: PROVIDER_PRESETS.openai_compatible.defaultModel,
      baseUrl: PROVIDER_PRESETS.openai_compatible.defaultBaseUrl,
      secretKeyRef: 'opencal_key_compatible',
      isActive: false,
      maxImagePx: 1024,
      jpegQuality: 0.82,
    },
    {
      id: 'preset-openai',
      provider: 'openai',
      displayName: 'OpenAI (De pago)',
      modelName: PROVIDER_PRESETS.openai.defaultModel,
      baseUrl: PROVIDER_PRESETS.openai.defaultBaseUrl,
      secretKeyRef: 'opencal_key_openai',
      isActive: false,
      maxImagePx: 1024,
      jpegQuality: 0.82,
    },
    {
      id: 'preset-anthropic',
      provider: 'anthropic',
      displayName: 'Anthropic Claude (De pago)',
      modelName: PROVIDER_PRESETS.anthropic.defaultModel,
      secretKeyRef: 'opencal_key_anthropic',
      isActive: false,
      maxImagePx: 1024,
      jpegQuality: 0.82,
    },
  ];
}

/**
 * Migrates persisted ApiSettings by replacing retired model IDs and merging newly
 * added presets while preserving existing user selections and keys.
 */
export function migrateApiSettings(saved?: ApiSettings[]): ApiSettings[] {
  const defaults = createDefaultApiSettings();
  if (!saved || saved.length === 0) return defaults;

  const deprecatedReplacements: Record<string, string> = {
    'gemini-2.5-flash': PROVIDER_PRESETS.gemini.defaultModel,
    'gemini-2.5-flash-lite': PROVIDER_PRESETS.gemini.defaultModel,
    'gemini-2.0-flash': PROVIDER_PRESETS.gemini.defaultModel,
    'google/gemma-4-31b:free': 'google/gemma-4-31b-it:free',
    'gpt-4o-mini': PROVIDER_PRESETS.openai.defaultModel,
    'gpt-4o': 'gpt-6.2-sol',
    'claude-sonnet-4-20250514': 'claude-sonnet-5-5',
    'claude-3-5-haiku-20241022': 'claude-haiku-5-5',
  };

  const savedById = new Map(saved.map((s) => [s.id, s]));
  const hasAnyActive = saved.some((s) => s.isActive);

  return defaults.map((def) => {
    const existing = savedById.get(def.id);
    if (!existing) {
      return { ...def, isActive: !hasAnyActive && def.isActive };
    }
    const upgradedModel = deprecatedReplacements[existing.modelName] ?? existing.modelName;
    return {
      ...def,
      ...existing,
      displayName: def.displayName,
      modelName: upgradedModel,
    };
  });
}

/** Demo meal analysis response for testing the flow without an API key. */
export function buildDemoMealAnalysis(context?: string, locale: string = 'es'): ValidatedMealAnalysis {
  const isEn = locale.toLowerCase().startsWith('en');
  if (isEn) {
    return {
      mealName: context?.trim() ? `Demo: ${context.trim().slice(0, 42)}` : 'Chicken, Rice & Avocado Bowl (Demo)',
      mealCategory: 'lunch',
      servings: 1,
      confidenceOverall: 'high',
      healthScore: 8,
      healthScoreReason: 'Great balance of lean protein, healthy fats, and complex carbohydrates.',
      detectedHiddenRisks: ['Estimated cooking oil (1 tsp)'],
      ingredients: [
        {
          name: 'Grilled chicken breast',
          portionLabel: '1 medium fillet',
          estimatedGrams: 150,
          calories: 248,
          proteinG: 46.5,
          carbsG: 0,
          fatG: 5.4,
          fiberG: 0,
          sugarG: 0,
          sodiumMg: 210,
          confidence: 'high',
          isHiddenIngredient: false,
          usdaSearchTerm: 'grilled chicken breast',
        },
        {
          name: 'Cooked white rice',
          portionLabel: '1 cup',
          estimatedGrams: 160,
          calories: 208,
          proteinG: 4.3,
          carbsG: 45.1,
          fatG: 0.4,
          fiberG: 0.6,
          sugarG: 0.1,
          sodiumMg: 12,
          confidence: 'medium',
          isHiddenIngredient: false,
          usdaSearchTerm: 'cooked white rice',
        },
        {
          name: 'Fresh avocado',
          portionLabel: '1/2 fruit',
          estimatedGrams: 75,
          calories: 120,
          proteinG: 1.5,
          carbsG: 6.4,
          fatG: 11.0,
          fiberG: 5.0,
          sugarG: 0.5,
          sodiumMg: 5,
          confidence: 'high',
          isHiddenIngredient: false,
          usdaSearchTerm: 'raw avocado',
        },
        {
          name: 'Olive oil (cooking)',
          portionLabel: '1 teaspoon',
          estimatedGrams: 5,
          calories: 44,
          proteinG: 0,
          carbsG: 0,
          fatG: 5.0,
          fiberG: 0,
          sugarG: 0,
          sodiumMg: 0,
          confidence: 'low',
          isHiddenIngredient: true,
          usdaSearchTerm: 'olive oil',
        },
      ],
    };
  }
  return {
    mealName: context?.trim() ? `Demo: ${context.trim().slice(0, 42)}` : 'Bowl de Pollo, Arroz y Aguacate (Demo)',
    mealCategory: 'lunch',
    servings: 1,
    confidenceOverall: 'high',
    healthScore: 8,
    healthScoreReason: 'Excelente aporte de proteína magra, grasas saludables y carbohidratos complejos.',
    detectedHiddenRisks: ['Aceite de cocción estimado (1 cdta)'],
    ingredients: [
      {
        name: 'Pechuga de pollo a la plancha',
        portionLabel: '1 filete mediano',
        estimatedGrams: 150,
        calories: 248,
        proteinG: 46.5,
        carbsG: 0,
        fatG: 5.4,
        fiberG: 0,
        sugarG: 0,
        sodiumMg: 210,
        confidence: 'high',
        isHiddenIngredient: false,
        usdaSearchTerm: 'grilled chicken breast',
      },
      {
        name: 'Arroz blanco cocido',
        portionLabel: '1 taza',
        estimatedGrams: 160,
        calories: 208,
        proteinG: 4.3,
        carbsG: 45.1,
        fatG: 0.4,
        fiberG: 0.6,
        sugarG: 0.1,
        sodiumMg: 12,
        confidence: 'medium',
        isHiddenIngredient: false,
        usdaSearchTerm: 'cooked white rice',
      },
      {
        name: 'Aguacate fresco',
        portionLabel: '1/2 unidad',
        estimatedGrams: 75,
        calories: 120,
        proteinG: 1.5,
        carbsG: 6.4,
        fatG: 11.0,
        fiberG: 5.0,
        sugarG: 0.5,
        sodiumMg: 5,
        confidence: 'high',
        isHiddenIngredient: false,
        usdaSearchTerm: 'raw avocado',
      },
      {
        name: 'Aceite de oliva (cocción)',
        portionLabel: '1 cucharadita',
        estimatedGrams: 5,
        calories: 44,
        proteinG: 0,
        carbsG: 0,
        fatG: 5.0,
        fiberG: 0,
        sugarG: 0,
        sodiumMg: 0,
        confidence: 'low',
        isHiddenIngredient: true,
        usdaSearchTerm: 'olive oil',
      },
    ],
  };
}
