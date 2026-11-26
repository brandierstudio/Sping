import React, { useRef } from 'react';
import { PRODUCT_MAP } from '../../data/products';
import { useIntroController, type IntroStageBridge } from '../../hooks/useIntroController';
import type { FlavourId } from '../../types';
import { useExperienceStore } from '../../store/experienceStore';
import './intro.css';

export type { IntroStageBridge };

interface CanOpeningProps {
  introBridgeRef: React.MutableRefObject<IntroStageBridge | null>;
  heroHeadingRef: React.RefObject<HTMLHeadingElement | null>;
}

const INTRO_QUADRANTS: Array<{ id: FlavourId; label: string }> = [
  { id: 'rhubarb', label: 'Select Rhubarb & Grapefruit' },
  { id: 'passion', label: 'Select Passion & Kaffir' },
  { id: 'indigo', label: 'Select Indigo & Lemon' },
  { id: 'cucumber', label: 'Select Cucumber & Elderflower' },
];

/**
 * Sprig V7.1 Dark Botanical Studio Interactive Can Opener:
 *  - Crisp white top-center `sprig.` logo is the ONLY visible ordinary-view text
 *  - Four accessible flavour quadrant hit buttons select the opening flavour without
 *    triggering background hero transitions
 *  - Central circular lid guard + projected pull-tab handle open the chosen flavour can
 *  - Keyboard-focus-only "Skip intro" control + Escape shortcut
 */
export const CanOpening: React.FC<CanOpeningProps> = ({ introBridgeRef, heroHeadingRef }) => {
  const sceneReady = useExperienceStore((s) => s.isSceneReady);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const veilRef = useRef<HTMLDivElement | null>(null);
  const logoRef = useRef<HTMLSpanElement | null>(null);

  const {
    introVisible,
    introPhase,
    introSelectedFlavour,
    tabBounds,
    selectIntroFlavour,
    skipIntro,
    lidGuardClick,
    pullButtonHandlers,
  } = useIntroController({
    introBridgeRef,
    heroHeadingRef,
    overlayRef,
    veilRef,
    logoRef,
  });

  if (!introVisible) return null;

  const product = PRODUCT_MAP[introSelectedFlavour];

  const isPassingThrough =
    introPhase === 'heroReveal' ||
    introPhase === 'falling' ||
    introPhase === 'impact' ||
    introPhase === 'settling' ||
    introPhase === 'entered';

  const isInteractive = sceneReady && (introPhase === 'closed' || introPhase === 'pulling');

  const tabStyle = tabBounds
    ? ({
        '--tab-x': `${tabBounds.x.toFixed(1)}px`,
        '--tab-y': `${tabBounds.y.toFixed(1)}px`,
        '--tab-w': `${Math.max(44, tabBounds.width).toFixed(1)}px`,
        '--tab-h': `${Math.max(44, tabBounds.height).toFixed(1)}px`,
      } as React.CSSProperties)
    : undefined;

  return (
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-busy={!sceneReady}
      aria-label="Choose a flavour quadrant and open the sprig. can to enter"
      className={`intro-overlay ${isPassingThrough ? 'is-passing-through' : ''}`}
    >
      {/* Keyboard-focus-only Skip control (invisible until Tab focus) */}
      <button type="button" onClick={skipIntro} className="intro-skip">
        Skip intro
      </button>

      {/* Sole visible ordinary-view text: crisp white top-centered sprig. brand wordmark */}
      <span ref={logoRef} className="intro-logo">
        sprig.
      </span>

      {/* Interactive 2x2 flavour quadrant buttons (below the central lid guard & pull tab) */}
      <div className="intro-zones-hit" role="group" aria-label="Choose starting flavour">
        {INTRO_QUADRANTS.map((q) => {
          const isSelected = introSelectedFlavour === q.id;
          return (
            <button
              key={q.id}
              type="button"
              className="intro-zone-hit"
              data-flavour={q.id}
              data-selected={isSelected ? 'true' : 'false'}
              aria-label={q.label}
              aria-pressed={isSelected}
              disabled={!isInteractive}
              onClick={() => selectIntroFlavour(q.id)}
            />
          );
        })}
      </div>

      {/* Central circular lid hit guard + world-projected pull-tab handle above quadrant buttons */}
      <div className="intro-stage">
        <button
          type="button"
          className="intro-lid-guard"
          aria-label={`Open ${product.name} can`}
          tabIndex={-1}
          disabled={!isInteractive}
          onClick={lidGuardClick}
        />

        <button
          type="button"
          aria-label={`Pull or tap the pull tab to open ${product.name}`}
          className="intro-pull"
          style={tabStyle}
          disabled={!isInteractive}
          {...pullButtonHandlers}
        />
      </div>

      {/* Matched soft optical mist dissolve bridging dark overhead lid into chosen hero stage */}
      <div
        ref={veilRef}
        aria-hidden="true"
        className="intro-veil"
        style={{
          backgroundColor: product.background,
          backgroundImage: `radial-gradient(circle at 50% 48%, #f2f2f0 0%, ${product.background} 74%)`,
        }}
      />
    </div>
  );
};
