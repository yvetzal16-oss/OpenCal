export interface CompressedImageResult {
  base64: string; // Raw base64 without data:image/... prefix
  mimeType: 'image/jpeg' | 'image/webp';
  dataUrl: string;
  thumbDataUrl: string;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
    img.src = src;
  });
}

function renderResized(
  img: HTMLImageElement,
  maxSide: number,
  mimeType: 'image/jpeg' | 'image/webp',
  quality: number,
): string {
  const ratio = Math.min(1, maxSide / Math.max(img.width, img.height));
  const targetW = Math.max(1, Math.round(img.width * ratio));
  const targetH = Math.max(1, Math.round(img.height * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D no disponible.');
  ctx.drawImage(img, 0, 0, targetW, targetH);
  return canvas.toDataURL(mimeType, quality);
}

/** Redraws via canvas to strip EXIF/GPS metadata, resizes to maxPx, and generates a 256px thumbnail. */
export async function compressImageFile(
  fileOrBlob: Blob,
  maxPx = 1024,
  quality = 0.82,
): Promise<CompressedImageResult> {
  const objectUrl = URL.createObjectURL(fileOrBlob);
  try {
    const img = await loadImageElement(objectUrl);
    // JPEG has universal support across Gemini, OpenAI, Anthropic, and local Ollama Vision
    const mimeType: 'image/jpeg' = 'image/jpeg';
    const dataUrl = renderResized(img, maxPx, mimeType, quality);
    const thumbDataUrl = renderResized(img, 256, mimeType, 0.72);
    const base64 = dataUrl.split(',')[1] ?? '';
    return { base64, mimeType, dataUrl, thumbDataUrl };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function extractBase64FromDataUrl(dataUrl: string): {
  base64: string;
  mimeType: 'image/jpeg' | 'image/webp' | 'image/png';
} {
  const [header, base64 = ''] = dataUrl.split(',');
  if (header?.includes('image/webp')) return { base64, mimeType: 'image/webp' };
  if (header?.includes('image/png')) return { base64, mimeType: 'image/png' };
  return { base64, mimeType: 'image/jpeg' };
}
