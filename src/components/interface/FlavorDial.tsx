import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { motion } from 'motion/react';
import { PRODUCT_MAP } from '../../data/products';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useExperienceStore } from '../../store/experienceStore';
import type { FlavourId } from '../../types';

const N = 31;
const CX = 110;
const CY = 87;
const R = 68;
const START = 205;
const END = 335;

/** High-contrast daylight accent hues tailored to sit directly on each pastel flavour backdrop */
const DAYLIGHT_HUD_ACCENT: Record<FlavourId, string> = {
  rhubarb: '#B63D68',
  passion: '#A86B0D',
  indigo: '#5145DB',
  cucumber: '#1F7A54',
};

function polar(deg: number, radius: number) {
  const rad = (deg * Math.PI) / 180;
  return {
    x: CX + Math.cos(rad) * radius,
    y: CY + Math.sin(rad) * radius,
  };
}

/**
 * V7 Background-Free Automotive-Inspired Segmented Fizz HUD.
 * Sits directly on the flavour background with zero card container, border, shadow, or backdrop-blur.
 * Both the 31 radial arc segments and aligned pointer tick animate smoothly from one GSAP-driven state.
 */
export const FlavorDial: React.FC = () => {
  const displayedFlavour = useExperienceStore((s) => s.displayedFlavour);
  const afterHoursActive = useExperienceStore((s) => s.afterHoursActive);
  const uiVisible = useExperienceStore((s) => s.uiVisible);
  const fizzExcitement = useExperienceStore((s) => s.fizzExcitement);
  const reducedMotion = useReducedMotion();

  const product = PRODUCT_MAP[displayedFlavour];
  const targetLevel = Math.min(0.98, Math.max(0.08, product.co2Level + fizzExcitement * 0.14));

  const animRef = useRef({ level: targetLevel, kcal: product.calories });
  const [displayLevel, setDisplayLevel] = useState(targetLevel);
  const [displayKcal, setDisplayKcal] = useState(product.calories);

  useEffect(() => {
    if (reducedMotion) {
      animRef.current.level = targetLevel;
      animRef.current.kcal = product.calories;
      setDisplayLevel(targetLevel);
      setDisplayKcal(product.calories);
      return;
    }

    const tween = gsap.to(animRef.current, {
      level: targetLevel,
      kcal: product.calories,
      duration: 0.72,
      ease: 'power3.out',
      overwrite: 'auto',
      onUpdate: () => {
        setDisplayLevel(animRef.current.level);
        setDisplayKcal(Math.round(animRef.current.kcal));
      },
    });

    return () => {
      tween.kill();
    };
  }, [targetLevel, product.calories, reducedMotion]);

  const clamped = Math.min(1, Math.max(0, displayLevel));
  const activeCount = Math.round(clamped * N);
  const pointerDeg = START + (END - START) * clamped;
  const pointerInner = polar(pointerDeg, R - 13);
  const pointerOuter = polar(pointerDeg, R + 7.5);
  const pointerTip = polar(pointerDeg, R + 8.5);

  const accent = afterHoursActive ? product.night.liquidGlow : DAYLIGHT_HUD_ACCENT[displayedFlavour];
  const ink = afterHoursActive ? '#F7F4FF' : product.ink;
  const inkMuted = afterHoursActive ? 'rgba(247, 244, 255, 0.72)' : product.inkMuted;
  const inactiveSegment = afterHoursActive ? 'rgba(247, 244, 255, 0.24)' : `${product.ink}28`;

  const ariaLabel = `${product.calories} kilocalories per 330ml can, ${product.fizz} fizz${
    product.co2 !== null ? `, ${product.co2.toFixed(1)} volumes CO2` : ''
  }`;

  return (
    <motion.figure
      aria-label={ariaLabel}
      animate={{
        opacity: uiVisible ? 1 : 0,
        y: uiVisible ? 0 : 10,
      }}
      transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
      className="fizz-hud pointer-events-none"
      style={
        {
          color: ink,
          '--fizz-accent': accent,
        } as React.CSSProperties
      }
    >
      <svg viewBox="0 0 220 100" className="fizz-arc" aria-hidden="true">
        {Array.from({ length: N }, (_, i) => {
          const deg = START + ((END - START) * i) / (N - 1);
          const isMajor = i % 5 === 0;
          const inner = polar(deg, isMajor ? R - 10.5 : R - 8);
          const outer = polar(deg, R + (isMajor ? 1.5 : 0));
          const isLit = i < activeCount;

          return (
            <line
              key={i}
              x1={inner.x.toFixed(2)}
              y1={inner.y.toFixed(2)}
              x2={outer.x.toFixed(2)}
              y2={outer.y.toFixed(2)}
              stroke={isLit ? accent : inactiveSegment}
              strokeWidth={isMajor ? 2.5 : 1.95}
              strokeLinecap="round"
            />
          );
        })}

        {/* Aligned precision pointer tick & glowing end pip */}
        <line
          x1={pointerInner.x.toFixed(2)}
          y1={pointerInner.y.toFixed(2)}
          x2={pointerOuter.x.toFixed(2)}
          y2={pointerOuter.y.toFixed(2)}
          stroke={ink}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle
          cx={pointerTip.x.toFixed(2)}
          cy={pointerTip.y.toFixed(2)}
          r="2.6"
          fill={accent}
        />

        {/* Primary verified calorie readout directly inside the wide automotive arc */}
        <text
          x={CX}
          y={CY - 8}
          textAnchor="middle"
          className="fizz-kcal"
          style={{ fill: ink }}
        >
          {displayKcal}
        </text>
        <text
          x={CX}
          y={CY + 7}
          textAnchor="middle"
          className="fizz-unit"
          style={{ fill: inkMuted }}
        >
          KCAL
        </text>
      </svg>

      <figcaption>
        <strong style={{ color: ink }}>{product.fizz} fizz</strong>
        {product.co2 !== null && (
          <span style={{ color: inkMuted }}>{product.co2.toFixed(1)} vol CO₂</span>
        )}
      </figcaption>
    </motion.figure>
  );
};
