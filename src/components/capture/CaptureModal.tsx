import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import {
  Barcode,
  Camera,
  FileText,
  Image as ImageIcon,
  Loader2,
  PenLine,
  ScanLine,
  Sparkles,
  Upload,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import type { MealCategory } from '../../types/domain';
import { getLocalizedProviderName } from '../../core/ai';
import { useI18n } from '../../core/i18n';
import { platformBridge } from '../../core/platform/webLocalStorage';
import { useAppStore } from '../../store/useAppStore';
import { AppSelect } from '../common/AppSelect';

const BARCODE_FORMATS = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.ITF,
];

type CaptureTab = 'scan_food' | 'food_label' | 'barcode' | 'text' | 'manual';

interface CaptureModalProps {
  open: boolean;
  initialFile?: File | null;
  onClose: () => void;
  onOpenSettings: () => void;
  onMealOpened?: (mealId: string) => void;
}

export const CaptureModal: React.FC<CaptureModalProps> = ({
  open,
  initialFile,
  onClose,
  onOpenSettings,
  onMealOpened,
}) => {
  const {
    analyzePhotoMeal,
    analyzeTextMeal,
    logBarcodeMeal,
    logManualMeal,
    getActiveProvider,
  } = useAppStore();
  const { locale, tr } = useI18n();

  const [tab, setTab] = useState<CaptureTab>('scan_food');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [foodDescription, setFoodDescription] = useState('');
  const [userContext, setUserContext] = useState('');
  const [textDescription, setTextDescription] = useState('');
  const [barcode, setBarcode] = useState('');
  const [barcodeLoading, setBarcodeLoading] = useState(false);
  const [barcodeCamActive, setBarcodeCamActive] = useState(false);
  const [barcodeDecodingImg, setBarcodeDecodingImg] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [manualName, setManualName] = useState('');
  const [manualCategory, setManualCategory] = useState<MealCategory>('lunch');
  const [manualKcal, setManualKcal] = useState(400);
  const [manualP, setManualP] = useState(30);
  const [manualC, setManualC] = useState(40);
  const [manualF, setManualF] = useState(12);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const barcodeFileInputRef = useRef<HTMLInputElement>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  const { config, apiKey } = getActiveProvider();
  const hasAIReady = Boolean(apiKey.trim()) || config.provider === 'openai_compatible';

  useEffect(() => {
    if (open && initialFile) {
      setTab('scan_food');
      setSelectedFile(initialFile);
    }
  }, [open, initialFile]);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  const stopBarcodeCamera = async () => {
    const inst = scannerRef.current;
    scannerRef.current = null;
    setBarcodeCamActive(false);
    if (inst) {
      try {
        if (inst.isScanning) {
          await inst.stop();
        }
        inst.clear();
      } catch {
        // Ignore cleanup errors
      }
    }
  };

  useEffect(() => {
    if (!open || tab !== 'barcode') {
      stopBarcodeCamera();
    }
    return () => {
      stopBarcodeCamera();
    };
  }, [open, tab]);

  useEffect(() => {
    if (!open) return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            if (tab === 'barcode') {
              decodeBarcodeFromFile(blob);
            } else {
              setSelectedFile(blob);
              if (tab !== 'food_label') setTab('scan_food');
              setError(null);
            }
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tab]);

  if (!open) return null;

  const resetAndClose = () => {
    stopBarcodeCamera();
    setSelectedFile(null);
    setFoodDescription('');
    setUserContext('');
    setTextDescription('');
    setBarcode('');
    setError(null);
    onClose();
  };

  const handlePhotoSubmit = async (useDemo = false) => {
    if (!selectedFile) {
      setError(
        tr(
          'Selecciona, arrastra o pega (Ctrl+V) una imagen primero.',
          'Select, drag, or paste (Ctrl+V) an image first.',
        ),
      );
      return;
    }
    if (tab === 'scan_food' && !foodDescription.trim()) {
      setError(
        tr(
          'Indica brevemente qué hay en la imagen antes de analizar.',
          'Briefly describe what is in the image before analyzing.',
        ),
      );
      return;
    }
    setError(null);
    await analyzePhotoMeal({
      file: selectedFile,
      mode: tab === 'food_label' ? 'food_label' : 'scan_food',
      foodDescription: tab === 'scan_food' ? foodDescription.trim() : undefined,
      userContext: userContext.trim() || undefined,
      useDemo,
    });
    resetAndClose();
  };

  const handleTextSubmit = async (useDemo = false) => {
    if (!textDescription.trim()) {
      setError(
        tr(
          'Describe tu comida (ej. "2 huevos revueltos con 1 pan integral y café con leche").',
          'Describe your meal (e.g. "2 scrambled eggs with 1 whole wheat toast and coffee with milk").',
        ),
      );
      return;
    }
    setError(null);
    await analyzeTextMeal({
      description: textDescription.trim(),
      sourceType: 'text',
      useDemo,
    });
    resetAndClose();
  };

  const handleBarcodeSubmit = async (codeOverride?: string) => {
    const value = (codeOverride ?? barcode).trim();
    if (!value) {
      setError(tr('Ingresa un código de barras EAN o UPC.', 'Enter an EAN or UPC barcode.'));
      return;
    }
    setError(null);
    setBarcodeLoading(true);
    try {
      const meal = await logBarcodeMeal(value);
      resetAndClose();
      onMealOpened?.(meal.id);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr('No se pudo consultar el código de barras.', 'Could not look up the barcode.'),
      );
    } finally {
      setBarcodeLoading(false);
    }
  };

  const decodeBarcodeFromFile = async (file: File) => {
    setError(null);
    setBarcodeDecodingImg(true);
    try {
      const tempScanner = new Html5Qrcode('opencal-barcode-file-reader', {
        formatsToSupport: BARCODE_FORMATS,
        verbose: false,
      });
      const decoded = await tempScanner.scanFile(file, false);
      tempScanner.clear();
      const clean = decoded.replace(/\D/g, '') || decoded.trim();
      setBarcode(clean);
      await handleBarcodeSubmit(clean);
    } catch {
      setError(
        tr(
          'No se detectó un código de barras legible en esa imagen. Prueba acercar más el código, mejorar la luz o escribir los números manualmente.',
          'No readable barcode was detected in that image. Try getting closer, improving lighting, or typing the digits manually.',
        ),
      );
    } finally {
      setBarcodeDecodingImg(false);
    }
  };

  const startBarcodeCamera = async () => {
    setError(null);
    setBarcodeCamActive(true);
    await new Promise((r) => setTimeout(r, 60));
    try {
      const scanner = new Html5Qrcode('opencal-barcode-camera', {
        formatsToSupport: BARCODE_FORMATS,
        verbose: false,
      });
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 260, height: 110 } },
        async (decodedText) => {
          const clean = decodedText.replace(/\D/g, '') || decodedText.trim();
          await stopBarcodeCamera();
          setBarcode(clean);
          await handleBarcodeSubmit(clean);
        },
        () => {},
      );
    } catch (err) {
      await stopBarcodeCamera();
      setError(
        err instanceof Error
          ? tr(
              `No se pudo abrir la cámara (${err.message}). Puedes subir una foto del código o escribirlo.`,
              `Could not open camera (${err.message}). You can upload a photo of the barcode or type it manually.`,
            )
          : tr('No se pudo acceder a la webcam.', 'Could not access webcam.'),
      );
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName.trim()) {
      setError(tr('Escribe un nombre para la comida.', 'Enter a meal name.'));
      return;
    }
    const id = await logManualMeal({
      mealName: manualName.trim(),
      mealCategory: manualCategory,
      calories: manualKcal,
      proteinG: manualP,
      carbsG: manualC,
      fatG: manualF,
    });
    setManualName('');
    resetAndClose();
    onMealOpened?.(id);
  };

  const handleCaptureNativePhoto = async () => {
    if (!platformBridge.capturePhoto) return;
    try {
      const file = await platformBridge.capturePhoto();
      if (file) {
        setSelectedFile(file);
        setError(null);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr('No se pudo abrir la cámara nativa.', 'Could not open native camera.'),
      );
    }
  };

  const handlePickPhotoImage = async () => {
    if (platformBridge.pickImageFile) {
      try {
        const file = await platformBridge.pickImageFile();
        if (file) {
          setSelectedFile(file);
          setError(null);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : tr(
                'No se pudo abrir el explorador de archivos del sistema.',
                'Could not open system file picker.',
              ),
        );
      }
      return;
    }
    fileInputRef.current?.click();
  };

  const handlePickBarcodeImage = async () => {
    if (platformBridge.pickImageFile) {
      try {
        const file = await platformBridge.pickImageFile();
        if (file) {
          await decodeBarcodeFromFile(file);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : tr(
                'No se pudo abrir el explorador de archivos del sistema.',
                'Could not open system file picker.',
              ),
        );
      }
      return;
    }
    barcodeFileInputRef.current?.click();
  };

  const handleNativeBarcodeScan = async () => {
    if (!platformBridge.scanBarcodeNative) return;
    setError(null);
    setBarcodeLoading(true);
    try {
      const code = await platformBridge.scanBarcodeNative();
      if (code) {
        setBarcode(code);
        await handleBarcodeSubmit(code);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr(
              'No se pudo iniciar el escáner ML Kit. Puedes usar "Leer desde imagen" o escribir el código.',
              'Could not start ML Kit scanner. You can use "Read from gallery" or type the barcode.',
            ),
      );
    } finally {
      setBarcodeLoading(false);
    }
  };

  const handleInputFocusScroll = (e: React.FocusEvent<HTMLElement>) => {
    const el = e.currentTarget;
    window.setTimeout(() => {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 260);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      setSelectedFile(file);
      setError(null);
    }
  };

  const activeProviderShort =
    config.provider === 'gemini'
      ? 'Gemini'
      : config.provider === 'openrouter'
        ? 'OpenRouter'
        : config.provider === 'groq'
          ? 'Groq'
          : config.provider === 'openai_compatible'
            ? 'Ollama'
            : config.provider === 'openai'
              ? 'OpenAI'
              : 'Claude';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-xl bg-white dark:bg-[#16161A] border border-[#EBEBF0] dark:border-white/10 rounded-t-[28px] sm:rounded-[28px] shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col">
        <div className="px-6 pt-5 pb-3 flex items-center justify-between border-b border-black/5 dark:border-white/10">
          <div className="min-w-0 pr-2">
            <h2 className="text-lg font-extrabold tracking-tight">
              {tr('Registrar comida', 'Log meal')}
            </h2>
            <p className="text-xs text-[#6B6B76] truncate">
              {tr('Motor activo:', 'Active engine:')}{' '}
              <span className="font-semibold">
                {getLocalizedProviderName(config.provider, locale)}
              </span>{' '}
              ({config.modelName})
            </p>
          </div>
          <button
            onClick={resetAndClose}
            className="h-9 w-9 rounded-full bg-[#F7F7F9] dark:bg-white/10 flex items-center justify-center hover:bg-black/10 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-6 pt-3 pb-2 flex gap-1.5 overflow-x-auto">
          {(
            [
              ['scan_food', tr('Foto', 'Photo'), Camera],
              ['food_label', tr('Etiqueta', 'Label'), ScanLine],
              ['barcode', tr('Código', 'Barcode'), Barcode],
              ['text', tr('Texto', 'Text'), FileText],
              ['manual', tr('Manual', 'Manual'), PenLine],
            ] as Array<[CaptureTab, string, React.FC<{ className?: string }>]>
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => {
                setTab(id);
                setError(null);
              }}
              className={`px-3.5 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition ${
                tab === id
                  ? 'bg-[#131014] text-white dark:bg-white dark:text-[#131014]'
                  : 'bg-[#F7F7F9] dark:bg-white/5 text-[#6B6B76] hover:text-[#131014] dark:hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="p-6 pb-10 overflow-y-auto overscroll-contain space-y-4">
          {!hasAIReady && (tab === 'scan_food' || tab === 'food_label' || tab === 'text') && (
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs flex items-center justify-between gap-3">
              <span className="text-amber-800 dark:text-amber-300">
                {tr(
                  'Aún no has pegado tu API Key gratuita de Gemini. Puedes configurarla ahora o usar el',
                  "You haven't added your free Gemini API Key yet. Set it up now or try",
                )}{' '}
                <strong>{tr('Modo Demo', 'Demo Mode')}</strong>.
              </span>
              <button
                onClick={() => {
                  resetAndClose();
                  onOpenSettings();
                }}
                className="shrink-0 px-3 py-1.5 rounded-full bg-[#131014] text-white dark:bg-white dark:text-[#131014] font-semibold"
              >
                {tr('Configurar', 'Configure')}
              </button>
            </div>
          )}

          {(tab === 'scan_food' || tab === 'food_label') && (
            <div className="space-y-4">
              {platformBridge.capturePhoto && (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleCaptureNativePhoto}
                    className="py-3 px-4 rounded-2xl bg-[#131014] dark:bg-white text-white dark:text-[#131014] text-xs font-semibold inline-flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition"
                  >
                    <Camera className="h-4 w-4" />
                    {tr('Tomar foto', 'Take photo')}
                  </button>
                  <button
                    type="button"
                    onClick={handlePickPhotoImage}
                    className="py-3 px-4 rounded-2xl bg-[#F7F7F9] dark:bg-white/10 border border-[#EBEBF0] dark:border-white/15 text-xs font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition"
                  >
                    <ImageIcon className="h-4 w-4" />
                    {tr('Galería', 'Gallery')}
                  </button>
                </div>
              )}

              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDrop}
                onClick={platformBridge.capturePhoto ? handleCaptureNativePhoto : handlePickPhotoImage}
                className="relative cursor-pointer rounded-2xl border-2 border-dashed border-black/15 dark:border-white/15 bg-[#F7F7F9] dark:bg-white/5 hover:border-[#131014] dark:hover:border-white/40 transition overflow-hidden min-h-[180px] flex flex-col items-center justify-center p-4 text-center"
              >
                {previewUrl ? (
                  <>
                    <img
                      src={previewUrl}
                      alt={tr('Vista previa', 'Preview')}
                      className="max-h-60 rounded-xl object-contain"
                    />
                    <span className="mt-2 text-[11px] text-[#6B6B76]">
                      {tr(
                        'Clic o arrastra otra imagen para reemplazar',
                        'Click or drag another image to replace',
                      )}
                    </span>
                  </>
                ) : (
                  <div className="space-y-2 py-4">
                    <div className="mx-auto h-12 w-12 rounded-2xl bg-white dark:bg-[#16161A] shadow-sm flex items-center justify-center">
                      {tab === 'food_label' ? (
                        <ScanLine className="h-6 w-6" />
                      ) : (
                        <Upload className="h-6 w-6" />
                      )}
                    </div>
                    <div className="font-semibold text-sm">
                      {tab === 'food_label'
                        ? tr(
                            'Sube o pega la foto de la tabla nutricional',
                            'Upload or paste a photo of the nutrition label',
                          )
                        : tr(
                            'Arrastra una foto, haz clic o presiona Ctrl+V',
                            'Drag a photo, click, or press Ctrl+V',
                          )}
                    </div>
                    <p className="text-xs text-[#6B6B76] max-w-xs mx-auto">
                      {tab === 'food_label'
                        ? tr(
                            'OCR exacto por IA para leer calorías, macros, fibra, azúcar y sodio.',
                            'Accurate AI OCR to read calories, macros, fiber, sugar, and sodium.',
                          )
                        : tr(
                            'Se comprimirá localmente a 1024px sin metadatos GPS antes de enviarse a tu API.',
                            'Compressed locally to 1024px with GPS metadata stripped before sending to your API.',
                          )}
                    </p>
                  </div>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setSelectedFile(f);
                      setError(null);
                    }
                  }}
                />
              </div>

              {tab === 'scan_food' ? (
                <div className="space-y-3.5">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-[#131014] dark:text-[#F5F5F7]">
                      {tr('¿Qué hay en la imagen?', "What's in the image?")}{' '}
                      <span className="text-[#E85D5D]">{tr('(Obligatorio)', '(Required)')}</span>
                    </span>
                    <input
                      type="text"
                      required
                      placeholder={tr(
                        'Ej. "Arroz blanco, pollo a la plancha, frijoles y ensalada" (no necesitas medidas exactas)',
                        'e.g. "White rice, grilled chicken, beans, and salad" (no exact weights needed)',
                      )}
                      value={foodDescription}
                      onFocus={handleInputFocusScroll}
                      onChange={(e) => {
                        setFoodDescription(e.target.value);
                        if (error) setError(null);
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 text-sm focus:outline-none focus:ring-2 focus:ring-[#131014] dark:focus:ring-white"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-[#6B6B76]">
                      {tr(
                        'Medidas o ingredientes ocultos (Opcional)',
                        'Exact amounts or hidden ingredients (Optional)',
                      )}
                    </span>
                    <input
                      type="text"
                      placeholder={tr(
                        'Ej. "Cocinado con 1 cda de aceite, sin aceite (airfryer), leche descremada, 200g de pollo"',
                        'e.g. "Cooked with 1 tbsp olive oil, oil-free airfryer, skim milk, 200g chicken"',
                      )}
                      value={userContext}
                      onFocus={handleInputFocusScroll}
                      onChange={(e) => setUserContext(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 text-sm focus:outline-none focus:ring-2 focus:ring-[#131014] dark:focus:ring-white"
                    />
                    <span className="block text-[11px] text-[#6B6B76]">
                      {tr(
                        'Solo si conoces medidas exactas o ingredientes/aceites/salsas que no se ven a simple vista.',
                        'Only if you know exact weights or hidden oils/sauces not visible in the photo.',
                      )}
                    </span>
                  </label>
                </div>
              ) : (
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#6B6B76]">
                    {tr(
                      'Nota opcional sobre la etiqueta (ej. cuántas porciones comiste)',
                      'Optional note about the label (e.g. how many servings you ate)',
                    )}
                  </span>
                  <input
                    type="text"
                    placeholder={tr(
                      'Ej. "Comí medio paquete" o "2 porciones"',
                      'e.g. "Ate half the pack" or "2 servings"',
                    )}
                    value={userContext}
                    onFocus={handleInputFocusScroll}
                    onChange={(e) => setUserContext(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 text-sm focus:outline-none focus:ring-2 focus:ring-[#131014] dark:focus:ring-white"
                  />
                </label>
              )}

              {tab === 'scan_food' && selectedFile && !foodDescription.trim() && (
                <p className="text-[11px] text-amber-700 dark:text-amber-300 font-medium">
                  {tr(
                    'Escribe qué alimentos hay en la foto para habilitar el análisis.',
                    'Type what foods are in the photo to enable analysis.',
                  )}
                </p>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  disabled={
                    !selectedFile ||
                    !hasAIReady ||
                    (tab === 'scan_food' && !foodDescription.trim())
                  }
                  onClick={() => handlePhotoSubmit(false)}
                  className="flex-1 py-3.5 px-5 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] font-semibold text-sm hover:opacity-90 disabled:opacity-40 inline-flex items-center justify-center gap-2"
                >
                  <Sparkles className="h-4 w-4" />
                  {tr(`Analizar con ${activeProviderShort}`, `Analyze with ${activeProviderShort}`)}
                </button>
                {selectedFile && !hasAIReady && (
                  <button
                    disabled={tab === 'scan_food' && !foodDescription.trim()}
                    onClick={() => handlePhotoSubmit(true)}
                    className="py-3.5 px-5 rounded-full bg-emerald-600 text-white font-semibold text-sm hover:opacity-90 disabled:opacity-40 inline-flex items-center gap-1.5"
                  >
                    <ImageIcon className="h-4 w-4" />
                    {tr('Probar Demo', 'Try Demo')}
                  </button>
                )}
              </div>
            </div>
          )}

          {tab === 'barcode' && (
            <div className="space-y-4">
              <p className="text-xs text-[#6B6B76]">
                {tr(
                  'Consulta directa y gratuita a Open Food Facts (0 tokens de IA, con caché offline y Health Score real). Escanea con cámara, sube/pega una foto del código o escríbelo manualmente.',
                  'Direct, free lookup on Open Food Facts (0 AI tokens, offline cache, and real Health Score). Scan with camera, upload/paste a barcode photo, or enter it manually.',
                )}
              </p>

              {platformBridge.scanBarcodeNative ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={barcodeLoading}
                    onClick={handleNativeBarcodeScan}
                    className="w-full py-3.5 px-4 rounded-2xl bg-[#131014] dark:bg-white text-white dark:text-[#131014] text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition disabled:opacity-50"
                  >
                    {barcodeLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ScanLine className="h-4 w-4" />
                    )}
                    {tr('Escanear código (ML Kit)', 'Scan barcode (ML Kit)')}
                  </button>
                  <button
                    type="button"
                    disabled={barcodeDecodingImg}
                    onClick={handlePickBarcodeImage}
                    className="w-full py-2.5 px-3.5 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 hover:border-black/20 text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {barcodeDecodingImg ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ImageIcon className="h-4 w-4" />
                    )}
                    {tr('Leer código desde galería', 'Read barcode from gallery')}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => (barcodeCamActive ? stopBarcodeCamera() : startBarcodeCamera())}
                    className={`py-2.5 px-3.5 rounded-2xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition ${
                      barcodeCamActive
                        ? 'bg-red-500/10 border-red-500/25 text-[#E85D5D]'
                        : 'bg-[#F7F7F9] dark:bg-white/5 border-[#EBEBF0] dark:border-white/10 hover:border-black/20'
                    }`}
                  >
                    {barcodeCamActive ? (
                      <>
                        <VideoOff className="h-4 w-4" /> {tr('Detener cámara', 'Stop camera')}
                      </>
                    ) : (
                      <>
                        <Video className="h-4 w-4" /> {tr('Escanear con webcam', 'Scan with webcam')}
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={barcodeDecodingImg}
                    onClick={handlePickBarcodeImage}
                    className="py-2.5 px-3.5 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 hover:border-black/20 text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {barcodeDecodingImg ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ImageIcon className="h-4 w-4" />
                    )}
                    {tr('Leer desde imagen', 'Read from image')}
                  </button>
                </div>
              )}
              <input
                ref={barcodeFileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) decodeBarcodeFromFile(f);
                  e.target.value = '';
                }}
              />

              {barcodeCamActive && (
                <div className="rounded-2xl overflow-hidden border border-[#EBEBF0] dark:border-white/15 bg-black">
                  <div id="opencal-barcode-camera" className="w-full" />
                </div>
              )}

              <div id="opencal-barcode-file-reader" className="hidden" />

              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder={tr('Ej. 3017620422003', 'e.g. 3017620422003')}
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleBarcodeSubmit()}
                  className="flex-1 px-4 py-3 rounded-xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#131014]"
                />
                <button
                  disabled={barcodeLoading}
                  onClick={() => handleBarcodeSubmit()}
                  className="px-5 py-3 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] font-semibold text-sm inline-flex items-center gap-2 disabled:opacity-50"
                >
                  {barcodeLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Barcode className="h-4 w-4" />}
                  {tr('Buscar', 'Search')}
                </button>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="text-[#6B6B76] self-center">
                  {tr('Ejemplos rápidos:', 'Quick examples:')}
                </span>
                <button
                  type="button"
                  onClick={() => handleBarcodeSubmit('3017620422003')}
                  className="px-3 py-1 rounded-full bg-[#F7F7F9] dark:bg-white/5 hover:bg-black/10 font-medium"
                >
                  Nutella (3017620422003)
                </button>
                <button
                  type="button"
                  onClick={() => handleBarcodeSubmit('5449000131805')}
                  className="px-3 py-1 rounded-full bg-[#F7F7F9] dark:bg-white/5 hover:bg-black/10 font-medium"
                >
                  Coca-Cola Zero (5449000131805)
                </button>
              </div>
            </div>
          )}

          {tab === 'text' && (
            <div className="space-y-4">
              <textarea
                rows={4}
                placeholder={tr(
                  'Describe lo que comiste con lenguaje natural. Ej: "Desayuné 3 huevos revueltos con 1 cucharadita de mantequilla, 2 tortillas de maíz y medio aguacate."',
                  'Describe what you ate in plain language. e.g. "I had 3 scrambled eggs with 1 tsp butter, 2 corn tortillas, and half an avocado."',
                )}
                value={textDescription}
                onFocus={handleInputFocusScroll}
                onChange={(e) => setTextDescription(e.target.value)}
                className="w-full p-4 rounded-2xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 text-sm focus:outline-none focus:ring-2 focus:ring-[#131014] dark:focus:ring-white resize-none"
              />
              <div className="flex gap-2">
                <button
                  disabled={!textDescription.trim() || !hasAIReady}
                  onClick={() => handleTextSubmit(false)}
                  className="flex-1 py-3.5 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] font-semibold text-sm disabled:opacity-40 inline-flex items-center justify-center gap-2"
                >
                  <Sparkles className="h-4 w-4" />
                  {tr('Calcular con IA', 'Estimate with AI')}
                </button>
                {!hasAIReady && (
                  <button
                    disabled={!textDescription.trim()}
                    onClick={() => handleTextSubmit(true)}
                    className="py-3.5 px-5 rounded-full bg-emerald-600 text-white font-semibold text-sm disabled:opacity-40"
                  >
                    {tr('Probar Demo', 'Try Demo')}
                  </button>
                )}
              </div>
            </div>
          )}

          {tab === 'manual' && (
            <form onSubmit={handleManualSubmit} className="space-y-4">
              <div className="grid sm:grid-cols-3 gap-3">
                <label className="sm:col-span-2 space-y-1">
                  <span className="text-xs font-semibold text-[#6B6B76]">
                    {tr('Nombre de la comida', 'Meal name')}
                  </span>
                  <input
                    type="text"
                    required
                    placeholder={tr(
                      'Ej. Batido de proteína con avena',
                      'e.g. Protein shake with oats',
                    )}
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 text-sm"
                  />
                </label>
                <div className="space-y-1">
                  <span className="text-xs font-semibold text-[#6B6B76] block">
                    {tr('Categoría', 'Category')}
                  </span>
                  <AppSelect
                    value={manualCategory}
                    onChange={(val) => setManualCategory(val as MealCategory)}
                    options={[
                      { value: 'breakfast', label: tr('Desayuno', 'Breakfast') },
                      { value: 'lunch', label: tr('Almuerzo', 'Lunch') },
                      { value: 'dinner', label: tr('Cena', 'Dinner') },
                      { value: 'snack', label: tr('Snack', 'Snack') },
                      { value: 'drink', label: tr('Bebida', 'Drink') },
                    ]}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#6B6B76]">
                    {tr('Calorías', 'Calories')}
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={manualKcal}
                    onChange={(e) => setManualKcal(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 font-bold tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#E85D5D]">
                    {tr('Proteína (g)', 'Protein (g)')}
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={manualP}
                    onChange={(e) => setManualP(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 font-bold tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#E89B48]">
                    {tr('Carbos (g)', 'Carbs (g)')}
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={manualC}
                    onChange={(e) => setManualC(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 font-bold tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#4A90E2]">
                    {tr('Grasas (g)', 'Fat (g)')}
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={manualF}
                    onChange={(e) => setManualF(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 font-bold tabular-nums"
                  />
                </label>
              </div>
              <button
                type="submit"
                className="w-full py-3.5 rounded-full bg-[#131014] dark:bg-white text-white dark:text-[#131014] font-semibold text-sm"
              >
                {tr('Guardar comida manual', 'Save manual meal')}
              </button>
            </form>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 text-[#E85D5D] text-xs font-medium">
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
