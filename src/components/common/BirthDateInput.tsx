import React, { useMemo } from 'react';
import { getMonthOptions, useI18n } from '../../core/i18n';
import { AppSelect } from './AppSelect';

interface BirthDateInputProps {
  value: string; // YYYY-MM-DD
  onChange: (isoDate: string) => void;
  compact?: boolean;
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

function parseIso(value: string): { year: number; month: number; day: number } {
  const parts = value.split('-').map(Number);
  if (parts.length === 3 && parts[0] >= 1900 && parts[1] >= 1 && parts[1] <= 12 && parts[2] >= 1) {
    return { year: parts[0], month: parts[1], day: parts[2] };
  }
  return { year: 1996, month: 5, day: 15 };
}

function formatIso(year: number, month: number, day: number): string {
  const clampedDay = Math.min(day, daysInMonth(year, month));
  return `${year}-${String(month).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export const BirthDateInput: React.FC<BirthDateInputProps> = ({
  value,
  onChange,
  compact = false,
}) => {
  const { locale, tr } = useI18n();
  const { year, month, day } = parseIso(value);
  const currentYear = new Date().getFullYear();

  const monthOptions = useMemo(() => getMonthOptions(locale), [locale]);

  const yearOptions = useMemo(() => {
    const arr: Array<{ value: string; label: string }> = [];
    for (let y = currentYear; y >= 1940; y--) {
      arr.push({ value: String(y), label: String(y) });
    }
    return arr;
  }, [currentYear]);

  const maxDay = daysInMonth(year, month);
  const dayOptions = useMemo(() => {
    const arr: Array<{ value: string; label: string }> = [];
    for (let d = 1; d <= maxDay; d++) {
      arr.push({ value: String(d), label: String(d) });
    }
    return arr;
  }, [maxDay]);

  const btnCls = compact ? 'py-2 px-2.5 text-xs sm:text-sm' : 'py-3';

  return (
    <div className="grid grid-cols-12 gap-2">
      <div className="col-span-3">
        <AppSelect
          value={String(Math.min(day, maxDay))}
          onChange={(d) => onChange(formatIso(year, month, Number(d)))}
          options={dayOptions}
          placeholder={tr('Día', 'Day')}
          buttonClassName={btnCls}
        />
      </div>
      <div className="col-span-5">
        <AppSelect
          value={String(month)}
          onChange={(m) => onChange(formatIso(year, Number(m), day))}
          options={monthOptions}
          placeholder={tr('Mes', 'Month')}
          buttonClassName={btnCls}
        />
      </div>
      <div className="col-span-4">
        <AppSelect
          value={String(year)}
          onChange={(y) => onChange(formatIso(Number(y), month, day))}
          options={yearOptions}
          placeholder={tr('Año', 'Year')}
          buttonClassName={btnCls}
        />
      </div>
    </div>
  );
};
