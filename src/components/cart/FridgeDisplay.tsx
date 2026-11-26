import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { PRODUCT_MAP } from '../../data/products';
import type { CartItem, FlavourId } from '../../types';
import { MiniCanArt } from '../interface/MiniCanArt';

interface FridgeDisplayProps {
  items: CartItem[];
  accentHex: string;
}

interface FridgeShelfRow {
  rowKey: string;
  label: string;
  flavours: FlavourId[];
}

export const FridgeDisplay: React.FC<FridgeDisplayProps> = ({ items, accentHex }) => {
  const allRows: FridgeShelfRow[] = [];
  for (const item of items) {
    const baseLabel =
      item.type === 'mixed'
        ? 'Custom Mix'
        : PRODUCT_MAP[item.flavours[0]].name;
    for (let q = 0; q < item.quantity; q++) {
      allRows.push({
        rowKey: `${item.id}-pack-${q}`,
        label: baseLabel,
        flavours: item.flavours,
      });
    }
  }

  const maxRenderedRows = 10;
  const visibleRows = allRows.slice(0, maxRenderedRows);
  const hiddenRowCount = Math.max(0, allRows.length - maxRenderedRows);

  return (
    <section
      aria-label={`Miniature refrigerator display showing ${allRows.length * 12} chilled cans`}
      className="relative w-full"
    >
      {/* Matte Powder-Coated Black Studio Beverage Fridge Casing */}
      <div
        className="relative overflow-hidden rounded-[22px] p-[11px]"
        style={{
          background:
            'linear-gradient(150deg, #2C2F36 0%, #17191E 44%, #0C0D10 100%)',
          boxShadow:
            '0 20px 38px rgba(10, 8, 12, 0.28), inset 0 1px 1px rgba(255, 255, 255, 0.26), inset 0 -2px 6px rgba(0, 0, 0, 0.85)',
        }}
      >
        {/* Subtle outer chamfer metallic highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-[1px] rounded-[21px]"
          style={{
            border: '1px solid rgba(255, 255, 255, 0.08)',
          }}
        />

        {/* Recessed vertical brushed aluminium door handle edge */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-[3.5px] -translate-y-1/2 h-16 w-[3px] rounded-full"
          style={{
            background:
              'linear-gradient(180deg, rgba(255,255,255,0.12), rgba(255,255,255,0.48), rgba(255,255,255,0.12))',
          }}
        />

        {/* Insulated Interior Chilled Chamber */}
        <div
          className="relative overflow-hidden rounded-[13px] px-2.5 pt-4 pb-3"
          style={{
            background:
              'radial-gradient(ellipse 95% 60% at 50% 0%, #2A2F39 0%, #171A21 52%, #0F1116 100%)',
            boxShadow:
              'inset 0 8px 26px rgba(0, 0, 0, 0.78), inset 0 0 0 1px rgba(255, 255, 255, 0.09)',
          }}
        >
          {/* Crisp Internal Top LED Bar */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 inset-x-5 h-[4px] rounded-b-full bg-[#F8FCFF]"
            style={{
              boxShadow:
                '0 0 14px 4px rgba(238, 248, 255, 0.9), 0 10px 36px 12px rgba(210, 234, 255, 0.34)',
            }}
          />

          {/* Volumetric cool LED dome light falloff across back wall */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-28"
            style={{
              background:
                'radial-gradient(ellipse 82% 90% at 50% 0%, rgba(232, 244, 255, 0.24) 0%, rgba(232, 244, 255, 0.05) 58%, rgba(232, 244, 255, 0) 100%)',
            }}
          />

          {/* Subtle interior side wall ambient shading for realistic cabinet depth */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-4"
            style={{
              background: 'linear-gradient(90deg, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0) 100%)',
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-4"
            style={{
              background: 'linear-gradient(270deg, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0) 100%)',
            }}
          />

          {/* Scrollable Shelves Area */}
          <div className="relative z-10 max-h-[224px] overflow-y-auto pr-0.5 space-y-3 scrollbar-thin">
            {visibleRows.length === 0 ? (
              <div className="py-7 flex flex-col items-center justify-center text-center">
                <div className="flex items-end gap-2 opacity-20">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div
                      key={i}
                      className="w-[18px] h-[38px] rounded-[3px] border border-dashed border-white/60"
                    />
                  ))}
                </div>
                <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.16em] text-white/60">
                  Fridge is empty · 4°C Ready
                </p>
                {/* Reflective tempered glass shelf */}
                <div
                  className="mt-3 w-full h-[5px] rounded-full"
                  style={{
                    background:
                      'linear-gradient(90deg, rgba(255,255,255,0.08), rgba(255,255,255,0.46), rgba(255,255,255,0.08))',
                  }}
                />
              </div>
            ) : (
              <AnimatePresence initial={false}>
                {visibleRows.map((row) => (
                  <motion.div
                    key={row.rowKey}
                    initial={{ opacity: 0, y: -12, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.94 }}
                    transition={{ type: 'spring', stiffness: 280, damping: 24 }}
                    className="pt-1"
                  >
                    {/* 12 Canonical 3D Miniature Cans Lined Tightly Across the Shelf */}
                    <div className="relative grid grid-cols-12 items-end gap-[2px] px-1">
                      {row.flavours.map((flavourId, slotIdx) => (
                        <motion.div
                          key={`${row.rowKey}-${slotIdx}`}
                          initial={{ y: -14, opacity: 0 }}
                          animate={{ y: 0, opacity: 1 }}
                          transition={{
                            delay: Math.min(slotIdx * 0.022, 0.24),
                            type: 'spring',
                            stiffness: 320,
                            damping: 22,
                          }}
                          className="relative flex h-[54px] sm:h-[60px] w-full items-end justify-center"
                        >
                          {/* Grounded contact shadow on the glass shelf */}
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute -bottom-[2px] left-1/2 -translate-x-1/2 h-[4px] w-[84%] rounded-full"
                            style={{
                              background:
                                'radial-gradient(ellipse at center, rgba(0,0,0,0.74) 0%, rgba(0,0,0,0) 78%)',
                            }}
                          />
                          <MiniCanArt
                            flavour={flavourId}
                            size="sm"
                            fill
                            showShadow={false}
                            className="h-full w-full"
                          />
                        </motion.div>
                      ))}
                    </div>

                    {/* Reflective Tempered Glass & Brushed Aluminium Front Trim Shelf */}
                    <div
                      className="relative mt-[1px] h-[6px] w-full rounded-full"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(242,248,255,0.58) 0%, rgba(190,210,230,0.24) 55%, rgba(255,255,255,0.06) 100%)',
                        boxShadow: `0 5px 14px rgba(0, 0, 0, 0.62), 0 1px 0 ${accentHex}38`,
                      }}
                    />
                  </motion.div>
                ))}
              </AnimatePresence>
            )}

            {hiddenRowCount > 0 && (
              <p className="text-center font-mono text-[10px] uppercase tracking-[0.14em] text-white/60 py-1">
                + {hiddenRowCount} more {hiddenRowCount === 1 ? 'pack' : 'packs'} stocked below
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
