import type { BarcodeProduct } from '../../types/domain';
import type { AppLocale } from '../i18n';
import { platformBridge } from '../platform/webLocalStorage';

export function computeBarcodeHealthScore(
  product: {
    nutriscoreGrade?: string;
    novaGroup?: number;
    proteinPer100g: number;
    fiberPer100g: number;
    sugarPer100g: number;
    fatPer100g: number;
    sodiumMgPer100g: number;
  },
  locale: AppLocale = 'es',
): { score: number; reason: string } {
  const isEn = locale === 'en';
  const grade = product.nutriscoreGrade?.toLowerCase();
  const nutriMap: Record<string, number> = { a: 9, b: 8, c: 6, d: 4, e: 2 };
  const notes: string[] = [];

  let score: number;
  if (grade && nutriMap[grade] !== undefined) {
    score = nutriMap[grade];
    notes.push(`Nutri-Score ${grade.toUpperCase()}`);
  } else {
    score = 7;
    if (product.proteinPer100g >= 12) {
      score += 1;
      notes.push(isEn ? 'good protein content' : 'buen aporte de proteína');
    }
    if (product.fiberPer100g >= 5) {
      score += 1;
      notes.push(isEn ? 'high fiber' : 'alto en fibra');
    }
    if (product.sugarPer100g >= 25) {
      score -= 2;
      notes.push(isEn ? 'very high sugar' : 'muy alto en azúcar');
    } else if (product.sugarPer100g >= 15) {
      score -= 1;
      notes.push(isEn ? 'high sugar' : 'alto en azúcar');
    }
    if (product.sodiumMgPer100g >= 1000) {
      score -= 2;
      notes.push(isEn ? 'very high sodium' : 'muy alto en sodio');
    } else if (product.sodiumMgPer100g >= 600) {
      score -= 1;
      notes.push(isEn ? 'high sodium' : 'alto en sodio');
    }
    if (product.fatPer100g >= 20 && product.proteinPer100g < 10) {
      score -= 1;
      notes.push(isEn ? 'high fat density' : 'alta densidad grasa');
    }
  }

  if (product.novaGroup === 4) {
    score -= 1;
    notes.push(isEn ? 'ultra-processed (NOVA 4)' : 'ultraprocesado (NOVA 4)');
  } else if (product.novaGroup === 1) {
    score += 1;
    notes.push(isEn ? 'minimally processed (NOVA 1)' : 'mínimamente procesado (NOVA 1)');
  }

  const finalScore = Math.max(1, Math.min(10, Math.round(score)));
  const reason =
    notes.length > 0
      ? `Open Food Facts: ${notes.join(' · ')}.`
      : isEn
        ? 'Evaluated using Open Food Facts nutritional profile.'
        : 'Evaluado con perfil nutricional de Open Food Facts.';

  return { score: finalScore, reason };
}

export async function lookupBarcodeOpenFoodFacts(
  rawBarcode: string,
  locale: AppLocale = 'es',
): Promise<BarcodeProduct> {
  const isEn = locale === 'en';
  const barcode = rawBarcode.replace(/\D/g, '');
  if (barcode.length < 6) {
    throw new Error(
      isEn
        ? 'Enter a valid barcode (EAN/UPC of at least 6 digits).'
        : 'Ingresa un código de barras válido (EAN/UPC de al menos 6 dígitos).',
    );
  }

  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json?fields=product_name,product_name_es,product_name_en,brands,serving_quantity,nutriments,nutriscore_grade,nova_group,image_front_small_url`;
  const res = await platformBridge.httpFetch(url);
  if (!res.ok) {
    throw new Error(
      isEn
        ? `Could not query Open Food Facts (HTTP ${res.status}).`
        : `No se pudo consultar Open Food Facts (HTTP ${res.status}).`,
    );
  }

  const data = await res.json();
  if (data.status !== 1 || !data.product) {
    throw new Error(
      isEn
        ? `Product ${barcode} was not found in Open Food Facts. You can scan its nutrition label in the "Label" tab.`
        : `Producto ${barcode} no encontrado en Open Food Facts. Puedes escanear su etiqueta nutricional en la pestaña "Etiqueta".`,
    );
  }

  const p = data.product;
  const n = p.nutriments ?? {};
  const name = isEn
    ? p.product_name_en || p.product_name || p.product_name_es || `Product ${barcode}`
    : p.product_name_es || p.product_name || p.product_name_en || `Producto ${barcode}`;
  const servingSizeG = Number(p.serving_quantity) > 0 ? Number(p.serving_quantity) : 100;

  const kcalPer100g = Number(n['energy-kcal_100g'] ?? n['energy-kcal'] ?? 0);
  const proteinPer100g = Number(n['proteins_100g'] ?? 0);
  const carbsPer100g = Number(n['carbohydrates_100g'] ?? 0);
  const fatPer100g = Number(n['fat_100g'] ?? 0);
  const fiberPer100g = Number(n['fiber_100g'] ?? 0);
  const sugarPer100g = Number(n['sugars_100g'] ?? 0);
  const sodiumG = Number(n['sodium_100g'] ?? (n['salt_100g'] ? Number(n['salt_100g']) / 2.5 : 0));
  const sodiumMgPer100g = Math.round(sodiumG * 1000);
  const nutriscoreGrade =
    typeof p.nutriscore_grade === 'string' && /^[a-e]$/i.test(p.nutriscore_grade)
      ? p.nutriscore_grade.toLowerCase()
      : undefined;
  const novaGroup =
    Number(p.nova_group) >= 1 && Number(p.nova_group) <= 4 ? Number(p.nova_group) : undefined;

  const health = computeBarcodeHealthScore(
    {
      nutriscoreGrade,
      novaGroup,
      proteinPer100g,
      fiberPer100g,
      sugarPer100g,
      fatPer100g,
      sodiumMgPer100g,
    },
    locale,
  );

  return {
    barcode,
    productName: p.brands ? `${name} (${p.brands.split(',')[0].trim()})` : name,
    brand: p.brands,
    servingSizeG,
    kcalPer100g,
    proteinPer100g,
    carbsPer100g,
    fatPer100g,
    fiberPer100g,
    sugarPer100g,
    sodiumMgPer100g,
    nutriscoreGrade,
    novaGroup,
    healthScore: health.score,
    healthScoreReason: health.reason,
    imageUrl: p.image_front_small_url,
    fetchedAt: new Date().toISOString(),
  };
}
