import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Loader2,
  Monitor,
  Moon,
  Pencil,
  PlayCircle,
  Plus,
  RefreshCw,
  Share2,
  Sun,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import {
  getAIAdapter,
  isQuotaErrorMessage,
  PROVIDER_PRESETS,
  type DiscoveredModel,
} from '../core/ai';
import { formatLocalizedDate, useI18n, type AppLocale } from '../core/i18n';
import { ACTIVITY_MULTIPLIERS, generateMetabolicPlan } from '../core/metabolism/engine';
import type { DailyReminderConfig } from '../core/platform/bridge';
import { platformBridge } from '../core/platform/webLocalStorage';
import { useAppStore } from '../store/useAppStore';
import { AppSelect } from '../components/common/AppSelect';
import { BirthDateInput } from '../components/common/BirthDateInput';
import { DecimalInput } from '../components/common/DecimalInput';
import { LanguageSwitcher } from '../components/common/LanguageSwitcher';
import type {
  ActivityLevel,
  DietStyle,
  Gender,
  GoalType,
  ThemeMode,
  UserProfile,
} from '../types/domain';

const CUSTOM_MODEL_VALUE = '__custom__';
const REMINDERS_STORAGE_REF = 'opencal_reminders_v1';

function buildDefaultReminders(locale: AppLocale): DailyReminderConfig[] {
  const isEn = locale === 'en';
  return [
    {
      id: 101,
      key: 'lunch',
      title: isEn ? 'Lunch time · OpenCal' : 'Hora del almuerzo · OpenCal',
      body: isEn
        ? 'Snap a quick photo of your meal to stay on top of your macros.'
        : 'Toma una foto rápida de tu comida para llevar tus macros al día.',
      enabled: false,
      hour: 13,
      minute: 30,
    },
    {
      id: 102,
      key: 'dinner',
      title: isEn ? 'Dinner time · OpenCal' : 'Hora de la cena · OpenCal',
      body: isEn
        ? 'Log your dinner in seconds and check how much protein you have left today.'
        : 'Registra tu cena en segundos y revisa cuánta proteína te falta hoy.',
      enabled: false,
      hour: 20,
      minute: 0,
    },
    {
      id: 103,
      key: 'streak',
      title: isEn ? 'Protect your daily streak · OpenCal' : 'Protege tu racha diaria · OpenCal',
      body: isEn
        ? "Don't lose your streak! Make sure today's meals are logged."
        : '¡No pierdas tu racha! Asegúrate de tener registradas tus comidas de hoy.',
      enabled: false,
      hour: 21,
      minute: 30,
    },
  ];
}

