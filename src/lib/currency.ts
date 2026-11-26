import {
  CANS_PER_PACK,
  DEMO_DELIVERY_CENTS,
  DEPOSIT_PER_CAN_CENTS,
} from '../data/products';
import type { CartItem } from '../types';

export function formatEur(cents: number, includeZeroDecimals = true): string {
  const euros = cents / 100;
  if (!includeZeroDecimals && cents % 100 === 0) {
    return `€${euros.toFixed(0)}`;
  }
  return `€${euros.toFixed(2)}`;
}

export interface CartTotals {
  totalPacks: number;
  totalCans: number;
  subtotalCents: number;
  depositCents: number;
  deliveryCents: number;
  totalCents: number;
}

export function calculateCartTotals(items: CartItem[]): CartTotals {
  let totalPacks = 0;
  let subtotalCents = 0;

  for (const item of items) {
    totalPacks += item.quantity;
    subtotalCents += item.unitPriceCents * item.quantity;
  }

  const totalCans = totalPacks * CANS_PER_PACK;
  const depositCents = totalCans * DEPOSIT_PER_CAN_CENTS;
  const deliveryCents = totalPacks > 0 ? DEMO_DELIVERY_CENTS : 0;
  const totalCents = subtotalCents + depositCents + deliveryCents;

  return {
    totalPacks,
    totalCans,
    subtotalCents,
    depositCents,
    deliveryCents,
    totalCents,
  };
}
