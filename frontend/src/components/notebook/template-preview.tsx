'use client';

import React from 'react';
import { cn } from '@/lib/utils';

interface TemplatePatternProps {
  patternType: string;
  paperBg?: string;
  className?: string;
  compact?: boolean;
}

export function TemplatePatternSvg({
  patternType,
  paperBg = '#FAF8F4',
  className,
  compact = false,
}: TemplatePatternProps) {
  const step = compact ? 14 : 24;

  return (
    <div
      className={cn('relative overflow-hidden select-none', className)}
      style={{ backgroundColor: paperBg }}
    >
      <svg className="h-full w-full" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id={`dots-${patternType}-${compact}`} width={step} height={step} patternUnits="userSpaceOnUse">
            <circle cx={step / 2} cy={step / 2} r={compact ? 0.9 : 1.15} fill="#CBD5E1" />
          </pattern>
          <pattern id={`grid-${patternType}-${compact}`} width={step} height={step} patternUnits="userSpaceOnUse">
            <path
              d={`M ${step} 0 L 0 0 0 ${step}`}
              fill="none"
              stroke="#E2E8F0"
              strokeWidth="0.8"
            />
          </pattern>
          <pattern id={`eng-${compact}`} width={step * 4} height={step * 4} patternUnits="userSpaceOnUse">
            <path
              d={`M ${step} 0 V ${step * 4} M ${step * 2} 0 V ${step * 4} M ${step * 3} 0 V ${step * 4} M 0 ${step} H ${step * 4} M 0 ${step * 2} H ${step * 4} M 0 ${step * 3} H ${step * 4}`}
              stroke="#E2E8F0"
              strokeWidth="0.5"
              fill="none"
            />
            <path
              d={`M ${step * 4} 0 L 0 0 0 ${step * 4}`}
              fill="none"
              stroke="#94A3B8"
              strokeWidth="0.9"
            />
          </pattern>
          <pattern id={`iso-${compact}`} width={step} height={step * 1.732} patternUnits="userSpaceOnUse">
            <path
              d={`M 0 0 L ${step} ${step * 1.732} M ${step} 0 L 0 ${step * 1.732} M 0 ${step * 0.866} H ${step}`}
              stroke="#E2E8F0"
              strokeWidth="0.6"
              fill="none"
            />
          </pattern>
          <pattern id={`hex-${compact}`} width={28} height={24} patternUnits="userSpaceOnUse">
            <polygon
              points="14,1 26,7 26,17 14,23 2,17 2,7"
              fill="none"
              stroke="#CBD5E1"
              strokeWidth="0.7"
            />
          </pattern>
        </defs>

        {patternType === 'dots' && (
          <rect width="100%" height="100%" fill={`url(#dots-${patternType}-${compact})`} />
        )}
        {patternType === 'grid' && (
          <rect width="100%" height="100%" fill={`url(#grid-${patternType}-${compact})`} />
        )}
        {patternType === 'engineering-grid' && (
          <rect width="100%" height="100%" fill={`url(#eng-${compact})`} />
        )}
        {patternType === 'isometric' && (
          <rect width="100%" height="100%" fill={`url(#iso-${compact})`} />
        )}
        {patternType === 'hex-grid' && (
          <rect width="100%" height="100%" fill={`url(#hex-${compact})`} />
        )}

        {(patternType === 'ruled' ||
          patternType === 'college-ruled' ||
          patternType === 'wide-ruled') && (
          <g>
            {Array.from({ length: 48 }).map((_, i) => {
              const spacing =
                patternType === 'college-ruled'
                  ? compact
                    ? 9
                    : 22
                  : patternType === 'wide-ruled'
                    ? compact
                      ? 14
                      : 34
                    : compact
                      ? 11
                      : 28;
              const y = (compact ? 14 : 56) + i * spacing;
              return (
                <line
                  key={i}
                  x1="0"
                  y1={y}
                  x2="100%"
                  y2={y}
                  stroke="#CBD5E1"
                  strokeWidth="0.8"
                />
              );
            })}
            <line
              x1={compact ? '16%' : '72'}
              y1="0"
              x2={compact ? '16%' : '72'}
              y2="100%"
              stroke="#FCA5A5"
              strokeWidth="1.1"
            />
          </g>
        )}

        {patternType === 'cornell' && (
          <g>
            <line x1="0" y1="14%" x2="100%" y2="14%" stroke="#94A3B8" strokeWidth="1.2" />
            <line x1="28%" y1="14%" x2="28%" y2="82%" stroke="#94A3B8" strokeWidth="1.2" />
            <line x1="0" y1="82%" x2="100%" y2="82%" stroke="#94A3B8" strokeWidth="1.2" />
            {Array.from({ length: 24 }).map((_, i) => (
              <line
                key={i}
                x1="28%"
                y1={`${18 + i * 3}%`}
                x2="96%"
                y2={`${18 + i * 3}%`}
                stroke="#E2E8F0"
                strokeWidth="0.7"
              />
            ))}
          </g>
        )}

        {patternType === 'music-staff' && (
          <g>
            {Array.from({ length: compact ? 5 : 10 }).map((_, staffIdx) => {
              const base = (compact ? 12 : 60) + staffIdx * (compact ? 22 : 95);
              return [0, 1, 2, 3, 4].map((line) => (
                <line
                  key={`${staffIdx}-${line}`}
                  x1="6%"
                  y1={base + line * (compact ? 3 : 8)}
                  x2="94%"
                  y2={base + line * (compact ? 3 : 8)}
                  stroke="#94A3B8"
                  strokeWidth="0.8"
                />
              ));
            })}
          </g>
        )}

        {patternType === 'kanban' && (
          <g>
            <line x1="33.3%" y1="10%" x2="33.3%" y2="94%" stroke="#CBD5E1" strokeWidth="1.2" />
            <line x1="66.6%" y1="10%" x2="66.6%" y2="94%" stroke="#CBD5E1" strokeWidth="1.2" />
          </g>
        )}

        {patternType === 'two-column' && (
          <line x1="50%" y1="8%" x2="50%" y2="94%" stroke="#CBD5E1" strokeWidth="1.2" strokeDasharray="4 4" />
        )}

        {patternType === 'planner-weekly' && (
          <g>
            {[1, 2, 3].map((col) => (
              <line
                key={col}
                x1={`${col * 25}%`}
                y1="10%"
                x2={`${col * 25}%`}
                y2="92%"
                stroke="#CBD5E1"
                strokeWidth="0.9"
              />
            ))}
            <line x1="4%" y1="51%" x2="96%" y2="51%" stroke="#CBD5E1" strokeWidth="0.9" />
          </g>
        )}

        {patternType === 'planner-daily' && (
          <g>
            <line x1="48%" y1="10%" x2="48%" y2="92%" stroke="#CBD5E1" strokeWidth="1" />
            {Array.from({ length: 12 }).map((_, i) => (
              <line
                key={i}
                x1="4%"
                y1={`${16 + i * 6.5}%`}
                x2="45%"
                y2={`${16 + i * 6.5}%`}
                stroke="#E2E8F0"
                strokeWidth="0.8"
              />
            ))}
          </g>
        )}

        {patternType === 'storyboard' && (
          <g>
            {[0, 1].map((row) =>
              [0, 1, 2].map((col) => (
                <rect
                  key={`${row}-${col}`}
                  x={`${8 + col * 30}%`}
                  y={`${14 + row * 40}%`}
                  width="24%"
                  height="28%"
                  rx="4"
                  fill="none"
                  stroke="#CBD5E1"
                  strokeWidth="1"
                />
              ))
            )}
          </g>
        )}
      </svg>
    </div>
  );
}
