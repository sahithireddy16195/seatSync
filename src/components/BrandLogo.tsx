import React from 'react';

interface BrandLogoProps {
  variant?: 'dark' | 'light';
  size?: 'sm' | 'md';
}

export function BrandLogo({ variant = 'dark', size = 'md' }: BrandLogoProps) {
  const iconSize = size === 'sm' ? 'w-7 h-7' : 'w-8 h-8';
  const textColor = variant === 'light' ? 'text-white' : 'text-stone-900';
  const markBg = variant === 'light' ? 'bg-[#0F766E] text-white' : 'bg-[#0F766E] text-white';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <span
        aria-hidden="true"
        className={`${iconSize} rounded-lg ${markBg} inline-flex items-center justify-center shrink-0`}
      >
        <svg viewBox="0 0 28 28" className="w-4.5 h-4.5" fill="none">
          <path
            d="M5 17.5C8 11 11.5 11 14 14C16.5 17 20 17 23 10.5"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="5" cy="17.5" r="2.2" fill="currentColor" />
          <circle cx="14" cy="14" r="2.2" fill="currentColor" />
          <circle cx="23" cy="10.5" r="2.2" fill="currentColor" />
        </svg>
      </span>
      <span className={`font-display text-lg font-bold tracking-tight ${textColor}`}>
        SeatSync
      </span>
    </span>
  );
}
