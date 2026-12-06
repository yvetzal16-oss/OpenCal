import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface AppSelectOption {
  value: string;
  label: string;
  description?: string;
  group?: string;
}

interface AppSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: AppSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  buttonClassName?: string;
}

/**
 * Custom select used instead of native <select>: WebKitGTK renders native
 * popups white-on-white in dark mode. Also wraps long labels instead of
 * truncating and supports an optional description line per option.
 */
export const AppSelect: React.FC<AppSelectProps> = ({
  value,
  onChange,
  options,
  placeholder = 'Select...',
  disabled = false,
  className = '',
  buttonClassName = '',
}) => {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((opt) => opt.value === value);

  const groupedSections = useMemo(() => {
    const hasAnyGroup = options.some((o) => Boolean(o.group));
    if (!hasAnyGroup) return [{ group: undefined as string | undefined, items: options }];
    const map = new Map<string, AppSelectOption[]>();
    for (const opt of options) {
      const g = opt.group ?? '';
      const arr = map.get(g) ?? [];
      arr.push(opt);
      map.set(g, arr);
    }
    return Array.from(map.entries()).map(([group, items]) => ({
      group: group || undefined,
      items,
    }));
  }, [options]);

  useEffect(() => {
    if (!open) return;

    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      setOpenUp(spaceBelow < 260 && rect.top > 260);
    }

    const onClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', onClickOutside);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>('[data-selected="true"]');
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [open]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`w-full px-3.5 py-2.5 rounded-xl bg-[#F7F7F9] dark:bg-[#1E1E24] border border-[#EBEBF0] dark:border-white/15 text-[#131014] dark:text-[#F5F5F7] text-sm font-semibold flex items-center justify-between gap-2 text-left transition hover:border-black/20 dark:hover:border-white/25 focus:outline-none focus:ring-2 focus:ring-[#131014] dark:focus:ring-white disabled:opacity-50 disabled:cursor-not-allowed ${buttonClassName}`}
      >
        <span className="min-w-0 flex-1 whitespace-normal break-words leading-snug">
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#6B6B76] dark:text-zinc-400 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          ref={listRef}
          role="listbox"
          className={`absolute left-0 right-0 z-50 max-h-72 overflow-y-auto rounded-2xl bg-white dark:bg-[#1E1E24] border border-[#EBEBF0] dark:border-white/15 shadow-xl p-1.5 space-y-1 ${
            openUp ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          {groupedSections.map((section, sIdx) => (
            <div key={section.group ?? `sec-${sIdx}`} className="space-y-0.5">
              {section.group && (
                <div className="px-2.5 pt-1.5 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-[#6B6B76] dark:text-zinc-400">
                  {section.group}
                </div>
              )}
              {section.items.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    data-selected={isSelected ? 'true' : 'false'}
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`w-full px-3 py-2.5 rounded-xl text-left text-xs sm:text-sm flex items-start justify-between gap-2.5 transition ${
                      isSelected
                        ? 'bg-[#131014] text-white dark:bg-white dark:text-[#131014] font-semibold'
                        : 'text-[#131014] dark:text-[#F5F5F7] hover:bg-[#F7F7F9] dark:hover:bg-white/10'
                    }`}
                  >
                    <div className="min-w-0 flex-1 whitespace-normal break-words leading-snug">
                      <span className="block">{opt.label}</span>
                      {opt.description && (
                        <span
                          className={`block text-[11px] font-normal leading-snug mt-0.5 ${
                            isSelected
                              ? 'text-white/75 dark:text-[#131014]/75'
                              : 'text-[#6B6B76] dark:text-zinc-400'
                          }`}
                        >
                          {opt.description}
                        </span>
                      )}
                    </div>
                    {isSelected && <Check className="h-3.5 w-3.5 shrink-0 mt-0.5" />}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
