import React, { useEffect, useState } from 'react';

interface DecimalInputProps {
  value: number;
  onChangeValue: (num: number) => void;
  min?: number;
  max?: number;
  allowDecimal?: boolean;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
  onFocus?: (e: React.FocusEvent<HTMLInputElement>) => void;
}

/**
 * String-backed numeric input that lets users freely erase the entire field
 * and type decimal numbers using either "." or "," without bouncing back to a default.
 * Validates & clamps on blur while also emitting valid numbers live.
 */
export const DecimalInput: React.FC<DecimalInputProps> = ({
  value,
  onChangeValue,
  min = 0,
  max = 99999,
  allowDecimal = true,
  disabled = false,
  placeholder,
  className = '',
  autoFocus = false,
  onFocus,
}) => {
  const [raw, setRaw] = useState<string>(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setRaw(String(value));
    }
  }, [value, focused]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.target.value;
    const pattern = allowDecimal ? /^[0-9]*[.,]?[0-9]*$/ : /^[0-9]*$/;
    if (!pattern.test(next)) return;

    setRaw(next);
    if (next === '' || next === '.' || next === ',') return;

    const normalized = Number(next.replace(',', '.'));
    if (Number.isFinite(normalized) && normalized >= min && normalized <= max) {
      onChangeValue(normalized);
    }
  };

  const handleBlur = () => {
    setFocused(false);
    const trimmed = raw.trim().replace(',', '.');
    const parsed = Number(trimmed);
    if (!trimmed || !Number.isFinite(parsed)) {
      setRaw(String(value));
      return;
    }
    const clamped = Math.max(min, Math.min(max, parsed));
    const finalNum = allowDecimal ? Number(clamped.toFixed(2)) : Math.round(clamped);
    setRaw(String(finalNum));
    if (finalNum !== value) {
      onChangeValue(finalNum);
    }
  };

  return (
    <input
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      autoFocus={autoFocus}
      disabled={disabled}
      placeholder={placeholder}
      value={raw}
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onChange={handleChange}
      onBlur={handleBlur}
      className={className}
    />
  );
};
