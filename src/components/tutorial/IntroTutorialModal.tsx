import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  SkipForward,
  X,
} from 'lucide-react';
import { useI18n } from '../../core/i18n';

interface IntroTutorialModalProps {
  open: boolean;
  mode: 'onboarding' | 'settings';
  onComplete: () => void;
  onSkip: () => void;
}

const SCENE_DURATION_MS = 11000;
const TOTAL_SCENES = 4;

export const IntroTutorialModal: React.FC<IntroTutorialModalProps> = ({
  open,
  mode,
  onComplete,
  onSkip,
}) => {
  const { tr } = useI18n();
  const [scene, setScene] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (open) {
      setScene(0);
      setPlaying(true);
      setProgress(0);
    }
  }, [open]);

  useEffect(() => {
    if (!open || !playing) return;
    const stepMs = 80;
    const increment = (stepMs / SCENE_DURATION_MS) * 100;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + increment;
        if (next >= 100) {
          if (scene < TOTAL_SCENES - 1) {
            setScene((s) => s + 1);
            return 0;
          }
          setPlaying(false);
          return 100;
        }
        return next;
      });
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [open, playing, scene]);

  if (!open) return null;

  const goToScene = (idx: number) => {
    const clamped = Math.max(0, Math.min(TOTAL_SCENES - 1, idx));
    setScene(clamped);
    setProgress(0);
  };

  const scenesMeta = [
    {
      badge: tr('Escena 1 · Tour de la app', 'Scene 1 · App Tour'),
      title: tr('Todo lo que necesitas, en un solo lugar', 'Everything you need, in one clean place'),
      caption: tr(
        'Registra comidas con foto, etiqueta nutricional, código de barras o texto; sigue tu progreso, explora tu racha anual y pide consejos a tu mascota IA cuando quieras.',
        'Log meals with a photo, nutrition label, barcode, or text; track progress, explore your yearly streak heatmap, and ask your AI mascot whenever you want.',
      ),
    },
    {
      badge: tr('Escena 2 · Conceptos simples', 'Scene 2 · Simple Concepts'),
      title: tr('¿Qué son la TMB y el TDEE?', 'What are BMR and TDEE?'),
      caption: tr(
        'Tu TMB es la energía que quema tu cuerpo en reposo absoluto. Al sumar tu actividad diaria obtienes tu TDEE, y a partir de ahí OpenCal calcula tu meta diaria exacta.',
        'Your BMR is the energy your body burns at complete rest. Adding your daily movement gives your TDEE, which OpenCal uses to calculate your exact daily calorie target.',
      ),
    },
    {
      badge: tr('Escena 3 · Paso a paso', 'Scene 3 · Step by Step'),
      title: tr('Obtén tu API Key gratuita en 20 segundos', 'Get your free API Key in 20 seconds'),
      caption: tr(
        'OpenCal no cobra suscripciones: conecta tu propia clave gratuita de Google AI Studio en 4 pasos simples (sin tarjeta de crédito) o usa OpenRouter, Groq u Ollama local.',
        'OpenCal has zero subscriptions: connect your own free Google AI Studio key in 4 simple steps (no credit card required), or use OpenRouter, Groq, or local Ollama.',
      ),
    },
    {
      badge: tr('Escena 4 · Privacidad total', 'Scene 4 · Total Privacy'),
      title: tr('Tu clave y tus datos nunca salen de tu control', 'Your key and data stay 100% under your control'),
      caption: tr(
        'Tanto si usas una clave gratuita como una API de pago, tu llave se guarda cifrada solo en tu dispositivo y viaja directo al proveedor elegido. OpenCal no tiene servidores propios.',
        'Whether you use a free or paid API key, it is stored locally on your device and connects directly over HTTPS to your chosen provider. OpenCal has zero backend servers.',
      ),
    },
  ];

  const meta = scenesMeta[scene];

  return (
    <div className="fixed inset-0 z-50 bg-[#07080C]/95 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
      <div className="w-full max-w-2xl bg-[#0C0E14] text-[#F5F7FA] border border-white/10 rounded-[28px] shadow-2xl overflow-hidden max-h-[94dvh] flex flex-col">
        <div className="px-5 pt-4 pb-2 space-y-3">
          <div className="grid grid-cols-4 gap-1.5">
            {Array.from({ length: TOTAL_SCENES }, (_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => goToScene(i)}
                aria-label={`${tr('Escena', 'Scene')} ${i + 1}`}
                className="h-1.5 rounded-full bg-white/15 overflow-hidden text-left"
              >
                <div
                  className="h-full bg-[#34D399] rounded-full transition-[width] duration-75"
                  style={{
                    width: i < scene ? '100%' : i === scene ? `${progress}%` : '0%',
                  }}
                />
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#6EE7B7]">
              {meta.badge}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (!playing && scene === TOTAL_SCENES - 1 && progress >= 100) {
                    setScene(0);
                    setProgress(0);
                    setPlaying(true);
                  } else {
                    setPlaying((p) => !p);
                  }
                }}
                className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/15 text-[11px] font-semibold inline-flex items-center gap-1 text-white/90 transition"
              >
                {playing ? (
                  <>
                    <Pause className="h-3 w-3" /> {tr('Pausa', 'Pause')}
                  </>
                ) : scene === TOTAL_SCENES - 1 && progress >= 100 ? (
                  <>
                    <RotateCcw className="h-3 w-3" /> {tr('Repetir', 'Replay')}
                  </>
                ) : (
                  <>
                    <Play className="h-3 w-3" /> {tr('Auto', 'Play')}
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onSkip}
                className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-semibold inline-flex items-center gap-1 text-zinc-200 transition"
              >
                {mode === 'settings' ? (
                  <>
                    <X className="h-3.5 w-3.5" /> {tr('Cerrar', 'Close')}
                  </>
                ) : (
                  <>
                    {tr('Saltar', 'Skip')} <SkipForward className="h-3 w-3" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        <div className="px-5 py-2 flex-1 overflow-y-auto space-y-4">
          <div
            key={`canvas-${scene}`}
            className="relative rounded-2xl border border-white/10 bg-[#080A0F] overflow-hidden p-3 sm:p-5"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.035) 1px, transparent 1px)',
              backgroundSize: '26px 26px',
            }}
          >
            {scene === 0 && (
              <svg viewBox="0 0 600 280" className="w-full h-auto max-h-[270px] block">
                <rect
                  x="195"
                  y="18"
                  width="210"
                  height="244"
                  rx="24"
                  fill="#12141C"
                  stroke="rgba(255,255,255,0.22)"
                  strokeWidth="2"
                  className="oc-draw"
                />
                <text x="215" y="44" fill="#FFFFFF" fontSize="11" fontWeight="700">
                  OpenCal
                </text>
                <rect
                  x="342"
                  y="31"
                  width="46"
                  height="18"
                  rx="9"
                  fill="rgba(251,191,36,0.16)"
                  stroke="#FBBF24"
                  strokeWidth="1.2"
                  className="oc-fade-up"
                  style={{ animationDelay: '0.25s' }}
                />
                <text x="353" y="44" fill="#FBBF24" fontSize="10" fontWeight="700">
                  🔥 12
                </text>

                <rect
                  x="212"
                  y="58"
                  width="176"
                  height="64"
                  rx="14"
                  fill="#191C26"
                  stroke="rgba(255,255,255,0.08)"
                  className="oc-fade-up"
                  style={{ animationDelay: '0.15s' }}
                />
                <text x="226" y="84" fill="#FFFFFF" fontSize="17" fontWeight="800">
                  1,420
                </text>
                <text x="226" y="100" fill="#9CA3AF" fontSize="8.5">
                  {tr('kcal restantes', 'kcal left')}
                </text>
                <circle cx="352" cy="90" r="20" stroke="rgba(255,255,255,0.12)" strokeWidth="5" fill="none" />
                <circle
                  cx="352"
                  cy="90"
                  r="20"
                  stroke="#34D399"
                  strokeWidth="5"
                  strokeLinecap="round"
                  fill="none"
                  className="oc-draw"
                  transform="rotate(-90 352 90)"
                />

                <rect x="212" y="130" width="54" height="34" rx="10" fill="#191C26" stroke="#E85D5D" strokeWidth="1" className="oc-fade-up" style={{ animationDelay: '0.35s' }} />
                <text x="223" y="150" fill="#E85D5D" fontSize="9.5" fontWeight="700">P 120g</text>
                <rect x="273" y="130" width="54" height="34" rx="10" fill="#191C26" stroke="#E89B48" strokeWidth="1" className="oc-fade-up" style={{ animationDelay: '0.45s' }} />
                <text x="284" y="150" fill="#E89B48" fontSize="9.5" fontWeight="700">C 180g</text>
                <rect x="334" y="130" width="54" height="34" rx="10" fill="#191C26" stroke="#60A5FA" strokeWidth="1" className="oc-fade-up" style={{ animationDelay: '0.55s' }} />
                <text x="346" y="150" fill="#60A5FA" fontSize="9.5" fontWeight="700">
                  {tr('G 55g', 'F 55g')}
                </text>

                <rect
                  x="212"
                  y="174"
                  width="176"
                  height="34"
                  rx="12"
                  fill="rgba(52,211,153,0.12)"
                  stroke="#34D399"
                  strokeWidth="1.2"
                  className="oc-fade-up"
                  style={{ animationDelay: '0.65s' }}
                />
                <circle cx="229" cy="191" r="9" fill="#0F0F11" stroke="#34D399" strokeWidth="2" />
                <circle cx="227" cy="190" r="1.4" fill="#FFFFFF" />
                <circle cx="231" cy="190" r="1.4" fill="#FFFFFF" />
                <text x="245" y="194" fill="#6EE7B7" fontSize="9" fontWeight="700">
                  {tr('Coach IA · Consejos', 'AI Coach · Insights')}
                </text>

                <rect x="212" y="220" width="134" height="28" rx="12" fill="#191C26" />
                <text x="224" y="238" fill="#9CA3AF" fontSize="8">
                  {tr('Inicio · Prog · Guard', 'Home · Prog · Saved')}
                </text>
                <circle
                  cx="372"
                  cy="234"
                  r="15"
                  fill="#FFFFFF"
                  className="oc-fade-up"
                  style={{ animationDelay: '0.8s' }}
                />
                <text x="366.5" y="239" fill="#0F0F11" fontSize="17" fontWeight="800">
                  +
                </text>

                <g className="oc-fade-up" style={{ animationDelay: '0.3s' }}>
                  <path d="M 155 88 L 208 88" stroke="#34D399" strokeWidth="1.5" strokeDasharray="3 3" />
                  <circle cx="208" cy="88" r="3" fill="#34D399" />
                  <text x="148" y="84" textAnchor="end" fill="#FFFFFF" fontSize="11" fontWeight="700">
                    {tr('Dashboard diario', 'Daily Dashboard')}
                  </text>
                  <text x="148" y="99" textAnchor="end" fill="#9CA3AF" fontSize="9.5">
                    {tr('Calorías, macros y agua', 'Calories, macros & water')}
                  </text>
                </g>

                <g className="oc-fade-up" style={{ animationDelay: '0.7s' }}>
                  <path d="M 155 191 L 208 191" stroke="#6EE7B7" strokeWidth="1.5" strokeDasharray="3 3" />
                  <circle cx="208" cy="191" r="3" fill="#6EE7B7" />
                  <text x="148" y="187" textAnchor="end" fill="#6EE7B7" fontSize="11" fontWeight="700">
                    {tr('Mascota IA', 'AI Mascot')}
                  </text>
                  <text x="148" y="202" textAnchor="end" fill="#9CA3AF" fontSize="9.5">
                    {tr('7d / 30d / 1 año bajo demanda', '7d / 30d / 1y on demand')}
                  </text>
                </g>

                <g className="oc-fade-up" style={{ animationDelay: '0.45s' }}>
                  <path d="M 392 40 L 444 40" stroke="#FBBF24" strokeWidth="1.5" strokeDasharray="3 3" />
                  <circle cx="392" cy="40" r="3" fill="#FBBF24" />
                  <text x="452" y="37" fill="#FBBF24" fontSize="11" fontWeight="700">
                    {tr('Mapa anual (🔥)', 'Yearly Heatmap (🔥)')}
                  </text>
                  <text x="452" y="51" fill="#9CA3AF" fontSize="9.5">
                    {tr('Toca la racha para verlo', 'Tap streak to inspect')}
                  </text>
                </g>

                <g className="oc-fade-up" style={{ animationDelay: '0.85s' }}>
                  <path d="M 390 234 L 444 234" stroke="#60A5FA" strokeWidth="1.5" strokeDasharray="3 3" />
                  <circle cx="390" cy="234" r="3" fill="#60A5FA" />
                  <text x="452" y="229" fill="#60A5FA" fontSize="11" fontWeight="700">
                    {tr('Botón + Captura', '+ Capture Button')}
                  </text>
                  <text x="452" y="244" fill="#9CA3AF" fontSize="9.5">
                    {tr('Foto · Etiqueta · Código · Texto', 'Photo · Label · Barcode · Text')}
                  </text>
                </g>
              </svg>
            )}

            {scene === 1 && (
              <svg viewBox="0 0 600 280" className="w-full h-auto max-h-[270px] block">
                <text
                  x="300"
                  y="34"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="14"
                  fontWeight="700"
                  className="oc-fade-up"
                >
                  {tr('TMB  +  Actividad diaria  =  TDEE', 'BMR  +  Daily Activity  =  TDEE')}
                </text>

                <rect x="52" y="64" width="496" height="44" rx="12" fill="rgba(255,255,255,0.06)" />
                <rect
                  x="52"
                  y="64"
                  width="326"
                  height="44"
                  rx="12"
                  fill="rgba(96,165,250,0.28)"
                  stroke="#60A5FA"
                  strokeWidth="2"
                  className="oc-bar-grow"
                />
                <text x="215" y="84" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="800" className="oc-fade-up" style={{ animationDelay: '0.25s' }}>
                  {tr('TMB (En reposo) · ~1,650 kcal', 'BMR (At rest) · ~1,650 kcal')}
                </text>
                <text x="215" y="99" textAnchor="middle" fill="#93C5FD" fontSize="9" className="oc-fade-up" style={{ animationDelay: '0.35s' }}>
                  {tr('Respirar, órganos y metabolismo base', 'Breathing, organs & base metabolism')}
                </text>

                <rect
                  x="382"
                  y="64"
                  width="166"
                  height="44"
                  rx="12"
                  fill="rgba(52,211,153,0.25)"
                  stroke="#34D399"
                  strokeWidth="2"
                  className="oc-bar-grow"
                  style={{ animationDelay: '0.45s' }}
                />
                <text x="465" y="84" textAnchor="middle" fill="#FFFFFF" fontSize="11.5" fontWeight="800" className="oc-fade-up" style={{ animationDelay: '0.65s' }}>
                  {tr('+ Movimiento', '+ Movement')}
                </text>
                <text x="465" y="99" textAnchor="middle" fill="#6EE7B7" fontSize="9" className="oc-fade-up" style={{ animationDelay: '0.7s' }}>
                  {tr('Caminar y entrenar', 'Walking & workouts')}
                </text>

                <path
                  d="M 52 118 L 52 128 L 548 128 L 548 118"
                  stroke="rgba(255,255,255,0.45)"
                  strokeWidth="1.5"
                  fill="none"
                  className="oc-draw"
                  style={{ animationDelay: '0.6s' }}
                />
                <text
                  x="300"
                  y="147"
                  textAnchor="middle"
                  fill="#6EE7B7"
                  fontSize="12"
                  fontWeight="800"
                  className="oc-fade-up"
                  style={{ animationDelay: '0.8s' }}
                >
                  {tr(
                    'TDEE = Tu gasto diario total (~2,200 kcal)',
                    'TDEE = Your total daily energy burn (~2,200 kcal)',
                  )}
                </text>

                <g className="oc-fade-up" style={{ animationDelay: '1s' }}>
                  <rect x="44" y="172" width="156" height="82" rx="16" fill="rgba(248,113,113,0.12)" stroke="#F87171" strokeWidth="1.5" />
                  <text x="122" y="196" textAnchor="middle" fill="#FCA5A5" fontSize="11.5" fontWeight="800">
                    {tr('Perder peso', 'Lose weight')}
                  </text>
                  <text x="122" y="216" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="700">
                    TDEE − 400 kcal
                  </text>
                  <text x="122" y="236" textAnchor="middle" fill="#9CA3AF" fontSize="9.5">
                    {tr('Déficit sostenible', 'Sustainable deficit')}
                  </text>
                </g>

                <g className="oc-fade-up" style={{ animationDelay: '1.15s' }}>
                  <rect x="222" y="172" width="156" height="82" rx="16" fill="rgba(52,211,153,0.12)" stroke="#34D399" strokeWidth="1.5" />
                  <text x="300" y="196" textAnchor="middle" fill="#6EE7B7" fontSize="11.5" fontWeight="800">
                    {tr('Mantener', 'Maintain')}
                  </text>
                  <text x="300" y="216" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="700">
                    = TDEE
                  </text>
                  <text x="300" y="236" textAnchor="middle" fill="#9CA3AF" fontSize="9.5">
                    {tr('Equilibrio exacto', 'Exact balance')}
                  </text>
                </g>

                <g className="oc-fade-up" style={{ animationDelay: '1.3s' }}>
                  <rect x="400" y="172" width="156" height="82" rx="16" fill="rgba(96,165,250,0.12)" stroke="#60A5FA" strokeWidth="1.5" />
                  <text x="478" y="196" textAnchor="middle" fill="#93C5FD" fontSize="11.5" fontWeight="800">
                    {tr('Ganar músculo', 'Gain muscle')}
                  </text>
                  <text x="478" y="216" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="700">
                    TDEE + 300 kcal
                  </text>
                  <text x="478" y="236" textAnchor="middle" fill="#9CA3AF" fontSize="9.5">
                    {tr('Superávit limpio', 'Lean surplus')}
                  </text>
                </g>
              </svg>
            )}

            {scene === 2 && (
              <svg viewBox="0 0 600 280" className="w-full h-auto max-h-[270px] block">
                <path
                  d="M 162 84 L 296 84 M 444 128 L 444 152 L 156 152 L 156 172 M 162 214 L 296 214"
                  stroke="rgba(52,211,153,0.45)"
                  strokeWidth="2"
                  strokeDasharray="5 4"
                  fill="none"
                  className="oc-draw"
                />

                <g className="oc-fade-up" style={{ animationDelay: '0.1s' }}>
                  <rect x="34" y="34" width="246" height="92" rx="18" fill="#141720" stroke="#60A5FA" strokeWidth="1.6" />
                  <circle cx="62" cy="62" r="14" fill="rgba(96,165,250,0.2)" stroke="#60A5FA" strokeWidth="1.5" />
                  <text x="62" y="66" textAnchor="middle" fill="#93C5FD" fontSize="11" fontWeight="800">1</text>
                  <text x="86" y="61" fill="#FFFFFF" fontSize="12" fontWeight="800">
                    {tr('Abre Google AI Studio', 'Open Google AI Studio')}
                  </text>
                  <text x="86" y="79" fill="#60A5FA" fontSize="10" fontFamily="monospace">
                    aistudio.google.com/apikey
                  </text>
                  <text x="50" y="106" fill="#9CA3AF" fontSize="9.5">
                    {tr('Te dejamos el enlace directo en OpenCal.', 'Direct link built right inside OpenCal.')}
                  </text>
                </g>

                <g className="oc-fade-up" style={{ animationDelay: '0.4s' }}>
                  <rect x="320" y="34" width="246" height="92" rx="18" fill="#141720" stroke="rgba(255,255,255,0.25)" strokeWidth="1.6" />
                  <circle cx="348" cy="62" r="14" fill="rgba(255,255,255,0.12)" stroke="#FFFFFF" strokeWidth="1.5" />
                  <text x="348" y="66" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="800">2</text>
                  <text x="372" y="61" fill="#FFFFFF" fontSize="12" fontWeight="800">
                    {tr('Inicia sesión con Google', 'Sign in with Google')}
                  </text>
                  <text x="372" y="79" fill="#9CA3AF" fontSize="10">
                    {tr('Usa tu cuenta normal de Gmail.', 'Use your regular Google account.')}
                  </text>
                  <text x="336" y="106" fill="#6EE7B7" fontSize="9.5" fontWeight="600">
                    {tr('✓ Sin tarjeta de crédito', '✓ No credit card needed')}
                  </text>
                </g>

                <g className="oc-fade-up" style={{ animationDelay: '0.75s' }}>
                  <rect x="34" y="164" width="246" height="92" rx="18" fill="#141720" stroke="#FBBF24" strokeWidth="1.6" />
                  <circle cx="62" cy="192" r="14" fill="rgba(251,191,36,0.2)" stroke="#FBBF24" strokeWidth="1.5" />
                  <text x="62" y="196" textAnchor="middle" fill="#FDE68A" fontSize="11" fontWeight="800">3</text>
                  <text x="86" y="191" fill="#FFFFFF" fontSize="12" fontWeight="800">
                    {tr('Pulsa "Create API Key"', 'Click "Create API Key"')}
                  </text>
                  <rect x="86" y="203" width="128" height="22" rx="11" fill="#2563EB" />
                  <text x="150" y="218" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="700">
                    + Create API Key
                  </text>
                  <text x="50" y="242" fill="#9CA3AF" fontSize="9.5">
                    {tr('Se genera al instante una clave AIzaSy...', 'Instantly generates an AIzaSy... key.')}
                  </text>
                </g>

                <g className="oc-fade-up" style={{ animationDelay: '1.1s' }}>
                  <rect x="320" y="164" width="246" height="92" rx="18" fill="rgba(52,211,153,0.12)" stroke="#34D399" strokeWidth="1.8" />
                  <circle cx="348" cy="192" r="14" fill="rgba(52,211,153,0.25)" stroke="#34D399" strokeWidth="1.5" />
                  <text x="348" y="196" textAnchor="middle" fill="#6EE7B7" fontSize="11" fontWeight="800">4</text>
                  <text x="372" y="191" fill="#FFFFFF" fontSize="12" fontWeight="800">
                    {tr('Copia y pega en OpenCal', 'Copy & paste in OpenCal')}
                  </text>
                  <rect x="372" y="203" width="172" height="22" rx="8" fill="#0B0D12" stroke="rgba(255,255,255,0.15)" />
                  <text x="382" y="217" fill="#6EE7B7" fontSize="9.5" fontFamily="monospace">
                    AIzaSy••••••••••••••
                  </text>
                  <text x="336" y="242" fill="#6EE7B7" fontSize="9.5" fontWeight="600">
                    {tr('¡Listo! Ya puedes escanear comidas.', 'Done! You are ready to scan meals.')}
                  </text>
                </g>
              </svg>
            )}

            {scene === 3 && (
              <svg viewBox="0 0 600 280" className="w-full h-auto max-h-[270px] block">
                <path
                  d="M 196 100 L 404 100"
                  stroke="#34D399"
                  strokeWidth="3"
                  strokeLinecap="round"
                  className="oc-draw"
                />
                <path
                  d="M 196 100 L 404 100"
                  stroke="#A7F3D0"
                  strokeWidth="1.5"
                  strokeDasharray="6 8"
                />
                <g className="oc-fade-up" style={{ animationDelay: '0.4s' }}>
                  <rect x="242" y="74" width="116" height="24" rx="12" fill="#064E3B" stroke="#34D399" strokeWidth="1.2" />
                  <text x="300" y="90" textAnchor="middle" fill="#A7F3D0" fontSize="9.5" fontWeight="700">
                    🔒 HTTPS {tr('Directo', 'Direct')}
                  </text>
                </g>

                <g className="oc-fade-up" style={{ animationDelay: '0.1s' }}>
                  <rect x="26" y="42" width="170" height="116" rx="20" fill="#141720" stroke="#FFFFFF" strokeWidth="1.8" />
                  <text x="111" y="72" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="800">
                    {tr('Tu Dispositivo', 'Your Device')}
                  </text>
                  <text x="111" y="90" textAnchor="middle" fill="#9CA3AF" fontSize="9.5">
                    OpenCal (PC / Android)
                  </text>
                  <rect x="44" y="104" width="134" height="36" rx="10" fill="rgba(52,211,153,0.14)" stroke="#34D399" strokeWidth="1" />
                  <text x="111" y="121" textAnchor="middle" fill="#6EE7B7" fontSize="9.5" fontWeight="700">
                    {tr('Bóveda Local 🔒', 'Local Vault 🔒')}
                  </text>
                  <text x="111" y="134" textAnchor="middle" fill="#9CA3AF" fontSize="8.5">
                    {tr('SQLite + Clave privada', 'SQLite + Private Key')}
                  </text>
                </g>

                <g className="oc-fade-up" style={{ animationDelay: '0.3s' }}>
                  <rect x="404" y="42" width="170" height="116" rx="20" fill="#141720" stroke="#60A5FA" strokeWidth="1.8" />
                  <text x="489" y="72" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="800">
                    {tr('Proveedor Elegido', 'Chosen Provider')}
                  </text>
                  <text x="489" y="92" textAnchor="middle" fill="#93C5FD" fontSize="9.5" fontWeight="600">
                    Gemini · OpenRouter · Groq
                  </text>
                  <text x="489" y="108" textAnchor="middle" fill="#9CA3AF" fontSize="9">
                    OpenAI · Claude · Ollama
                  </text>
                  <rect x="424" y="120" width="130" height="22" rx="11" fill="rgba(96,165,250,0.15)" />
                  <text x="489" y="134" textAnchor="middle" fill="#93C5FD" fontSize="8.5" fontWeight="700">
                    {tr('Gratis o de pago · Seguro', 'Free or paid · Safe')}
                  </text>
                </g>

                <g className="oc-fade-up" style={{ animationDelay: '0.7s' }}>
                  <rect
                    x="184"
                    y="176"
                    width="232"
                    height="46"
                    rx="14"
                    fill="rgba(248,113,113,0.08)"
                    stroke="rgba(248,113,113,0.45)"
                    strokeWidth="1.4"
                    strokeDasharray="4 4"
                  />
                  <text x="300" y="196" textAnchor="middle" fill="#FCA5A5" fontSize="10.5" fontWeight="800">
                    ✕ {tr('Sin servidores de OpenCal', 'Zero OpenCal Servers')}
                  </text>
                  <text x="300" y="212" textAnchor="middle" fill="#9CA3AF" fontSize="9">
                    {tr(
                      'Nadie intercepta, almacena ni vende tu API Key',
                      'Nobody intercepts, stores, or sells your API Key',
                    )}
                  </text>
                </g>

                <g className="oc-fade-up" style={{ animationDelay: '1s' }}>
                  <text x="300" y="254" textAnchor="middle" fill="#6EE7B7" fontSize="10" fontWeight="600">
                    {tr(
                      '✓ 100% seguro para claves gratis y de pago   ·   ✓ Excluida de respaldos JSON',
                      '✓ 100% safe for free & paid keys   ·   ✓ Never included in JSON backups',
                    )}
                  </text>
                </g>
              </svg>
            )}
          </div>

          <div className="space-y-1.5 px-1">
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white flex items-center gap-2">
              {scene === 3 && <ShieldCheck className="h-5 w-5 text-[#34D399] shrink-0" />}
              <span>{meta.title}</span>
            </h2>
            <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">{meta.caption}</p>
          </div>
        </div>

        <div className="px-5 py-4 border-t border-white/10 bg-[#0A0C11] flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={scene === 0}
            onClick={() => goToScene(scene - 1)}
            className="px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/15 disabled:opacity-30 text-xs font-semibold inline-flex items-center gap-1.5 text-white transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {tr('Anterior', 'Previous')}
          </button>

          <div className="flex items-center gap-1.5">
            {Array.from({ length: TOTAL_SCENES }, (_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => goToScene(i)}
                aria-label={`${tr('Ir a escena', 'Go to scene')} ${i + 1}`}
                className={`h-2 rounded-full transition-all ${
                  i === scene ? 'w-6 bg-[#34D399]' : 'w-2 bg-white/25 hover:bg-white/45'
                }`}
              />
            ))}
          </div>

          {scene < TOTAL_SCENES - 1 ? (
            <button
              type="button"
              onClick={() => goToScene(scene + 1)}
              className="px-5 py-2.5 rounded-full bg-white text-[#0C0E14] text-xs font-bold hover:opacity-90 inline-flex items-center gap-1.5 transition"
            >
              {tr('Siguiente', 'Next')}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onComplete}
              className="px-5 py-2.5 rounded-full bg-[#34D399] text-[#071510] text-xs font-extrabold hover:opacity-95 inline-flex items-center gap-1.5 transition"
            >
              {mode === 'onboarding'
                ? tr('Empezar configuración', 'Start setup')
                : tr('¡Entendido!', 'Got it!')}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