function formatTimeValue(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

interface SettingsPageProps {
  onOpenTutorial?: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ onOpenTutorial }) => {
  const {
    profile,
    goals,
    apiSettings,
    apiKeys,
    setActiveProvider,
    updateProviderSettings,
    saveApiKey,
    updateProfile,
    updateGoals,
    recalculateGoalsFromProfile,
    setThemeMode,
    exportBackupJson,
    importBackupJson,
    resetAllData,
  } = useAppStore();
  const { locale, isEn, tr } = useI18n();

  const [showKey, setShowKey] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testMessages, setTestMessages] = useState<Record<string, { ok: boolean; msg: string }>>({});

  const [loadingModelsId, setLoadingModelsId] = useState<string | null>(null);
  const [discoveredById, setDiscoveredById] = useState<Record<string, DiscoveredModel[]>>({});
  const [modelsStatus, setModelsStatus] = useState<Record<string, { ok: boolean; msg: string }>>({});
  const [advancedModeById, setAdvancedModeById] = useState<Record<string, boolean>>({});
  const [customModeById, setCustomModeById] = useState<Record<string, boolean>>({});

  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [reminders, setReminders] = useState<DailyReminderConfig[]>(() =>
    buildDefaultReminders(locale),
  );
  const [reminderStatus, setReminderStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [creatingReminder, setCreatingReminder] = useState(false);
  const [newRemTitle, setNewRemTitle] = useState('');
  const [newRemBody, setNewRemBody] = useState('');
  const [newRemTime, setNewRemTime] = useState('09:00');
  const [editingRemId, setEditingRemId] = useState<number | null>(null);
  const [editRemTitle, setEditRemTitle] = useState('');
  const [editRemBody, setEditRemBody] = useState('');
  const [editRemTime, setEditRemTime] = useState('12:00');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Allow empty arrays so deleting all reminders persists instead of restoring defaults.
  useEffect(() => {
    platformBridge.vault
      .getSecret(REMINDERS_STORAGE_REF)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw) as DailyReminderConfig[];
        if (Array.isArray(parsed)) {
          setReminders(parsed);
        }
      })
      .catch(() => {});
  }, []);

  const activeConfig = apiSettings.find((s) => s.isActive) ?? apiSettings[0];
  const activeKey = activeConfig ? apiKeys[activeConfig.secretKeyRef] ?? '' : '';

  const handleLoadModels = async () => {
    if (!activeConfig) return;
    setLoadingModelsId(activeConfig.id);
    setModelsStatus((prev) => {
      const next = { ...prev };
      delete next[activeConfig.id];
      return next;
    });
    try {
      const adapter = getAIAdapter(activeConfig.provider);
      const list = await adapter.listModels(activeConfig, activeKey);
      setDiscoveredById((prev) => ({ ...prev, [activeConfig.id]: list }));

      if (list.length === 0) {
        setModelsStatus((prev) => ({
          ...prev,
          [activeConfig.id]: {
            ok: false,
            msg: tr(
              'El proveedor respondió pero no devolvió modelos compatibles. Puedes escribir un ID en "Modelo personalizado".',
              'The provider responded but returned no compatible models. You can type an ID in "Custom model".',
            ),
          },
        }));
      } else {
        setModelsStatus((prev) => ({
          ...prev,
          [activeConfig.id]: {
            ok: true,
            msg: tr(
              `${list.length} modelos compatibles cargados desde la API (filtrados sin imagen/audio/video).`,
              `${list.length} compatible models loaded from API (filtered to exclude image/audio/video).`,
            ),
          },
        }));
      }
    } catch (err) {
      setModelsStatus((prev) => ({
        ...prev,
        [activeConfig.id]: {
          ok: false,
          msg:
            err instanceof Error
              ? err.message
              : tr('Error al consultar /models.', 'Error querying /models.'),
        },
      }));
    } finally {
      setLoadingModelsId(null);
    }
  };

  if (!profile || !goals || !activeConfig) return null;

  const preset = PROVIDER_PRESETS[activeConfig.provider];
  const freeProviders = apiSettings.filter((s) => PROVIDER_PRESETS[s.provider].tier === 'free');
  const paidProviders = apiSettings.filter((s) => PROVIDER_PRESETS[s.provider].tier === 'paid');

  const curatedOptions = preset.curatedModels;
  const curatedIds = new Set(curatedOptions.map((m) => m.id));
  const isSavedModelCurated = curatedIds.has(activeConfig.modelName);
  const isAdvancedMode = advancedModeById[activeConfig.id] ?? !isSavedModelCurated;

  const discoveredList = discoveredById[activeConfig.id] ?? [];
  const extraDiscovered = discoveredList.filter((m) => !curatedIds.has(m.id));

  const selectOptions = isAdvancedMode
    ? [
        ...curatedOptions.map((m) => ({
          value: m.id,
          label: m.label,
          description: isEn ? m.descriptionEn : m.description,
          group:
            preset.tier === 'free'
              ? tr('Verificados (Gratis)', 'Verified (Free)')
              : tr('Verificados', 'Verified'),
        })),
        ...extraDiscovered.map((m) => ({
          value: m.id,
          label: m.label,
          group: tr('Catálogo de la API (filtrado)', 'API Catalog (filtered)'),
        })),
        {
          value: CUSTOM_MODEL_VALUE,
          label: tr(
            '✏️ Modelo personalizado (escribir ID manual)...',
            '✏️ Custom model (enter manual ID)...',
          ),
          group: tr('Personalizado', 'Custom'),
        },
      ]
    : curatedOptions.map((m) => ({
        value: m.id,
        label: m.label,
        description: isEn ? m.descriptionEn : m.description,
      }));

  const isInSelectOptions =
    curatedIds.has(activeConfig.modelName) ||
    (isAdvancedMode && extraDiscovered.some((m) => m.id === activeConfig.modelName));
  const isCustomMode =
    isAdvancedMode && (Boolean(customModeById[activeConfig.id]) || !isInSelectOptions);

  const handleToggleAdvancedMode = async () => {
    const next = !isAdvancedMode;
    setAdvancedModeById((prev) => ({ ...prev, [activeConfig.id]: next }));
    if (!next) {
      setCustomModeById((prev) => ({ ...prev, [activeConfig.id]: false }));
      if (!curatedIds.has(activeConfig.modelName)) {
        await updateProviderSettings(activeConfig.id, { modelName: preset.defaultModel });
      }
    }
  };

  const livePlan = generateMetabolicPlan({
    gender: profile.gender,
    birthDate: profile.birthDate,
    heightCm: profile.heightCm,
    currentWeightKg: profile.currentWeightKg,
    targetWeightKg: profile.goalType === 'maintain' ? profile.currentWeightKg : profile.targetWeightKg,
    activityLevel: profile.activityLevel,
    activityMultiplier: profile.activityMultiplier,
    goalType: profile.goalType,
    weeklyRateKg: profile.goalType === 'maintain' ? 0 : Math.abs(profile.weeklyRateKg),
    dietStyle: profile.dietStyle,
  });

  const handleProfileChangeAndRecalc = async (patch: Partial<UserProfile>) => {
    await updateProfile(patch);
    await recalculateGoalsFromProfile();
  };

  const handleTest = async () => {
    setTestingId(activeConfig.id);
    const adapter = getAIAdapter(activeConfig.provider);
    const res = await adapter.testConnection(activeConfig, activeKey);
    setTestingId(null);
    setTestMessages((prev) => ({
      ...prev,
      [activeConfig.id]: {
        ok: res.ok,
        msg: res.ok
          ? tr(
              `Conectado correctamente a "${activeConfig.modelName}" (${res.latencyMs} ms)`,
              `Connected successfully to "${activeConfig.modelName}" (${res.latencyMs} ms)`,
            )
          : res.error ?? tr('Error de conexión.', 'Connection error.'),
      },
    }));
    await updateProviderSettings(activeConfig.id, {
      lastTestedAt: new Date().toISOString(),
      lastTestStatus: res.ok ? 'ok' : 'error',
    });
  };

  const handleUpdateReminders = async (next: DailyReminderConfig[]) => {
    const localizedTemplates = buildDefaultReminders(locale);
    const localizedNext = next.map((rem) => {
      if (rem.isCustomized || !rem.key || rem.key === 'custom') return rem;
      const tpl = localizedTemplates.find((d) => d.key === rem.key);
      return tpl ? { ...rem, title: tpl.title, body: tpl.body } : rem;
    });
    setReminders(localizedNext);
    await platformBridge.vault.setSecret(REMINDERS_STORAGE_REF, JSON.stringify(localizedNext));
    if (platformBridge.notifications) {
      const res = await platformBridge.notifications.syncDailyReminders(localizedNext);
      setReminderStatus({
        ok: res.granted,
        msg:
          res.message ??
          (res.granted
            ? tr('Recordatorios actualizados.', 'Reminders updated.')
            : tr('Sin permiso.', 'Permission denied.')),
      });
    } else {
      setReminderStatus({
        ok: true,
        msg: tr(
          'Preferencias guardadas (las notificaciones locales se activan en Android).',
          'Preferences saved (local notifications activate on Android).',
        ),
      });
    }
  };

  const getReminderDisplay = (rem: DailyReminderConfig): { title: string; body: string } => {
    if (!rem.isCustomized && rem.key && rem.key !== 'custom') {
      const defaultsMap: Record<'lunch' | 'dinner' | 'streak', { title: string; body: string }> = {
        lunch: {
          title: tr('Recordatorio de almuerzo', 'Lunch reminder'),
          body: tr('Aviso diario para registrar tu comida', 'Daily nudge to log your lunch'),
        },
        dinner: {
          title: tr('Recordatorio de cena', 'Dinner reminder'),
          body: tr(
            'Revisa tus macros restantes de la noche',
            'Check your remaining evening macros',
          ),
        },
        streak: {
          title: tr('Proteger racha diaria', 'Protect daily streak'),
          body: tr(
            'Aviso nocturno para no perder tu racha',
            'Evening alert so you keep your streak alive',
          ),
        },
      };
      return defaultsMap[rem.key];
    }
    return {
      title: rem.title,
      body: rem.body,
    };
  };

  const handleCreateReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newRemTitle.trim();
    if (!title) return;
    const [hRaw, mRaw] = newRemTime.split(':').map(Number);
    const hour = Number.isFinite(hRaw) ? hRaw : 9;
    const minute = Number.isFinite(mRaw) ? mRaw : 0;
    const maxId = reminders.reduce((acc, r) => Math.max(acc, r.id), 200);
    const created: DailyReminderConfig = {
      id: maxId + 1,
      key: 'custom',
      isCustomized: true,
      title,
      body:
        newRemBody.trim() ||
        tr('Recordatorio diario · OpenCal', 'Daily reminder · OpenCal'),
      enabled: true,
      hour,
      minute,
    };
    await handleUpdateReminders([...reminders, created]);
    setNewRemTitle('');
    setNewRemBody('');
    setNewRemTime('09:00');
    setCreatingReminder(false);
  };

  const handleStartEditReminder = (rem: DailyReminderConfig) => {
    const disp = getReminderDisplay(rem);
    setEditingRemId(rem.id);
    setEditRemTitle(disp.title);
    setEditRemBody(disp.body);
    setEditRemTime(formatTimeValue(rem.hour, rem.minute));
  };

  const handleSaveEditReminder = async (e: React.FormEvent, remId: number) => {
    e.preventDefault();
    const title = editRemTitle.trim();
    if (!title) return;
    const [hRaw, mRaw] = editRemTime.split(':').map(Number);
    const next = reminders.map((item) =>
      item.id === remId
        ? {
            ...item,
            isCustomized: true,
            title,
            body:
              editRemBody.trim() ||
              tr('Recordatorio diario · OpenCal', 'Daily reminder · OpenCal'),
            hour: Number.isFinite(hRaw) ? hRaw : item.hour,
            minute: Number.isFinite(mRaw) ? mRaw : item.minute,
          }
        : item,
    );
    await handleUpdateReminders(next);
    setEditingRemId(null);
  };

  const handleDeleteReminder = async (remId: number) => {
    if (editingRemId === remId) setEditingRemId(null);
    await handleUpdateReminders(reminders.filter((item) => item.id !== remId));
  };

  const handleExport = async () => {
    const json = exportBackupJson();
    const filename = `opencal-backup-${new Date().toISOString().slice(0, 10)}.json`;

    if (platformBridge.shareJsonFile) {
      try {
        await platformBridge.shareJsonFile(filename, json);
        setImportStatus(
          tr(
            'Hoja de compartir abierta para guardar o enviar tu respaldo JSON.',
            'Share sheet opened to save or send your JSON backup.',
          ),
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (!/cancel/i.test(msg)) {
          setImportStatus(
            tr(`No se pudo compartir el respaldo: ${msg}`, `Could not share backup: ${msg}`),
          );
        }
      }
      return;
    }

    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await importBackupJson(text);
      setImportStatus(tr('Respaldo restaurado correctamente.', 'Backup restored successfully.'));
    } catch (err) {
      setImportStatus(
        err instanceof Error
          ? err.message
          : tr('Error al importar JSON.', 'Error importing JSON.'),
      );
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-6 pb-20 sm:pb-10">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">
          {tr('Configuración', 'Settings')}
        </h1>
        <p className="text-sm text-[#6B6B76] dark:text-zinc-400">
          {tr(
            'Motor BYOK de IA (con modelos verificados), metas metabólicas y respaldo local.',
            'BYOK AI engine (with verified models), metabolic goals, and local backup.',
          )}
        </p>
      </div>

      <section className="rounded-card bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#131014] dark:bg-white text-white dark:text-[#131014] flex items-center justify-center">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-bold text-base">{tr('Motor de IA (BYOK)', 'AI Engine (BYOK)')}</h2>
              <p className="text-xs text-[#6B6B76]">
                {tr(
                  'Tus claves se guardan localmente y solo se envían al proveedor que elijas.',
                  'Your keys stay on your device and are sent only to the provider you choose.',
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => platformBridge.openExternalUrl(preset.keyUrl)}
            className="text-xs font-semibold text-[#4A90E2] hover:underline inline-flex items-center gap-1"
          >
            {tr(`Obtener clave de ${preset.label}`, `Get ${preset.label} key`)}{' '}
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              {tr('Proveedores con capa gratuita / $0 local', 'Free-tier / $0 local providers')}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {freeProviders.map((cfg) => {
              const p = PROVIDER_PRESETS[cfg.provider];
              const isSelected = cfg.id === activeConfig.id;
              return (
                <button
                  key={cfg.id}
                  onClick={() => setActiveProvider(cfg.id)}
                  className={`p-3 rounded-2xl border text-left transition ${
                    isSelected
                      ? 'bg-[#131014] text-white border-[#131014] dark:bg-white dark:text-[#131014]'
                      : 'bg-[#F7F7F9] dark:bg-white/5 border-transparent hover:border-black/15'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-semibold text-xs truncate">{p.label}</span>
                  </div>
                  <span
                    className={`inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      isSelected
                        ? 'bg-emerald-500/25 text-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-700'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {isEn ? p.tierBadgeEn : p.tierBadge}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B6B76]">
              {tr('Proveedores de pago por uso (opcionales)', 'Pay-as-you-go providers (optional)')}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {paidProviders.map((cfg) => {
              const p = PROVIDER_PRESETS[cfg.provider];
              const isSelected = cfg.id === activeConfig.id;
              return (
                <button
                  key={cfg.id}
                  onClick={() => setActiveProvider(cfg.id)}
                  className={`p-3 rounded-2xl border text-left transition flex items-center justify-between gap-2 ${
                    isSelected
                      ? 'bg-[#131014] text-white border-[#131014] dark:bg-white dark:text-[#131014]'
                      : 'bg-[#F7F7F9] dark:bg-white/5 border-transparent hover:border-black/15'
                  }`}
                >
                  <span className="font-semibold text-xs truncate">{p.label}</span>
                  <span
                    className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      isSelected
                        ? 'bg-amber-400/25 text-amber-200 dark:bg-amber-500/20 dark:text-amber-800'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {tr('DE PAGO', 'PAID')}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <p className="text-xs text-[#6B6B76] dark:text-zinc-400">
          <strong className="text-[#131014] dark:text-zinc-200">{preset.label}:</strong>{' '}
          {isEn ? preset.subtitleEn : preset.subtitle}
        </p>

        {preset.tier === 'paid' && (
          <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              {isEn ? (
                <>
                  <strong>Paid provider:</strong> {preset.label} charges per API usage. To use the
                  app 100% free, select <strong>Google Gemini</strong>,{' '}
                  <strong>OpenRouter (free)</strong>, <strong>Groq</strong>, or{' '}
                  <strong>local Ollama</strong>.
                </>
              ) : (
                <>
                  <strong>Proveedor de pago:</strong> {preset.label} cobra por uso de API. Para usar
                  la app 100% gratis, selecciona <strong>Google Gemini</strong>,{' '}
                  <strong>OpenRouter (free)</strong>, <strong>Groq</strong> u{' '}
                  <strong>Ollama local</strong>.
                </>
              )}
            </span>
          </div>
        )}

        <div className="space-y-4 pt-1">
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="space-y-1.5">
              <span className="text-xs font-semibold text-[#6B6B76]">
                API Key ({preset.label}) {!preset.requiresKey && tr('· Opcional', '· Optional')}
              </span>
              <div className="relative">
                <input
                  type={showKey ? 'text' : 'password'}
                  placeholder={isEn ? preset.keyHintEn : preset.keyHint}
                  value={activeKey}
                  onChange={(e) => saveApiKey(activeConfig.secretKeyRef, e.target.value)}
                  className="w-full pr-10 pl-3.5 py-2.5 rounded-xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#131014] dark:focus:ring-white"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B6B76] hover:text-black dark:hover:text-white"
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#6B6B76]">
                  {tr('Modelo activo', 'Active model')}{' '}
                  {isAdvancedMode && discoveredList.length > 0 ? (
                    <span className="text-emerald-600 dark:text-emerald-400">
                      ({discoveredList.length} {tr('en catálogo', 'in catalog')})
                    </span>
                  ) : null}
                </span>
                <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  {isAdvancedMode
                    ? tr('Modo avanzado', 'Advanced mode')
                    : tr('Lista verificada', 'Verified list')}
                </span>
              </div>

              <AppSelect
                value={isCustomMode ? CUSTOM_MODEL_VALUE : activeConfig.modelName}
                onChange={(val) => {
                  if (val === CUSTOM_MODEL_VALUE) {
                    setCustomModeById((prev) => ({ ...prev, [activeConfig.id]: true }));
                  } else {
                    setCustomModeById((prev) => ({ ...prev, [activeConfig.id]: false }));
                    updateProviderSettings(activeConfig.id, { modelName: val });
                  }
                }}
                options={selectOptions}
              />
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <p className="text-xs text-[#6B6B76] dark:text-zinc-400 leading-relaxed">
                {isEn ? (
                  <>
                    By default we only show the best verified, free-tier compatible models. Have a
                    paid API or want to use a newer model (like Gemini 4 Neon or another specific
                    model)? Turn on{' '}
                    <strong className="text-[#131014] dark:text-zinc-200">Advanced mode</strong> to
                    enter its ID manually or load the full catalog.
                  </>
                ) : (
                  <>
                    Por defecto mostramos solo los mejores modelos verificados y compatibles con
                    capa gratuita. ¿Tienes una API de pago o quieres usar un modelo más nuevo (como
                    Gemini 4 Neon u otro específico)? Activa el{' '}
                    <strong className="text-[#131014] dark:text-zinc-200">Modo avanzado</strong>{' '}
                    para escribir su ID manualmente o cargar todo el catálogo.
                  </>
                )}
              </p>
              <button
                type="button"
                role="switch"
                aria-checked={isAdvancedMode}
                onClick={handleToggleAdvancedMode}
                className="shrink-0 flex items-center gap-2 pt-0.5"
              >
                <span className="text-[11px] font-bold text-[#131014] dark:text-zinc-200 whitespace-nowrap">
                  {tr('Modo avanzado', 'Advanced mode')}
                </span>
                <span
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                    isAdvancedMode
                      ? 'bg-[#131014] dark:bg-emerald-500'
                      : 'bg-black/15 dark:bg-white/15'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      isAdvancedMode ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>
            </div>

            {isAdvancedMode && (
              <div className="pt-2.5 border-t border-black/5 dark:border-white/10 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={loadingModelsId === activeConfig.id}
                    onClick={handleLoadModels}
                    className="px-3.5 py-2 rounded-full bg-white dark:bg-[#1E1E24] border border-[#EBEBF0] dark:border-white/15 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-50 inline-flex items-center gap-1.5"
                  >
                    {loadingModelsId === activeConfig.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    {tr('Cargar todos los modelos de la API', 'Load all API models')}
                  </button>

                  {!isCustomMode && (
                    <button
                      type="button"
                      onClick={() =>
                        setCustomModeById((prev) => ({ ...prev, [activeConfig.id]: true }))
                      }
                      className="px-3.5 py-2 rounded-full bg-white dark:bg-[#1E1E24] border border-[#EBEBF0] dark:border-white/15 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      {tr('✏️ Escribir ID manual', '✏️ Enter manual ID')}
                    </button>
                  )}
                </div>

                {isCustomMode && (
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-[#6B6B76]">
                      {tr(
                        `Modelo personalizado (ID manual soportado por ${preset.label})`,
                        `Custom model (manual ID supported by ${preset.label})`,
                      )}
                    </span>
                    <input
                      type="text"
                      placeholder={`${tr('Ej.', 'e.g.')} ${preset.provider === 'gemini' ? 'gemini-4-neon' : preset.defaultModel}`}
                      value={activeConfig.modelName}
                      onChange={(e) =>
                        updateProviderSettings(activeConfig.id, { modelName: e.target.value.trim() })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/15 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#131014] dark:focus:ring-white"
                    />
                  </label>
                )}

                {modelsStatus[activeConfig.id] && (
                  <div
                    className={`p-2.5 rounded-xl text-xs font-medium break-words ${
                      modelsStatus[activeConfig.id].ok
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                        : 'bg-red-500/10 text-[#E85D5D] font-mono'
                    }`}
                  >
                    {modelsStatus[activeConfig.id].msg}
                  </div>
                )}
              </div>
            )}
          </div>

          {activeConfig.provider === 'openai_compatible' && (
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#6B6B76]">
                {tr(
                  'Base URL (Ollama, LM Studio o servidor compatible con OpenAI)',
                  'Base URL (Ollama, LM Studio, or OpenAI-compatible server)',
                )}
              </span>
              <input
                type="text"
                placeholder="http://localhost:11434/v1"
                value={activeConfig.baseUrl ?? ''}
                onChange={(e) => updateProviderSettings(activeConfig.id, { baseUrl: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 text-sm font-mono"
              />
            </label>
          )}

          <div className="flex items-center flex-wrap gap-2.5 pt-1">
            <button
              onClick={handleTest}
              disabled={testingId === activeConfig.id}
              className="px-4 py-2.5 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] text-xs font-semibold hover:opacity-90 disabled:opacity-50 inline-flex items-center gap-2"
            >
              {testingId === activeConfig.id ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              {tr('Probar conexión', 'Test connection')}
            </button>
          </div>

          {testMessages[activeConfig.id] && (
            <div
              className={`p-3 rounded-xl text-xs font-medium break-words space-y-2 ${
                testMessages[activeConfig.id].ok
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                  : 'bg-red-500/10 text-[#E85D5D] font-mono'
              }`}
            >
              <div>{testMessages[activeConfig.id].msg}</div>
              {!testMessages[activeConfig.id].ok &&
                isQuotaErrorMessage(testMessages[activeConfig.id].msg) &&
                preset.tier === 'free' &&
                activeConfig.modelName !== preset.quotaFallbackModel && (
                  <div className="font-sans pt-1.5 border-t border-red-500/15 space-y-2">
                    <p className="text-xs text-[#131014] dark:text-zinc-200">
                      {tr(
                        'Este modelo no tiene cuota gratuita disponible en tu cuenta (o alcanzó su límite temporal). Cambia al modelo gratuito con mayor cuota:',
                        'This model has no free quota available on your account (or reached its temporary limit). Switch to the free model with higher quota:',
                      )}
                    </p>
                    <button
                      type="button"
                      onClick={async () => {
                        setCustomModeById((prev) => ({ ...prev, [activeConfig.id]: false }));
                        await updateProviderSettings(activeConfig.id, {
                          modelName: preset.quotaFallbackModel,
                        });
                        setTestMessages((prev) => ({
                          ...prev,
                          [activeConfig.id]: {
                            ok: true,
                            msg: tr(
                              `Cambiado a "${preset.quotaFallbackModel}". Pulsa "Probar conexión" para confirmar.`,
                              `Switched to "${preset.quotaFallbackModel}". Click "Test connection" to confirm.`,
                            ),
                          },
                        }));
                      }}
                      className="px-3.5 py-1.5 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] text-xs font-semibold hover:opacity-90"
                    >
                      {tr(
                        `Cambiar a ${preset.quotaFallbackModel} (Mayor cuota gratis)`,
                        `Switch to ${preset.quotaFallbackModel} (Higher free quota)`,
                      )}
                    </button>
                  </div>
                )}
            </div>
          )}
        </div>
      </section>

      <section className="rounded-card bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#F7F7F9] dark:bg-white/10 flex items-center justify-center">
              <User className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-bold text-base">
                {tr('Perfil Biométrico y Objetivo', 'Biometric Profile & Goal')}
              </h2>
              <p className="text-xs text-[#6B6B76]">
                {tr(
                  'Cualquier cambio recalcula tu TMB, TDEE y reparto de macros al instante.',
                  'Any change recalculates your BMR, TDEE, and macro split immediately.',
                )}
              </p>
            </div>
          </div>
          <div className="text-xs font-semibold px-3 py-1.5 rounded-full bg-[#F7F7F9] dark:bg-white/5 tabular-nums">
            {tr('TMB', 'BMR')}: <strong>{livePlan.bmr}</strong> · TDEE:{' '}
            <strong>{livePlan.tdee}</strong> kcal
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <span className="text-[11px] font-semibold text-[#6B6B76] block">
              {tr('Género', 'Gender')}
            </span>
            <AppSelect
              value={profile.gender}
              onChange={(val) => handleProfileChangeAndRecalc({ gender: val as Gender })}
              options={[
                { value: 'male', label: tr('Hombre', 'Male') },
                { value: 'female', label: tr('Mujer', 'Female') },
                { value: 'other', label: tr('Otro / Neutro', 'Other / Neutral') },
              ]}
              buttonClassName="py-2"
            />
          </div>

          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-[#6B6B76] block">
              {tr('Altura (cm)', 'Height (cm)')}
            </span>
            <DecimalInput
              min={100}
              max={250}
              allowDecimal={false}
              value={profile.heightCm}
              onChangeValue={(v) => handleProfileChangeAndRecalc({ heightCm: v })}
              className="w-full px-3 py-2 rounded-xl bg-[#F7F7F9] dark:bg-[#1E1E24] border border-[#EBEBF0] dark:border-white/15 text-sm font-bold tabular-nums"
            />
          </label>

          <div className="space-y-1 col-span-2 sm:col-span-1">
            <span className="text-[11px] font-semibold text-[#6B6B76] block">
              {tr('Objetivo', 'Goal')}
            </span>
            <AppSelect
              value={profile.goalType}
              onChange={(val) => {
                const goalType = val as GoalType;
                const absRate = Math.max(0.2, Math.abs(profile.weeklyRateKg) || 0.5);
                const weeklyRateKg =
                  goalType === 'maintain' ? 0 : goalType === 'lose' ? -absRate : absRate;
                const targetWeightKg =
                  goalType === 'maintain' ? profile.currentWeightKg : profile.targetWeightKg;
                handleProfileChangeAndRecalc({ goalType, weeklyRateKg, targetWeightKg });
              }}
              options={[
                { value: 'lose', label: tr('Perder peso', 'Lose weight') },
                { value: 'maintain', label: tr('Mantener peso', 'Maintain weight') },
                { value: 'gain', label: tr('Ganar músculo', 'Gain muscle') },
              ]}
              buttonClassName="py-2"
            />
          </div>

          <div className="space-y-1 col-span-2 sm:col-span-3">
            <span className="text-[11px] font-semibold text-[#6B6B76] block">
              {tr('Fecha de nacimiento (Día / Mes / Año)', 'Date of birth (Day / Month / Year)')}
            </span>
            <BirthDateInput
              compact
              value={profile.birthDate}
              onChange={(iso) => handleProfileChangeAndRecalc({ birthDate: iso })}
            />
          </div>

          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-[#6B6B76] block">
              {tr('Peso objetivo (kg)', 'Target weight (kg)')}
            </span>
            <DecimalInput
              min={30}
              max={300}
              allowDecimal={true}
              disabled={profile.goalType === 'maintain'}
              value={profile.goalType === 'maintain' ? profile.currentWeightKg : profile.targetWeightKg}
              onChangeValue={(v) => handleProfileChangeAndRecalc({ targetWeightKg: v })}
              className="w-full px-3 py-2 rounded-xl bg-[#F7F7F9] dark:bg-[#1E1E24] border border-[#EBEBF0] dark:border-white/15 text-sm font-bold tabular-nums disabled:opacity-50"
            />
          </label>

          <div className="space-y-1 col-span-2 sm:col-span-2">
            <span className="text-[11px] font-semibold text-[#6B6B76] block">
              {tr('Estilo de dieta', 'Diet style')}
            </span>
            <AppSelect
              value={profile.dietStyle}
              onChange={(val) => handleProfileChangeAndRecalc({ dietStyle: val as DietStyle })}
              options={[
                {
                  value: 'balanced',
                  label: tr('Clásica / Balanceada', 'Classic / Balanced'),
                  description: tr('30% Proteína · 40% Carbos · 30% Grasas', '30% Protein · 40% Carbs · 30% Fat'),
                },
                {
                  value: 'high_protein',
                  label: tr('Alta en Proteína', 'High Protein'),
                  description: tr('35% Proteína · 40% Carbos · 25% Grasas', '35% Protein · 40% Carbs · 25% Fat'),
                },
                {
                  value: 'keto',
                  label: tr('Keto / Baja en Carbos', 'Keto / Low Carb'),
                  description: tr('25% Proteína · 5% Carbos · 70% Grasas', '25% Protein · 5% Carbs · 70% Fat'),
                },
                {
                  value: 'pescatarian',
                  label: tr('Pescetariana', 'Pescatarian'),
                  description: tr('25% Proteína · 45% Carbos · 30% Grasas', '25% Protein · 45% Carbs · 30% Fat'),
                },
                {
                  value: 'vegetarian',
                  label: tr('Vegetariana', 'Vegetarian'),
                  description: tr('25% Proteína · 45% Carbos · 30% Grasas', '25% Protein · 45% Carbs · 30% Fat'),
                },
                {
                  value: 'vegan',
                  label: tr('Vegana', 'Vegan'),
                  description: tr('22% Proteína · 53% Carbos · 25% Grasas', '22% Protein · 53% Carbs · 25% Fat'),
                },
              ]}
              buttonClassName="py-2"
            />
          </div>

          <div
            className={`space-y-1 col-span-2 ${
              profile.activityLevel === 'custom' ? 'sm:col-span-2' : 'sm:col-span-3'
            }`}
          >
            <span className="text-[11px] font-semibold text-[#6B6B76] block">
              {tr('Nivel de actividad', 'Activity level')}
            </span>
            <AppSelect
              value={profile.activityLevel}
              onChange={(val) => {
                const level = val as ActivityLevel;
                const activityMultiplier =
                  level === 'custom' ? profile.activityMultiplier : ACTIVITY_MULTIPLIERS[level];
                handleProfileChangeAndRecalc({ activityLevel: level, activityMultiplier });
              }}
              options={[
                {
                  value: 'low',
                  label: tr('0–2 entrenamientos/sem', '0–2 workouts/week'),
                  description: tr('Ligero · ×1.25', 'Light · ×1.25'),
                },
                {
                  value: 'moderate',
                  label: tr('3–5 entrenamientos/sem', '3–5 workouts/week'),
                  description: tr('Moderado · ×1.50', 'Moderate · ×1.50'),
                },
                {
                  value: 'high',
                  label: tr('6+ entrenamientos/sem', '6+ workouts/week'),
                  description: tr('Alto · ×1.725', 'High · ×1.725'),
                },
                {
                  value: 'custom',
                  label: tr('Personalizado', 'Custom'),
                  description: tr('Factor PAL manual', 'Manual PAL multiplier'),
                },
              ]}
              buttonClassName="py-2"
            />
          </div>

          {profile.activityLevel === 'custom' && (
            <label className="space-y-1 col-span-2 sm:col-span-1">
              <span className="text-[11px] font-semibold text-[#6B6B76] block">
                {tr('Factor PAL (1.1–2.2)', 'PAL factor (1.1–2.2)')}
              </span>
              <DecimalInput
                min={1.1}
                max={2.2}
                allowDecimal={true}
                value={profile.activityMultiplier}
                onChangeValue={(v) => handleProfileChangeAndRecalc({ activityMultiplier: v })}
                className="w-full px-3 py-2 rounded-xl bg-[#F7F7F9] dark:bg-[#1E1E24] border border-[#EBEBF0] dark:border-white/15 text-sm font-bold tabular-nums"
              />
            </label>
          )}
        </div>

        {profile.goalType !== 'maintain' && (
          <div className="p-4 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 space-y-2">
            <div className="flex items-center justify-between text-xs flex-wrap gap-1">
              <span className="font-semibold text-[#6B6B76]">
                {tr('Ritmo semanal deseado', 'Target weekly pace')}
              </span>
              <span className="font-bold tabular-nums">
                {Math.abs(profile.weeklyRateKg).toFixed(1)} {tr('kg / semana', 'kg / week')}
                {Math.abs(profile.weeklyRateKg) >= 0.4 && Math.abs(profile.weeklyRateKg) <= 0.8 && (
                  <span className="ml-2 text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                    {tr('Recomendado', 'Recommended')}
                  </span>
                )}
              </span>
            </div>
            <input
              type="range"
              min={0.1}
              max={1.2}
              step={0.1}
              value={Math.abs(profile.weeklyRateKg) || 0.5}
              onChange={(e) => {
                const mag = Number(e.target.value);
                const signed = profile.goalType === 'lose' ? -mag : mag;
                handleProfileChangeAndRecalc({ weeklyRateKg: signed });
              }}
              className="w-full accent-[#131014] dark:accent-white"
            />
            <div className="flex items-center justify-between flex-wrap gap-1 text-[11px] text-[#6B6B76]">
              <span>
                {tr('Meta diaria sugerida:', 'Suggested daily goal:')}{' '}
                <strong className="text-[#131014] dark:text-white tabular-nums">
                  {livePlan.caloriesTarget} kcal
                </strong>
              </span>
              {livePlan.estimatedGoalDate && (
                <span>
                  {tr('Fecha estimada:', 'Estimated date:')}{' '}
                  <strong className="text-[#131014] dark:text-white">
                    {formatLocalizedDate(livePlan.estimatedGoalDate, locale)}
                  </strong>
                </span>
              )}
            </div>
          </div>
        )}
      </section>

      <section className="rounded-card bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 className="font-bold text-base">
              {tr('Metas Nutricionales Diarias', 'Daily Nutrition Goals')}
            </h2>
            <p className="text-xs text-[#6B6B76]">
              {tr(
                'Edita manualmente o recalcula según tu perfil.',
                'Edit manually or recalculate from your profile.',
              )}
            </p>
          </div>
          <button
            onClick={recalculateGoalsFromProfile}
            className="px-3.5 py-2 rounded-full bg-[#F7F7F9] dark:bg-white/5 hover:bg-black/10 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" /> {tr('Auto-generar metas', 'Auto-generate goals')}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {(
            [
              ['caloriesTarget', tr('Calorías (kcal)', 'Calories (kcal)'), goals.caloriesTarget],
              ['proteinGTarget', tr('Proteína (g)', 'Protein (g)'), goals.proteinGTarget],
              ['carbsGTarget', tr('Carbos (g)', 'Carbs (g)'), goals.carbsGTarget],
              ['fatGTarget', tr('Grasas (g)', 'Fat (g)'), goals.fatGTarget],
              ['fiberGTarget', tr('Fibra (g)', 'Fiber (g)'), goals.fiberGTarget],
              ['sugarGLimit', tr('Azúcar máx (g)', 'Max sugar (g)'), goals.sugarGLimit],
              ['sodiumMgLimit', tr('Sodio máx (mg)', 'Max sodium (mg)'), goals.sodiumMgLimit],
              ['waterMlTarget', tr('Agua (ml)', 'Water (ml)'), goals.waterMlTarget],
            ] as const
          ).map(([field, label, val]) => (
            <label key={field} className="space-y-1">
              <span className="text-[11px] font-semibold text-[#6B6B76]">{label}</span>
              <input
                type="number"
                value={val}
                onChange={(e) =>
                  updateGoals({
                    [field]: Math.max(0, Number(e.target.value) || 0),
                    isManualOverride: true,
                  } as Partial<typeof goals>)
                }
                className="w-full px-3 py-2 rounded-xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 font-bold text-sm tabular-nums"
              />
            </label>
          ))}
        </div>

        <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-black/5 dark:border-white/10">
          <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 cursor-pointer">
            <div>
              <div className="text-xs font-semibold">
                {tr(
                  `Rollover Calories (máx. ${goals.rolloverCapKcal} kcal)`,
                  `Rollover Calories (max ${goals.rolloverCapKcal} kcal)`,
                )}
              </div>
              <div className="text-[11px] text-[#6B6B76]">
                {tr('Acumula calorías sobrantes de ayer', 'Carry over unused calories from yesterday')}
              </div>
            </div>
            <input
              type="checkbox"
              checked={goals.rolloverEnabled}
              onChange={(e) => updateGoals({ rolloverEnabled: e.target.checked })}
              className="h-4 w-4 accent-[#131014] dark:accent-white"
            />
          </label>
          <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 cursor-pointer">
            <div>
              <div className="text-xs font-semibold">
                {tr('Reintegrar calorías de ejercicio', 'Add back exercise calories')}
              </div>
              <div className="text-[11px] text-[#6B6B76]">
                {tr('Suma entrenamientos a tu presupuesto', 'Adds workouts to your daily budget')}
              </div>
            </div>
            <input
              type="checkbox"
              checked={goals.addBurnedCalories}
              onChange={(e) => updateGoals({ addBurnedCalories: e.target.checked })}
              className="h-4 w-4 accent-[#131014] dark:accent-white"
            />
          </label>
        </div>
      </section>

      <section className="rounded-card bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#F7F7F9] dark:bg-white/10 flex items-center justify-center">
              <Bell className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-bold text-base">
                {tr('Recordatorios diarios', 'Daily Reminders')}
              </h2>
              <p className="text-xs text-[#6B6B76]">
                {tr(
                  'Crea, edita o elimina tus propios avisos locales en el dispositivo.',
                  'Create, edit, or delete your own local device reminders.',
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!platformBridge.notifications && (
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-black/5 dark:bg-white/5 text-[#6B6B76]">
                {tr('Activos en Android', 'Active on Android')}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setCreatingReminder((v) => !v);
                setEditingRemId(null);
              }}
              className="px-3.5 py-2 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" />
              {tr('Nuevo recordatorio', 'New reminder')}
            </button>
          </div>
        </div>

        {creatingReminder && (
          <form
            onSubmit={handleCreateReminder}
            className="p-4 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 border border-[#131014]/20 dark:border-white/20 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">
                {tr('Crear recordatorio diario', 'Create daily reminder')}
              </span>
              <button
                type="button"
                onClick={() => setCreatingReminder(false)}
                className="p-1 rounded-full text-[#6B6B76] hover:bg-black/5 dark:hover:bg-white/10"
                aria-label={tr('Cancelar', 'Cancel')}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="grid sm:grid-cols-3 gap-2.5">
              <label className="sm:col-span-2 space-y-1">
                <span className="text-[11px] font-semibold text-[#6B6B76]">
                  {tr('Título', 'Title')}
                </span>
                <input
                  type="text"
                  required
                  placeholder={tr('Ej. Tomar agua / Registrar desayuno', 'e.g. Drink water / Log breakfast')}
                  value={newRemTitle}
                  onChange={(e) => setNewRemTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/15 text-xs focus:outline-none focus:ring-2 focus:ring-[#131014] dark:focus:ring-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-[#6B6B76]">
                  {tr('Hora', 'Time')}
                </span>
                <input
                  type="time"
                  required
                  value={newRemTime}
                  onChange={(e) => setNewRemTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/15 text-xs font-bold tabular-nums"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-[#6B6B76]">
                {tr('Mensaje (Opcional)', 'Message (Optional)')}
              </span>
              <input
                type="text"
                placeholder={tr(
                  'Ej. Toma una foto rápida de tu comida para mantener tu racha.',
                  'e.g. Snap a quick photo of your meal to keep your streak.',
                )}
                value={newRemBody}
                onChange={(e) => setNewRemBody(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/15 text-xs focus:outline-none focus:ring-2 focus:ring-[#131014] dark:focus:ring-white"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreatingReminder(false)}
                className="px-3.5 py-1.5 rounded-full text-xs font-semibold text-[#6B6B76] hover:bg-black/5 dark:hover:bg-white/5"
              >
                {tr('Cancelar', 'Cancel')}
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] text-xs font-semibold inline-flex items-center gap-1"
              >
                <Check className="h-3.5 w-3.5" />
                {tr('Guardar recordatorio', 'Save reminder')}
              </button>
            </div>
          </form>
        )}

        {reminders.length === 0 ? (
          <div className="p-5 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 border border-dashed border-[#EBEBF0] dark:border-white/15 text-center space-y-2.5">
            <p className="text-xs text-[#6B6B76]">
              {tr('No tienes recordatorios configurados.', 'You have no reminders set up.')}
            </p>
            <div className="flex items-center justify-center flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setCreatingReminder(true)}
                className="px-3.5 py-1.5 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] text-xs font-semibold"
              >
                {tr('+ Crear uno nuevo', '+ Create new')}
              </button>
              <button
                type="button"
                onClick={() => handleUpdateReminders(buildDefaultReminders(locale))}
                className="px-3.5 py-1.5 rounded-full bg-white dark:bg-[#1E1E24] border border-[#EBEBF0] dark:border-white/15 text-xs font-semibold hover:bg-black/5"
              >
                {tr('Restaurar sugeridos', 'Restore defaults')}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {reminders.map((rem) => {
              const info = getReminderDisplay(rem);
              const isEditing = editingRemId === rem.id;

              if (isEditing) {
                return (
                  <form
                    key={rem.id}
                    onSubmit={(e) => handleSaveEditReminder(e, rem.id)}
                    className="p-3.5 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 border border-[#131014]/25 dark:border-white/25 space-y-2.5"
                  >
                    <div className="grid sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        required
                        value={editRemTitle}
                        onChange={(e) => setEditRemTitle(e.target.value)}
                        placeholder={tr('Título', 'Title')}
                        className="sm:col-span-2 px-3 py-2 rounded-xl bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/15 text-xs font-semibold"
                      />
                      <input
                        type="time"
                        required
                        value={editRemTime}
                        onChange={(e) => setEditRemTime(e.target.value)}
                        className="px-3 py-2 rounded-xl bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/15 text-xs font-bold tabular-nums"
                      />
                    </div>
                    <input
                      type="text"
                      value={editRemBody}
                      onChange={(e) => setEditRemBody(e.target.value)}
                      placeholder={tr('Mensaje del aviso', 'Notification message')}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/15 text-xs"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingRemId(null)}
                        className="px-3 py-1 rounded-full text-xs font-semibold text-[#6B6B76]"
                      >
                        {tr('Cancelar', 'Cancel')}
                      </button>
                      <button
                        type="submit"
                        className="px-3.5 py-1 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Check className="h-3 w-3" /> {tr('Guardar', 'Save')}
                      </button>
                    </div>
                  </form>
                );
              }

              return (
                <div
                  key={rem.id}
                  className="p-3.5 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 flex items-center justify-between gap-3 flex-wrap"
                >
                  <label className="flex items-center gap-3 cursor-pointer flex-1 min-w-[170px]">
                    <input
                      type="checkbox"
                      checked={rem.enabled}
                      onChange={(e) => {
                        const next = reminders.map((item) =>
                          item.id === rem.id ? { ...item, enabled: e.target.checked } : item,
                        );
                        handleUpdateReminders(next);
                      }}
                      className="h-4 w-4 accent-[#131014] dark:accent-white shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold break-words">{info.title}</div>
                      <div className="text-[11px] text-[#6B6B76] break-words">{info.body}</div>
                    </div>
                  </label>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="time"
                      value={formatTimeValue(rem.hour, rem.minute)}
                      disabled={!rem.enabled}
                      onChange={(e) => {
                        const [h, m] = e.target.value.split(':').map(Number);
                        if (Number.isFinite(h) && Number.isFinite(m)) {
                          const next = reminders.map((item) =>
                            item.id === rem.id ? { ...item, hour: h, minute: m } : item,
                          );
                          handleUpdateReminders(next);
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#1E1E24] border border-[#EBEBF0] dark:border-white/15 text-xs font-bold tabular-nums disabled:opacity-40"
                    />
                    <button
                      type="button"
                      onClick={() => handleStartEditReminder(rem)}
                      title={tr('Editar recordatorio', 'Edit reminder')}
                      className="p-2 rounded-full text-[#6B6B76] hover:text-[#131014] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteReminder(rem.id)}
                      title={tr('Eliminar recordatorio', 'Delete reminder')}
                      className="p-2 rounded-full text-[#6B6B76] hover:text-[#E85D5D] hover:bg-red-500/10 transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {reminderStatus && (
          <p
            className={`text-xs font-medium ${
              reminderStatus.ok
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-[#E85D5D]'
            }`}
          >
            {reminderStatus.msg}
          </p>
        )}
      </section>

      <section className="rounded-card bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#F7F7F9] dark:bg-white/10 flex items-center justify-center">
              <Globe className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-bold text-base">{tr('Idioma', 'Language')}</h2>
              <p className="text-xs text-[#6B6B76]">
                {tr(
                  'Cambia el idioma de la interfaz y de las respuestas de la IA.',
                  'Changes both the app interface and AI response language.',
                )}
              </p>
            </div>
          </div>
          <LanguageSwitcher />
        </div>

        {onOpenTutorial && (
          <div className="pt-4 border-t border-black/5 dark:border-white/10 flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-[#F7F7F9] dark:bg-white/10 flex items-center justify-center">
                <PlayCircle className="h-4 w-4" />
              </div>
              <div>
                <h2 className="font-bold text-base">
                  {tr('Guía interactiva', 'Interactive guide')}
                </h2>
                <p className="text-xs text-[#6B6B76]">
                  {tr(
                    'Repasa el tour de la app, TMB/TDEE, API Key gratis y privacidad.',
                    'Review the app tour, BMR/TDEE, free API Key setup, and privacy.',
                  )}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenTutorial}
              className="px-4 py-2 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90"
            >
              <PlayCircle className="h-3.5 w-3.5" />
              {tr('Ver tutorial', 'Watch tutorial')}
            </button>
          </div>
        )}

        <div className="pt-4 border-t border-black/5 dark:border-white/10 flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="font-bold text-base">{tr('Apariencia', 'Appearance')}</h2>
            <p className="text-xs text-[#6B6B76]">
              {tr('Tema visual de la aplicación', 'Application visual theme')}
            </p>
          </div>
          <div className="inline-flex p-1 rounded-full bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10">
            {(
              [
                ['light', tr('Claro', 'Light'), Sun],
                ['dark', tr('Oscuro', 'Dark'), Moon],
                ['system', tr('Sistema', 'System'), Monitor],
              ] as Array<[ThemeMode, string, React.FC<{ className?: string }>]>
            ).map(([mode, label, Icon]) => (
              <button
                key={mode}
                onClick={() => setThemeMode(mode)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                  profile.themeMode === mode
                    ? 'bg-[#131014] text-white dark:bg-white dark:text-[#131014]'
                    : 'text-[#6B6B76]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-4 border-t border-black/5 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-sm">
              {tr('Datos Locales y Portabilidad', 'Local Data & Portability')}
            </h3>
            <p className="text-xs text-[#6B6B76]">
              {tr(
                'Exporta todo tu historial en JSON (las API Keys nunca se exportan por seguridad).',
                'Export your full history as JSON (API Keys are never exported for security).',
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleExport}
              className="px-4 py-2 rounded-full bg-[#F7F7F9] dark:bg-white/5 hover:bg-black/10 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              {platformBridge.shareJsonFile ? (
                <>
                  <Share2 className="h-3.5 w-3.5" />{' '}
                  {tr('Compartir / Exportar JSON', 'Share / Export JSON')}
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" /> {tr('Exportar JSON', 'Export JSON')}
                </>
              )}
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2 rounded-full bg-[#F7F7F9] dark:bg-white/5 hover:bg-black/10 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Upload className="h-3.5 w-3.5" /> {tr('Importar JSON', 'Import JSON')}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={handleImport}
            />
            <button
              onClick={() => {
                if (
                  window.confirm(
                    tr(
                      '¿Seguro que quieres borrar todos los registros locales? Tus API Keys se conservarán.',
                      'Are you sure you want to delete all local records? Your API Keys will be kept.',
                    ),
                  )
                ) {
                  resetAllData();
                }
              }}
              className="px-4 py-2 rounded-full bg-red-500/10 text-[#E85D5D] hover:bg-red-500/20 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Trash2 className="h-3.5 w-3.5" /> {tr('Reiniciar datos', 'Reset data')}
            </button>
          </div>
        </div>
        {importStatus && <p className="text-xs font-medium text-emerald-600">{importStatus}</p>}
      </section>
    </div>
  );
};
