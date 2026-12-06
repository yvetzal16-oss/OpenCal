import { useAppStore } from '../../store/useAppStore';

export type AppLocale = 'es' | 'en';

export const LOCALE_STORAGE_REF = 'opencal_locale_v1';

export function normalizeLocale(raw?: string | null): AppLocale {
  if (raw && raw.toLowerCase().startsWith('en')) return 'en';
  return 'es';
}

export function detectSystemLocale(): AppLocale {
  if (typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language.toLowerCase().startsWith('en') ? 'en' : 'es';
  }
  return 'es';
}

export function pickLang(locale: AppLocale, es: string, en: string): string {
  return locale === 'en' ? en : es;
}

export function getWeekdayLabels(locale: AppLocale): string[] {
  return locale === 'en'
    ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    : ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
}

export function getMonthOptions(locale: AppLocale): Array<{ value: string; label: string }> {
  const names =
    locale === 'en'
      ? [
          'January',
          'February',
          'March',
          'April',
          'May',
          'June',
          'July',
          'August',
          'September',
          'October',
          'November',
          'December',
        ]
      : [
          'Enero',
          'Febrero',
          'Marzo',
          'Abril',
          'Mayo',
          'Junio',
          'Julio',
          'Agosto',
          'Septiembre',
          'Octubre',
          'Noviembre',
          'Diciembre',
        ];
  return names.map((label, idx) => ({ value: String(idx + 1), label }));
}

export function getBmiCategoryLabel(
  category: 'underweight' | 'healthy' | 'overweight' | 'obese',
  locale: AppLocale,
): string {
  if (locale === 'en') {
    switch (category) {
      case 'underweight':
        return 'Underweight';
      case 'healthy':
        return 'Healthy';
      case 'overweight':
        return 'Overweight';
      case 'obese':
        return 'Obese';
    }
  }
  switch (category) {
    case 'underweight':
      return 'Bajo peso';
    case 'healthy':
      return 'Saludable';
    case 'overweight':
      return 'Sobrepeso';
    case 'obese':
      return 'Obesidad';
  }
}

export function formatLocalizedDate(isoDate: string, locale: AppLocale): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3) return isoDate;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  try {
    return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'es-ES', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(dt);
  } catch {
    return isoDate;
  }
}

export function useI18n() {
  const locale = useAppStore((s) => s.locale);
  const setLocale = useAppStore((s) => s.setLocale);
  const isEn = locale === 'en';
  const tr = (es: string, en: string) => (isEn ? en : es);

  return { locale, setLocale, isEn, tr };
}
