import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';
import { PRODUCT_MAP } from '../../data/products';
import { useAudio } from '../../hooks/useAudio';
import { calculateCartTotals } from '../../lib/currency';
import { useCartStore } from '../../store/cartStore';
import { useExperienceStore } from '../../store/experienceStore';
import { CartItemRow } from './CartItem';
import { CheckoutSuccess } from './CheckoutSuccess';
import { FridgeDisplay } from './FridgeDisplay';
import { MixPackBuilder } from './MixPackBuilder';
import { OrderSummary } from './OrderSummary';

interface CartDrawerProps {
  returnFocusRef: React.RefObject<HTMLButtonElement | null>;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({ returnFocusRef }) => {
  const isOpen = useCartStore((s) => s.isOpen);
  const items = useCartStore((s) => s.items);
  const checkoutReceipt = useCartStore((s) => s.checkoutReceipt);
  const closeCart = useCartStore((s) => s.closeCart);
  const incrementItem = useCartStore((s) => s.incrementItem);
  const decrementItem = useCartStore((s) => s.decrementItem);
  const removeItem = useCartStore((s) => s.removeItem);
  const setCheckoutReceipt = useCartStore((s) => s.setCheckoutReceipt);

  const displayedFlavour = useExperienceStore((s) => s.displayedFlavour);
  const product = PRODUCT_MAP[displayedFlavour];
  const { playClick } = useAudio();

  const drawerRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  const { totalCans } = calculateCartTotals(items);

  // Focus trap, body scroll lock while open, Escape-to-close, and restoration of focus to the opening Bag button
  useEffect(() => {
    if (!isOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const timer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 60);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeCart();
        return;
      }

      if (e.key === 'Tab' && drawerRef.current) {
        const focusables = drawerRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
      returnFocusRef.current?.focus();
    };
  }, [isOpen, closeCart, returnFocusRef]);

  const handleClose = () => {
    playClick();
    closeCart();
  };

  const handleReturnToDrink = () => {
    playClick();
    setCheckoutReceipt(null);
    closeCart();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-40 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Your fridge shopping cart"
        >
          {/* Tinted frosted overlay locking background interaction while drawer is open */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            onClick={handleClose}
            className="fixed inset-0 cursor-pointer"
            style={{
              backgroundColor: `${product.ink}62`,
              backdropFilter: 'blur(6px)',
              WebkitBackdropFilter: 'blur(6px)',
            }}
            aria-hidden="true"
          />

          {/* Right-side spring drawer */}
          <motion.aside
            ref={drawerRef}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 290, damping: 32, mass: 0.9 }}
            className="relative z-10 flex h-[100dvh] w-full sm:w-[clamp(380px,38vw,520px)] flex-col overflow-hidden"
            style={{
              backgroundColor: product.surfaceTint,
              boxShadow: '-16px 0 48px rgba(18, 10, 16, 0.22)',
              color: product.ink,
            }}
          >
            {/* Sticky Drawer Header */}
            <div
              className="flex items-center justify-between gap-4 px-5 sm:px-6 py-4 border-b shrink-0"
              style={{ borderColor: `${product.ink}14` }}
            >
              <div>
                <h2
                  className="font-display text-[24px] font-black tracking-[-0.03em] leading-none"
                  style={{ color: product.ink }}
                >
                  Your fridge
                </h2>
                <p
                  className="mt-1 font-mono text-[11px] uppercase tracking-[0.16em] tabular-nums"
                  style={{ color: product.inkMuted }}
                >
                  {checkoutReceipt
                    ? 'Order Confirmed (Demo)'
                    : totalCans > 0
                      ? `${totalCans} chilled cans`
                      : '0 cans stocked'}
                </p>
              </div>

              <button
                ref={closeBtnRef}
                type="button"
                onClick={handleClose}
                aria-label="Close your fridge drawer"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full cursor-pointer transition-colors hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{
                  border: `1px solid ${product.ink}1C`,
                  color: product.ink,
                }}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Independent Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-5 sm:px-6 pb-8 pt-4 flex flex-col">
              {checkoutReceipt ? (
                <CheckoutSuccess
                  receipt={checkoutReceipt}
                  ink={product.ink}
                  inkMuted={product.inkMuted}
                  accentHex={product.liquid}
                  onReturn={handleReturnToDrink}
                />
              ) : (
                <>
                  {/* Interactive Miniature Black Refrigerator */}
                  <FridgeDisplay items={items} accentHex={product.liquid} />

                  {/* Cart Line Items */}
                  {items.length > 0 ? (
                    <div className="mt-4">
                      {items.map((item) => (
                        <CartItemRow
                          key={item.id}
                          item={item}
                          ink={product.ink}
                          inkMuted={product.inkMuted}
                          onIncrement={incrementItem}
                          onDecrement={decrementItem}
                          onRemove={removeItem}
                        />
                      ))}
                    </div>
                  ) : (
                    <div
                      className="mt-4 rounded-2xl px-4 py-4 text-[13px] leading-relaxed"
                      style={{
                        backgroundColor: 'rgba(255, 255, 255, 0.65)',
                        border: `1px solid ${product.ink}12`,
                        color: product.inkMuted,
                      }}
                    >
                      Add a single-flavour 12-pack from the main stage or craft your own custom
                      12-can tasting carton below.
                    </div>
                  )}

                  {/* Custom 12-Pack Kraft Cardboard Carton Builder */}
                  <MixPackBuilder
                    ink={product.ink}
                    inkMuted={product.inkMuted}
                    accentHex={product.liquid}
                  />

                  {/* Order Summary & Authoritative Demo Checkout */}
                  <OrderSummary
                    ink={product.ink}
                    inkMuted={product.inkMuted}
                    accentHex={product.liquid}
                  />
                </>
              )}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
