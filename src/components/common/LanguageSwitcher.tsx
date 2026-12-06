import React from 'react';
import { useI18n, type AppLocale } from '../../core/i18n';

/** Inline SVG flag of Spain; emoji flags don't render consistently across WebKitGTK, Android, macOS and Windows. */
export const SpainFlagIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-3' }) => (
  <svg
    viewBox="0 0 24 16"
    className={`rounded-[2.5px] ring-1 ring-black/15 dark:ring-white/20 shrink-0 ${className}`}
    aria-hidden="true"
  >
    <rect width="24" height="16" fill="#AA151B" />
    <rect y="4" width="24" height="8" fill="#F1BF00" />
    <rect x="6" y="6" width="2.8" height="4" rx="0.8" fill="#AA151B" />
    <rect x="6.5" y="6.6" width="1.8" height="2.6" rx="0.4" fill="#F1BF00" />
    <rect x="6.9" y="7.1" width="1" height="1.6" fill="#AA151B" />
  </svg>
);

export const UkFlagIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-3' }) => (
  <svg
    viewBox="0 0 24 16"
    className={`rounded-[2.5px] overflow-hidden ring-1 ring-black/15 dark:ring-white/20 shrink-0 ${className}`}
    aria-hidden="true"
  >
    <rect width="24" height="16" fill="#012169" />
    <path d="M0,0 L24,16 M24,0 L0,16" stroke="#FFFFFF" strokeWidth="3.2" />
    <path d="M0,0 L24,16 M24,0 L0,16" stroke="#C8102E" strokeWidth="1.4" />
    <path d="M12,0 L12,16 M0,8 L24,8" stroke="#FFFFFF" strokeWidth="5.2" />
    <path d="M12,0 L12,16 M0,8 L24,8" stroke="#C8102E" strokeWidth="3" />
  </svg>
);

interface LanguageSwitcherProps {
  compact?: boolean;
  className?: string;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  compact = false,
  className = '',
}) => {
  const { locale, setLocale } = useI18n();

  const options: Array<{
    code: AppLocale;
    label: string;
    Flag: React.FC<{ className?: string }>;
  }> = [
    { code: 'es', label: 'Español', Flag: SpainFlagIcon },
    { code: 'en', label: 'English', Flag: UkFlagIcon },
  ];

  return (
    <div
      role="group"
      aria-label={locale === 'en' ? 'Language selector' : 'Selector de idioma'}
      className={`inline-flex p-1 rounded-full bg-[#F7F7F9] dark:bg-white/5 border border-[#EBEBF0] dark:border-white/10 ${className}`}
    >
      {options.map(({ code, label, Flag }) => {
        const active = locale === code;
        return (
          <button
            key={code}
            type="button"
            aria-pressed={active}
            onClick={() => setLocale(code)}
            className={`${
              compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
            } rounded-full font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap ${
              active
                ? 'bg-[#131014] text-white dark:bg-white dark:text-[#131014] shadow-sm'
                : 'text-[#6B6B76] dark:text-zinc-400 hover:text-[#131014] dark:hover:text-white'
            }`}
          >
            <Flag className={compact ? 'w-3.5 h-2.5' : 'w-4 h-3'} />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
};
