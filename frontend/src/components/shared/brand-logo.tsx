import React from 'react';
import { cn } from '@/lib/utils';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'default' | 'light';
  showText?: boolean;
  className?: string;
}

export function BrandLogo({
  size = 'md',
  variant = 'default',
  showText = true,
  className,
}: BrandLogoProps) {
  const iconDims =
    size === 'sm' ? 'h-7 w-7' : size === 'lg' ? 'h-12 w-12' : 'h-8 w-8';
  const textSize =
    size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn(iconDims, 'shrink-0 drop-shadow-xs')}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="notebookAiGrad" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1E3A8A" />
            <stop offset="55%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#4F46E5" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="36" height="36" rx="10" fill="url(#notebookAiGrad)" />
        {/* Notebook cover spine + page lines */}
        <rect x="9" y="9" width="18" height="22" rx="3" fill="#FAF8F4" fillOpacity="0.96" />
        <rect x="9" y="9" width="4" height="22" rx="1.5" fill="#93C5FD" />
        <path d="M16 15H24M16 19.5H23M16 24H21" stroke="#334155" strokeWidth="1.6" strokeLinecap="round" />
        {/* AI Sparkle & Nib accent */}
        <path
          d="M29.5 7.5L30.8 11.2L34.5 12.5L30.8 13.8L29.5 17.5L28.2 13.8L24.5 12.5L28.2 11.2L29.5 7.5Z"
          fill="#FDE68A"
        />
        <circle cx="31" cy="27.5" r="2.2" fill="#FDE68A" />
      </svg>

      {showText && (
        <div className="flex items-center">
          <span
            className={cn(
              'font-serif font-semibold tracking-tight',
              textSize,
              variant === 'light' ? 'text-white' : 'text-foreground'
            )}
          >
            Notebook
          </span>
          <span
            className={cn(
              'ml-1.5 rounded px-1.5 py-0.5 text-[10px] font-semibold',
              variant === 'light'
                ? 'bg-white/20 text-white'
                : 'bg-primary/10 text-primary'
            )}
          >
            AI
          </span>
        </div>
      )}
    </div>
  );
}
