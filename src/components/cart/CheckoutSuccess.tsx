import React from 'react';
import { motion } from 'motion/react';
import { ArrowLeft } from 'lucide-react';
import { formatEur } from '../../lib/currency';
import type { CheckoutReceipt } from '../../types';
import { MiniCanArt } from '../interface/MiniCanArt';

interface CheckoutSuccessProps {
  receipt: CheckoutReceipt;
  ink: string;
  inkMuted: string;
  accentHex: string;
  onReturn: () => void;
}

export const CheckoutSuccess: React.FC<CheckoutSuccessProps> = ({
  receipt,
  ink,
  inkMuted,
  accentHex,
  onReturn,
}) => {
  return (
    <div
      className="flex flex-1 flex-col items-center justify-center text-center px-3 py-8"
      style={{ color: ink }}
    >
      {/* Three Animated Miniature Celebration Cans */}
      <div className="relative flex items-end justify-center gap-2 h-[142px] mb-6">
        {receipt.previewFlavours.map((flavourId, idx) => {
          const isCenter = idx === 1;
          const rotate = idx === 0 ? -11 : idx === 2 ? 11 : 0;
          const yOffset = isCenter ? -10 : 4;
          return (
            <motion.div
              key={`${flavourId}-${idx}`}
              initial={{ y: 56, opacity: 0, rotate: rotate * 1.8, scale: 0.75 }}
              animate={{ y: yOffset, opacity: 1, rotate, scale: isCenter ? 1.08 : 0.94 }}
              transition={{
                delay: 0.08 + idx * 0.1,
                type: 'spring',
                stiffness: 200,
                damping: 16,
              }}
              className={isCenter ? 'z-10' : 'z-0'}
            >
              <MiniCanArt flavour={flavourId} size="lg" showShadow />
            </motion.div>
          );
        })}
      </div>

      {/* Large Vintage Serif Confirmation Heading */}
      <motion.h2
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.28, duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
        className="font-display font-black tracking-[-0.04em] leading-none"
        style={{ fontSize: 'clamp(46px, 5vw, 68px)', color: ink }}
      >
        Cheers.
      </motion.h2>

      <motion.p
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.36, duration: 0.4 }}
        className="mt-2 font-mono text-[11px] uppercase tracking-[0.18em]"
        style={{ color: inkMuted }}
      >
        Demo Reference · {receipt.orderRef}
      </motion.p>

      {/* Verified Demo Receipt Breakdown */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.42, duration: 0.4 }}
        className="mt-6 w-full rounded-2xl p-4 text-left"
        style={{
          backgroundColor: 'rgba(255, 255, 255, 0.78)',
          border: `1px solid ${ink}16`,
        }}
      >
        <div className="flex items-center justify-between text-[13px] py-1.5 border-b" style={{ borderColor: `${ink}12` }}>
          <span style={{ color: inkMuted }}>Total cans</span>
          <span className="font-mono font-semibold tabular-nums">
            {receipt.totalCans} cans ({receipt.totalPacks}{' '}
            {receipt.totalPacks === 1 ? 'pack' : 'packs'})
          </span>
        </div>
        <div className="flex items-center justify-between text-[13px] py-1.5 border-b" style={{ borderColor: `${ink}12` }}>
          <span style={{ color: inkMuted }}>Can deposit included</span>
          <span className="font-mono font-medium tabular-nums">
            {formatEur(receipt.depositCents)}
          </span>
        </div>
        <div className="flex items-baseline justify-between pt-2.5">
          <span className="font-display text-[16px] font-bold">Demo total</span>
          <span className="font-display text-[22px] font-black tabular-nums">
            {formatEur(receipt.totalCents)}
          </span>
        </div>
      </motion.div>

      <p className="mt-4 text-[12px] leading-relaxed max-w-[320px]" style={{ color: inkMuted }}>
        {receipt.notice}
      </p>

      <motion.button
        type="button"
        onClick={onReturn}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5, duration: 0.35 }}
        className="mt-7 inline-flex items-center justify-center gap-2 min-h-[48px] px-7 py-3 rounded-full text-[14px] font-semibold text-white cursor-pointer transition-transform duration-150 hover:scale-[1.03] active:scale-[0.98]"
        style={{ backgroundColor: accentHex }}
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to the drink</span>
      </motion.button>
    </div>
  );
};
