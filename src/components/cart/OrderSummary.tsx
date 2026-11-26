import React from 'react';
import { Loader2, ArrowRight, AlertCircle } from 'lucide-react';
import { DEPOSIT_PER_CAN_CENTS } from '../../data/products';
import { useAudio } from '../../hooks/useAudio';
import { calculateCartTotals, formatEur } from '../../lib/currency';
import { useCartStore } from '../../store/cartStore';
import type { CheckoutReceipt, FlavourId } from '../../types';

interface OrderSummaryProps {
  ink: string;
  inkMuted: string;
  accentHex: string;
}

export const OrderSummary: React.FC<OrderSummaryProps> = ({
  ink,
  inkMuted,
  accentHex,
}) => {
  const items = useCartStore((s) => s.items);
  const isSubmitting = useCartStore((s) => s.isSubmittingCheckout);
  const checkoutError = useCartStore((s) => s.checkoutError);
  const setIsSubmitting = useCartStore((s) => s.setIsSubmittingCheckout);
  const setCheckoutError = useCartStore((s) => s.setCheckoutError);
  const setCheckoutReceipt = useCartStore((s) => s.setCheckoutReceipt);
  const clearCart = useCartStore((s) => s.clearCart);
  const { playCheckout } = useAudio();

  const totals = calculateCartTotals(items);
  const isEmpty = items.length === 0;

  const handleCheckout = async () => {
    if (isEmpty || useCartStore.getState().isSubmittingCheckout) return;

    setIsSubmitting(true);
    setCheckoutError(null);

    // Collect up to 3 preview flavours for the animated "Cheers." celebration
    const previewPool: FlavourId[] = [];
    for (const item of items) {
      for (const f of item.flavours) {
        if (!previewPool.includes(f)) previewPool.push(f);
        if (previewPool.length === 3) break;
      }
      if (previewPool.length === 3) break;
    }
    while (previewPool.length < 3) {
      previewPool.push(items[0].flavours[0]);
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch('/api/checkout', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          items: items.map((item) => ({
            id: item.id,
            type: item.type,
            flavours: item.flavours,
            quantity: item.quantity,
          })),
        }),
      });

      if (!(response.headers.get('content-type') || '').includes('application/json')) {
        setCheckoutError('Checkout service is unavailable. Please try again. Your cart is safe.');
        return;
      }
      const data = await response.json();
      if (!response.ok) {
        setCheckoutError(data?.error || 'Unable to validate demo checkout.');
        setIsSubmitting(false);
        return;
      }

      if (data?.demo !== true || typeof data.orderRef !== 'string' ||
          typeof data.createdAt !== 'string' || typeof data.notice !== 'string' ||
          data.currency !== 'EUR' ||
          !['totalPacks', 'totalCans', 'subtotalCents', 'depositCents', 'deliveryCents', 'totalCents'].every(
            (key) => Number.isSafeInteger(data[key]) && data[key] >= 0,
          ) ||
          data.totalPacks !== totals.totalPacks || data.totalCans !== totals.totalCans ||
          data.subtotalCents !== totals.subtotalCents || data.depositCents !== totals.depositCents ||
          data.deliveryCents !== totals.deliveryCents || data.totalCents !== totals.totalCents) {
        setCheckoutError('The demo receipt could not be verified. Your cart is safe; please try again.');
        return;
      }

      // Avoid clearing newer cart edits if the drawer was closed during the request.
      if (JSON.stringify(useCartStore.getState().items) !== JSON.stringify(items)) {
        setCheckoutError('Your cart changed during checkout. Please review it and try again.');
        return;
      }

      const receipt: CheckoutReceipt = {
        demo: Boolean(data.demo),
        orderRef: String(data.orderRef),
        createdAt: String(data.createdAt),
        currency: 'EUR',
        totalPacks: Number(data.totalPacks),
        totalCans: Number(data.totalCans),
        subtotalCents: Number(data.subtotalCents),
        depositCents: Number(data.depositCents),
        deliveryCents: Number(data.deliveryCents),
        totalCents: Number(data.totalCents),
        previewFlavours: previewPool.slice(0, 3),
        notice: String(data.notice),
      };

      clearCart();
      setCheckoutReceipt(receipt);
      playCheckout();
    } catch (error) {
      setCheckoutError(error instanceof Error && error.name === 'AbortError'
        ? 'Checkout timed out. Please try again. Your cart is safe.'
        : 'Unable to connect to demo checkout. Please try again. Your cart is safe.');
    } finally {
      window.clearTimeout(timeout);
      setIsSubmitting(false);
    }
  };

  return (
    <section
      aria-label="Order summary"
      className="mt-6 pt-5 border-t"
      style={{ borderColor: `${ink}18`, color: ink }}
    >
      <dl className="space-y-2 text-[14px]">
        <div className="flex items-center justify-between">
          <dt style={{ color: inkMuted }}>Subtotal</dt>
          <dd className="font-mono tabular-nums font-medium">
            {formatEur(totals.subtotalCents)}
          </dd>
        </div>

        <div className="flex items-center justify-between">
          <dt style={{ color: inkMuted }}>
            Can deposit{' '}
            <span className="font-mono text-[11px] opacity-80">
              ({totals.totalCans} × {formatEur(DEPOSIT_PER_CAN_CENTS)})
            </span>
          </dt>
          <dd className="font-mono tabular-nums font-medium">
            {formatEur(totals.depositCents)}
          </dd>
        </div>

        <div className="flex items-center justify-between">
          <dt style={{ color: inkMuted }}>Demo delivery</dt>
          <dd className="font-mono tabular-nums font-medium">
            {formatEur(totals.deliveryCents)}
          </dd>
        </div>

        <div
          className="flex items-baseline justify-between pt-3 mt-2 border-t"
          style={{ borderColor: `${ink}16` }}
        >
          <dt className="font-display text-[18px] font-bold">Total</dt>
          <dd className="font-display text-[24px] font-black tabular-nums leading-none">
            {formatEur(totals.totalCents)}
          </dd>
        </div>
      </dl>

      {checkoutError && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-[12px] bg-red-50 text-red-800 border border-red-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{checkoutError}</span>
        </div>
      )}

      <button
        type="button"
        disabled={isEmpty || isSubmitting}
        onClick={handleCheckout}
        className="mt-4 w-full min-h-[50px] inline-flex items-center justify-center gap-2.5 rounded-full px-6 py-3 text-[15px] font-semibold text-white cursor-pointer transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed hover:brightness-105 active:scale-[0.98]"
        style={{ backgroundColor: isEmpty ? `${ink}55` : accentHex }}
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Validating demo order…</span>
          </>
        ) : (
          <>
            <span>Demo checkout · {formatEur(totals.totalCents)}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </>
        )}
      </button>

      <p
        className="mt-2.5 text-center font-mono text-[10px] uppercase tracking-[0.14em]"
        style={{ color: inkMuted }}
      >
        Simulated demo checkout · No payment card collected
      </p>
    </section>
  );
};
