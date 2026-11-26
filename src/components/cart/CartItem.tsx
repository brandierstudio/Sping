import React from 'react';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { FLAVOUR_ORDER, PRODUCT_MAP } from '../../data/products';
import { useAudio } from '../../hooks/useAudio';
import { formatEur } from '../../lib/currency';
import type { CartItem as CartItemType, FlavourId } from '../../types';
import { MiniCanArt } from '../interface/MiniCanArt';

interface CartItemProps {
  item: CartItemType;
  ink: string;
  inkMuted: string;
  onIncrement: (id: string) => void;
  onDecrement: (id: string) => void;
  onRemove: (id: string) => void;
}

function summarizeMix(flavours: FlavourId[]): string {
  const counts: Partial<Record<FlavourId, number>> = {};
  for (const f of flavours) {
    counts[f] = (counts[f] || 0) + 1;
  }
  return FLAVOUR_ORDER.filter((f) => counts[f])
    .map((f) => `${counts[f]}× ${PRODUCT_MAP[f].name}`)
    .join(', ');
}

export const CartItemRow: React.FC<CartItemProps> = ({
  item,
  ink,
  inkMuted,
  onIncrement,
  onDecrement,
  onRemove,
}) => {
  const { playClick, playCanDrop } = useAudio();
  const isMixed = item.type === 'mixed';
  const primaryProduct = PRODUCT_MAP[item.flavours[0]];

  const uniqueMixPreview = isMixed
    ? Array.from(new Set(item.flavours)).slice(0, 3)
    : [item.flavours[0]];

  const title = isMixed ? 'Custom Mix 12-pack' : `${primaryProduct.name} 12-pack`;
  const subtitle = isMixed
    ? summarizeMix(item.flavours)
    : `${primaryProduct.subtitle} · 12 × 330 ml`;

  return (
    <div
      className="flex items-center gap-3.5 py-3.5 border-b"
      style={{ borderColor: `${ink}14` }}
    >
      {/* Thumbnail */}
      <div
        className="relative flex h-[66px] w-[58px] shrink-0 items-center justify-center rounded-xl"
        style={{ backgroundColor: `${ink}07` }}
      >
        {isMixed ? (
          <div className="flex items-end -space-x-2.5">
            {uniqueMixPreview.map((fid, i) => (
              <MiniCanArt
                key={`${fid}-${i}`}
                flavour={fid}
                size="xs"
                showShadow={false}
                className={i === 1 ? '-translate-y-1 z-10' : ''}
              />
            ))}
          </div>
        ) : (
          <MiniCanArt flavour={item.flavours[0]} size="sm" showShadow={false} />
        )}
      </div>

      {/* Details */}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h3
            className="font-display text-[16px] font-bold leading-tight truncate"
            style={{ color: ink }}
          >
            {title}
          </h3>
          <span
            className="font-mono text-[13px] font-semibold tabular-nums shrink-0"
            style={{ color: ink }}
          >
            {formatEur(item.unitPriceCents * item.quantity)}
          </span>
        </div>

        <p
          className="mt-0.5 text-[12px] leading-snug line-clamp-2"
          style={{ color: inkMuted }}
        >
          {subtitle}
        </p>

        {/* Quantity Controls & Remove */}
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <div
            className="inline-flex items-center rounded-full border"
            style={{ borderColor: `${ink}1F`, backgroundColor: 'rgba(255,255,255,0.75)' }}
          >
            <button
              type="button"
              onClick={() => {
                playClick();
                onDecrement(item.id);
              }}
              aria-label={`Decrease quantity of ${title}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-l-full cursor-pointer hover:bg-black/5 transition-colors"
              style={{ color: ink }}
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span
              className="min-w-[26px] text-center font-mono text-[12px] font-semibold tabular-nums"
              style={{ color: ink }}
            >
              {item.quantity}
            </span>
            <button
              type="button"
              onClick={() => {
                playCanDrop();
                onIncrement(item.id);
              }}
              aria-label={`Increase quantity of ${title}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-r-full cursor-pointer hover:bg-black/5 transition-colors"
              style={{ color: ink }}
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              playClick();
              onRemove(item.id);
            }}
            aria-label={`Remove ${title}`}
            className="inline-flex items-center gap-1 text-[11px] font-mono uppercase tracking-[0.12em] px-2 py-1.5 rounded cursor-pointer opacity-60 hover:opacity-100 transition-opacity"
            style={{ color: ink }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Remove</span>
          </button>
        </div>
      </div>
    </div>
  );
};
