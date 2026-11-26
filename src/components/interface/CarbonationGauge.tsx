import React from 'react';
import { motion } from 'motion/react';
import { PRODUCT_MAP } from '../../data/products';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useExperienceStore } from '../../store/experienceStore';

/**
 * Animated SVG semicircular carbonation gauge matching the commercial reference:
 * - Desktop (md+): full editorial dial beneath Per Can kcal with FLAT/WILD anchors,
 *   animated needle, CO2 vol reading, and subtle shake hint.
 * - Mobile (< md): clean compact semicircular dial positioned right beneath kcal on
 *   the top-right so it stays clearly legible without crowding the centered 3D can.
 */
export const CarbonationGauge: React.FC = () => {
  const displayedFlavour = useExperienceStore((s) => s.displayedFlavour);
  const uiVisible = useExperienceStore((s) => s.uiVisible);
  const fizzExcitement = useExperienceStore((s) => s.fizzExcitement);
  const afterHoursActive = useExperienceStore((s) => s.afterHoursActive);
  const reducedMotion = useReducedMotion();
  const product = PRODUCT_MAP[displayedFlavour];

  // Semicircle from -90 deg (FLAT) to +90 deg (WILD), gently excited when shaking the can
  const baseLevel = Math.max(0.08, Math.min(0.92, product.co2Level));
  const level = Math.min(0.97, baseLevel + (reducedMotion ? 0 : fizzExcitement * 0.14));
  const needleAngleDeg = -90 + level * 180;

  const ink = afterHoursActive ? product.night.ink : product.ink;
  const inkMuted = afterHoursActive ? product.night.inkMuted : product.inkMuted;
  const arcColor = afterHoursActive ? product.night.liquidGlow : product.liquid;
  const bgPivot = afterHoursActive ? product.night.background : product.background;

  const cx = 100;
  const cy = 96;
  const r = 74;
  const arcLength = Math.PI * r;
  const dashOffset = arcLength * (1 - level);

  const ticks = Array.from({ length: 13 }, (_, idx) => {
    const t = idx / 12;
    const rad = Math.PI - t * Math.PI;
    const isMajor = idx % 3 === 0;
    const innerR = isMajor ? r - 11 : r - 6;
    const outerR = r + 1;
    return {
      x1: cx + Math.cos(rad) * innerR,
      y1: cy - Math.sin(rad) * innerR,
      x2: cx + Math.cos(rad) * outerR,
      y2: cy - Math.sin(rad) * outerR,
      isMajor,
    };
  });

  const springTransition = reducedMotion
    ? { duration: 0.12 }
    : { type: 'spring' as const, stiffness: 90, damping: 15 };

  return (
    <motion.section
      aria-label={`Carbonation level: ${product.fizz}${product.co2 ? `, ${product.co2.toFixed(1)} volumes CO2` : ''}`}
      animate={{
        opacity: uiVisible ? 1 : 0,
        y: uiVisible ? 0 : 10,
      }}
      transition={{ duration: 0.42, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
      className="pointer-events-none fixed top-[calc(126px+env(safe-area-inset-top))] right-[4.2vw] z-20 flex flex-col items-end select-none transition-colors duration-700 md:top-[35vh] md:right-[3.3vw]"
      style={{ color: ink }}
    >
      {/* Compact Mobile Semicircular Carbonation Gauge (< md) */}
      <div
        className="flex md:hidden w-[108px] flex-col items-center rounded-xl px-2 py-1.5 transition-colors duration-700"
        style={{
          backgroundColor: afterHoursActive
            ? 'rgba(20, 14, 18, 0.56)'
            : 'rgba(255, 255, 255, 0.42)',
          border: `1px solid ${ink}18`,
          backdropFilter: 'blur(8px)',
        }}
      >
        <svg
          viewBox="0 0 200 112"
          className="w-[88px] h-auto overflow-visible"
          role="img"
          aria-hidden="true"
        >
          <path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none"
            stroke={`${ink}24`}
            strokeWidth="7"
            strokeLinecap="round"
          />
          <motion.path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none"
            stroke={arcColor}
            strokeWidth="7.5"
            strokeLinecap="round"
            strokeDasharray={arcLength}
            animate={{ strokeDashoffset: dashOffset }}
            transition={springTransition}
          />
          <motion.g
            animate={{ rotate: needleAngleDeg }}
            transition={springTransition}
            style={{ originX: `${cx}px`, originY: `${cy}px` }}
          >
            <line
              x1={cx}
              y1={cy}
              x2={cx}
              y2={cy - r + 16}
              stroke={ink}
              strokeWidth="4"
              strokeLinecap="round"
            />
            <circle cx={cx} cy={cy - r + 18} r="4.5" fill={arcColor} />
          </motion.g>
          <circle cx={cx} cy={cy} r="7.5" fill={ink} />
          <circle cx={cx} cy={cy} r="3" fill={bgPivot} />
        </svg>

        <div className="-mt-1 flex items-center gap-1 font-mono text-[8.5px] font-semibold uppercase tracking-[0.1em] tabular-nums">
          <span>{product.fizz}</span>
          {product.co2 !== null && (
            <span style={{ color: inkMuted }}>· {product.co2.toFixed(1)}v</span>
          )}
        </div>
      </div>

      {/* Full Editorial Desktop Carbonation Dial (md+) */}
      <div className="hidden md:flex w-[196px] flex-col items-center">
        <span
          className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] mb-1 transition-colors duration-700"
          style={{ color: inkMuted }}
        >
          Carbonation
        </span>

        <svg
          viewBox="0 0 200 116"
          className="w-full h-auto overflow-visible"
          role="img"
          aria-hidden="true"
        >
          {/* Base track arc */}
          <path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none"
            stroke={`${ink}22`}
            strokeWidth="5"
            strokeLinecap="round"
          />

          {/* Animated coloured progress arc */}
          <motion.path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none"
            stroke={arcColor}
            strokeWidth="5.5"
            strokeLinecap="round"
            strokeDasharray={arcLength}
            animate={{ strokeDashoffset: dashOffset }}
            transition={springTransition}
          />

          {/* Fine dial tick marks */}
          {ticks.map((tk, i) => (
            <line
              key={i}
              x1={tk.x1}
              y1={tk.y1}
              x2={tk.x2}
              y2={tk.y2}
              stroke={ink}
              strokeOpacity={tk.isMajor ? 0.58 : 0.25}
              strokeWidth={tk.isMajor ? 1.5 : 1}
              strokeLinecap="round"
            />
          ))}

          {/* Rotating gauge needle */}
          <motion.g
            animate={{ rotate: needleAngleDeg }}
            transition={springTransition}
            style={{ originX: `${cx}px`, originY: `${cy}px` }}
          >
            <line
              x1={cx}
              y1={cy}
              x2={cx}
              y2={cy - r + 14}
              stroke={ink}
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <circle cx={cx} cy={cy - r + 16} r="3" fill={arcColor} />
          </motion.g>

          {/* Central pivot cap */}
          <circle cx={cx} cy={cy} r="6.5" fill={ink} />
          <circle cx={cx} cy={cy} r="2.6" fill={bgPivot} />

          {/* FLAT / WILD scale anchors */}
          <text
            x={cx - r - 2}
            y={cy + 16}
            textAnchor="start"
            fill={inkMuted}
            className="font-mono text-[9px] uppercase tracking-[0.14em]"
          >
            FLAT
          </text>
          <text
            x={cx + r + 2}
            y={cy + 16}
            textAnchor="end"
            fill={inkMuted}
            className="font-mono text-[9px] uppercase tracking-[0.14em]"
          >
            WILD
          </text>
        </svg>

        {/* CO2 reading & fizz description */}
        <div className="-mt-1 flex items-center gap-2 font-mono text-[11px] tabular-nums">
          <span className="font-semibold uppercase tracking-[0.12em]" style={{ color: ink }}>
            CO₂ · {product.fizz}
          </span>
          {product.co2 !== null && (
            <>
              <span aria-hidden="true" style={{ color: inkMuted }}>
                ·
              </span>
              <span style={{ color: inkMuted }}>{product.co2.toFixed(1)} vol</span>
            </>
          )}
        </div>

        <p
          className="mt-1 font-mono text-[9px] tracking-[0.06em] opacity-75"
          style={{ color: inkMuted }}
        >
          Drag or tap can to test fizz
        </p>
      </div>
    </motion.section>
  );
};
