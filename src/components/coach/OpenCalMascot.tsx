import React, { useId } from 'react';

export type MascotMood = 'idle' | 'thinking' | 'celebrating' | 'encouraging' | 'alert';

interface OpenCalMascotProps {
  mood?: MascotMood;
  size?: number;
  className?: string;
  animate?: boolean;
}

export const OpenCalMascot: React.FC<OpenCalMascotProps> = ({
  mood = 'idle',
  size = 64,
  className = '',
  animate = true,
}) => {
  const uid = useId().replace(/:/g, '');
  const gradId = `ocMascotRing_${uid}`;

  const starColor =
    mood === 'alert' ? '#FBBF24' : mood === 'celebrating' ? '#34D399' : '#FFFFFF';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${animate ? 'oc-float' : ''} shrink-0 select-none ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="56" y1="92" x2="96" y2="70" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="35%" stopColor="#FFFFFF" />
          <stop offset="70%" stopColor="#6EE7B7" />
          <stop offset="100%" stopColor="#34D399" />
        </linearGradient>
      </defs>

      <ellipse cx="58" cy="110" rx="28" ry="4.5" fill="currentColor" opacity="0.12" />

      <circle cx="58" cy="58" r="46" fill="#0F0F11" stroke="rgba(255,255,255,0.08)" strokeWidth="1.5" />

      <path
        d="M 88.2 74.2 A 34.5 34.5 0 1 1 88.2 41.8"
        stroke={`url(#${gradId})`}
        strokeWidth="9.5"
        strokeLinecap="round"
      />

      {mood === 'celebrating' ? (
        <>
          <path
            d="M 41 55 Q 46 49 51 55"
            stroke="#FFFFFF"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M 61 55 Q 66 49 71 55"
            stroke="#FFFFFF"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M 49 65 Q 56 72 63 65"
            stroke="#6EE7B7"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          />
        </>
      ) : mood === 'thinking' ? (
        <>
          <circle cx="48" cy="53" r="3.6" fill="#FFFFFF" />
          <circle cx="67" cy="53" r="3.6" fill="#FFFFFF" />
          <circle cx="49.2" cy="52" r="1.2" fill="#34D399" />
          <circle cx="68.2" cy="52" r="1.2" fill="#34D399" />
          <path
            d="M 51 66 Q 56 64 61 66"
            stroke="#9CA3AF"
            strokeWidth="2.8"
            strokeLinecap="round"
            fill="none"
          />
        </>
      ) : mood === 'alert' ? (
        <>
          <circle cx="46" cy="54" r="3.8" fill="#FFFFFF" className="oc-blink" />
          <circle cx="66" cy="54" r="3.8" fill="#FFFFFF" className="oc-blink" />
          <path
            d="M 51 66 L 61 66"
            stroke="#FBBF24"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </>
      ) : (
        <>
          <ellipse cx="46" cy="54" rx="3.6" ry="4.2" fill="#FFFFFF" className="oc-blink" />
          <ellipse cx="66" cy="54" rx="3.6" ry="4.2" fill="#FFFFFF" className="oc-blink" />
          <circle cx="47.2" cy="52.6" r="1.2" fill="#6EE7B7" />
          <circle cx="67.2" cy="52.6" r="1.2" fill="#6EE7B7" />
          <path
            d="M 50 65 Q 56 70 62 65"
            stroke="#FFFFFF"
            strokeWidth="2.8"
            strokeLinecap="round"
            fill="none"
          />
        </>
      )}

      <path
        d="M 93 41 Q 93 58 109 58 Q 93 58 93 75 Q 93 58 77 58 Q 93 58 93 41 Z"
        fill={starColor}
        stroke="#0F0F11"
        strokeWidth="3.5"
        strokeLinejoin="round"
        paintOrder="stroke"
        className={mood === 'thinking' ? 'animate-pulse' : ''}
      />
    </svg>
  );
};
