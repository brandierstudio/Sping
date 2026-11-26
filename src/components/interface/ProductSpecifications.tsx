import React from 'react';
import { PRODUCT_MAP } from '../../data/products';
import { useExperienceStore } from '../../store/experienceStore';
import './product-specifications.css';

/** Flavor-aware optical glass; nested in ProductHeading so it never overlaps the title. */
export const ProductSpecifications: React.FC = () => {
  const displayedFlavour = useExperienceStore((s) => s.displayedFlavour);
  const afterHoursActive = useExperienceStore((s) => s.afterHoursActive);
  const uiVisible = useExperienceStore((s) => s.uiVisible);
  const product = PRODUCT_MAP[displayedFlavour];
  const style = {
    '--spec-ink': afterHoursActive ? product.night.ink : product.ink,
    '--spec-muted': afterHoursActive ? product.night.inkMuted : product.inkMuted,
    '--spec-accent': afterHoursActive ? product.night.liquidGlow : product.liquidDeep,
    '--spec-tint': product.liquid,
    '--spec-surface': afterHoursActive ? product.night.surfaceTint : product.surfaceTint,
  } as React.CSSProperties;

  return (
    <aside
      aria-label="Product specifications"
      aria-hidden={!uiVisible}
      className="sprig-spec-glass"
      data-night={afterHoursActive ? 'true' : 'false'}
      style={style}
    >
      <div className="sprig-spec-glass__full" key={displayedFlavour}>
        <div className="sprig-spec-glass__eyebrow">
          <span className="sprig-spec-glass__dot" aria-hidden="true" />
          Botanical notes
          <span className="sprig-spec-glass__index" aria-hidden="true">0{product.index} / 04</span>
        </div>
        <p className="sprig-spec-glass__notes">{product.botanicals.join(' · ')}</p>
        <dl className="sprig-spec-glass__metrics">
          <div><dt>Sugar / can</dt><dd>{product.sugar}<small> g</small></dd></div>
          <div><dt>Volume</dt><dd>{product.volume}<small> ml</small></dd></div>
          <div><dt>Batch</dt><dd className="sprig-spec-glass__text">No. {product.batch}</dd></div>
          <div><dt>Fizz</dt><dd className="sprig-spec-glass__text">{product.fizz}</dd></div>
        </dl>
      </div>
      <dl className="sprig-spec-glass__compact" key={displayedFlavour + '-compact'}>
        <div><dt>Sugar / can</dt><dd>{product.sugar} g</dd></div>
        <div><dt>Volume</dt><dd>{product.volume} ml</dd></div>
      </dl>
    </aside>
  );
};
