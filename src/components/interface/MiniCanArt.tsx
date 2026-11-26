import React from 'react';
import { PRODUCT_MAP } from '../../data/products';
import { useExperienceStore } from '../../store/experienceStore';
import type { FlavourId } from '../../types';
import { LABEL_ART_URLS } from '../experience/assetRegistry';

interface MiniCanArtProps {
  flavour: FlavourId;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  fill?: boolean;
  className?: string;
  showShadow?: boolean;
}

const SIZE_MAP = {
  xs: { w: 28, h: 56, title: 6.5 },
  sm: { w: 36, h: 72, title: 8.5 },
  md: { w: 48, h: 96, title: 11 },
  lg: { w: 68, h: 136, title: 15 },
  xl: { w: 172, h: 344, title: 36 },
};

const LABEL_SURFACE: Record<FlavourId, { base: string; deep: string }> = {
  rhubarb: { base: '#FBF3F5', deep: '#D76B8F' },
  passion: { base: '#FCF7E9', deep: '#DDA73D' },
  indigo: { base: '#F4F4FD', deep: '#6A5FE2' },
  cucumber: { base: '#EFF8F3', deep: '#5FB891' },
};

/**
 * Canonical miniature soda can artwork shared across the flavour selector shelf,
 * miniature black refrigerator, moulded 6x2 kraft carton, cart rows, checkout confirmation,
 * and non-WebGL fallback.
 *
 * Uses the runtime-baked transparent PNG from the exact canonical 3D Three.js can model
 * whenever available, falling back seamlessly to the high-resolution botanical artwork
 * wrapped inside a metallic aluminium can silhouette before bake completes or without WebGL.
 */
export const MiniCanArt: React.FC<MiniCanArtProps> = ({
  flavour,
  size = 'md',
  fill = false,
  className = '',
  showShadow = true,
}) => {
  const canonicalThumb = useExperienceStore((s) => s.canThumbnails[flavour]);
  const product = PRODUCT_MAP[flavour];
  const dims = SIZE_MAP[size];
  const palette = LABEL_SURFACE[flavour];
  const artUrl = LABEL_ART_URLS[flavour];
  const hasExplicitSizeClass = /\bw-\[|\bh-\[|\bw-\d|\bh-\d/.test(className);
  const inlineSizeStyle = fill || hasExplicitSizeClass ? undefined : { width: dims.w, height: dims.h };

  if (canonicalThumb) {
    return (
      <div
        className={`relative inline-flex items-end justify-center select-none ${fill ? 'h-full w-full' : ''} ${className}`}
        style={inlineSizeStyle}
        aria-hidden="true"
      >
        {showShadow && (
          <div
            className="pointer-events-none absolute -bottom-[4%] left-1/2 -translate-x-1/2 rounded-full"
            style={{
              width: '76%',
              height: Math.max(4, dims.h * 0.085),
              background:
                'radial-gradient(ellipse at center, rgba(16, 10, 14, 0.44) 0%, rgba(16, 10, 14, 0.14) 52%, rgba(16, 10, 14, 0) 78%)',
            }}
          />
        )}
        <img
          src={canonicalThumb}
          alt=""
          draggable={false}
          className="relative z-10 h-full w-full object-contain pointer-events-none"
          style={{
            filter: showShadow
              ? 'drop-shadow(0 4px 7px rgba(14, 8, 12, 0.24))'
              : 'drop-shadow(0 2px 3px rgba(0, 0, 0, 0.3))',
          }}
        />
      </div>
    );
  }

  // Photographic botanical artwork fallback (before canonical 3D PNG bake or when WebGL is unavailable)
  return (
    <div
      className={`relative inline-flex flex-col items-center select-none ${fill ? 'h-full w-auto aspect-[1/2]' : ''} ${className}`}
      style={inlineSizeStyle}
      aria-hidden="true"
    >
      {/* Rolled brushed-aluminium neck & top rim */}
      <div
        className="relative z-10 w-[80%] rounded-t-[45%]"
        style={{
          height: '9.5%',
          background:
            'linear-gradient(90deg, #8B929B 0%, #ECEFF4 26%, #FFFFFF 42%, #B9C0C9 72%, #767D86 100%)',
          boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.9), 0 1px 1px rgba(0,0,0,0.22)',
        }}
      />

      {/* Printed botanical body */}
      <div
        className="relative w-full overflow-hidden flex flex-col items-center justify-end"
        style={{
          height: '85.5%',
          borderRadius: size === 'xl' ? '14px / 8px' : '5px / 3px',
          backgroundColor: palette.base,
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.65), inset 0 -2px 3px rgba(0,0,0,0.2)',
        }}
      >
        <img
          src={artUrl}
          alt=""
          draggable={false}
          className="absolute inset-0 h-[76%] w-full object-cover object-center pointer-events-none"
          style={{
            maskImage: 'linear-gradient(180deg, rgba(0,0,0,1) 66%, rgba(0,0,0,0) 100%)',
            WebkitMaskImage: 'linear-gradient(180deg, rgba(0,0,0,1) 66%, rgba(0,0,0,0) 100%)',
          }}
        />

        {/* Cylindrical softbox specular lighting overlay */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(20,14,18,0.3) 0%, rgba(255,255,255,0.06) 15%, rgba(255,255,255,0.44) 28%, rgba(255,255,255,0.05) 45%, rgba(0,0,0,0.04) 68%, rgba(255,255,255,0.16) 84%, rgba(16,12,16,0.34) 100%)',
          }}
        />

        {/* Lower-third sprig. wordmark matching canonical 3D wrap */}
        <div className="relative z-10 w-full pb-[14%] pt-[6%] text-center leading-none">
          <span
            className="block font-display font-black tracking-tight"
            style={{
              fontSize: dims.title,
              color: product.ink,
              lineHeight: 0.92,
            }}
          >
            sprig.
          </span>
        </div>

        {/* Bottom accent band */}
        <div
          className="relative z-10 w-full shrink-0"
          style={{ height: '4.5%', backgroundColor: palette.deep, opacity: 0.9 }}
        />
      </div>

      {/* Brushed aluminium base chime */}
      <div
        className="w-[78%] rounded-b-[45%]"
        style={{
          height: '5%',
          background:
            'linear-gradient(90deg, #7B828B 0%, #D9DEE5 32%, #A4ACB6 72%, #636A73 100%)',
        }}
      />

      {showShadow && (
        <div
          className="pointer-events-none absolute -bottom-[6%] left-1/2 -translate-x-1/2 rounded-full"
          style={{
            width: '80%',
            height: Math.max(4, dims.h * 0.08),
            background:
              'radial-gradient(ellipse at center, rgba(18, 10, 16, 0.4) 0%, rgba(18, 10, 16, 0) 76%)',
          }}
        />
      )}
    </div>
  );
};
