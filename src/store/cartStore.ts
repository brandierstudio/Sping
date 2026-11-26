import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  CANS_PER_PACK,
  FLAVOUR_ORDER,
  MIXED_PACK_PRICE_CENTS,
  SINGLE_PACK_PRICE_CENTS,
} from '../data/products';
import type { CartItem, CheckoutReceipt, FlavourId } from '../types';

interface CartState {
  items: CartItem[];
  isOpen: boolean;
  mixSlots: Array<FlavourId | null>;
  lastAddedTimestamp: number;
  checkoutReceipt: CheckoutReceipt | null;
  isSubmittingCheckout: boolean;
  checkoutError: string | null;

  openCart: () => void;
  closeCart: () => void;
  toggleCart: () => void;

  addSinglePack: (flavour: FlavourId) => void;
  addMixedPackFromSlots: () => boolean;
  incrementItem: (id: string) => void;
  decrementItem: (id: string) => void;
  removeItem: (id: string) => void;
  clearCart: () => void;

  addCanToMixSlot: (flavour: FlavourId) => number;
  removeCanFromMixSlot: (index: number) => void;
  fillMixSlotsRandomly: () => void;
  emptyMixSlots: () => void;

  setCheckoutReceipt: (receipt: CheckoutReceipt | null) => void;
  setIsSubmittingCheckout: (val: boolean) => void;
  setCheckoutError: (err: string | null) => void;
}

const createEmptyMixSlots = (): Array<FlavourId | null> =>
  Array.from({ length: CANS_PER_PACK }, () => null);

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      isOpen: false,
      mixSlots: createEmptyMixSlots(),
      lastAddedTimestamp: 0,
      checkoutReceipt: null,
      isSubmittingCheckout: false,
      checkoutError: null,

      openCart: () => set({ isOpen: true }),
      closeCart: () => set({ isOpen: false }),
      toggleCart: () => set((s) => ({ isOpen: !s.isOpen })),

      addSinglePack: (flavour) =>
        set((state) => {
          const itemId = `single-${flavour}`;
          const existing = state.items.find((i) => i.id === itemId);
          if (existing) {
            return {
              items: state.items.map((i) =>
                i.id === itemId ? { ...i, quantity: Math.min(99, i.quantity + 1) } : i,
              ),
              lastAddedTimestamp: Date.now(),
              checkoutReceipt: null,
              checkoutError: null,
            };
          }
          const newItem: CartItem = {
            id: itemId,
            type: 'single',
            flavours: Array.from({ length: CANS_PER_PACK }, () => flavour),
            quantity: 1,
            unitPriceCents: SINGLE_PACK_PRICE_CENTS,
          };
          return {
            items: [...state.items, newItem],
            lastAddedTimestamp: Date.now(),
            checkoutReceipt: null,
            checkoutError: null,
          };
        }),

      addMixedPackFromSlots: () => {
        const slots = get().mixSlots;
        if (slots.some((slot) => slot === null)) {
          return false;
        }
        const flavours = slots as FlavourId[];
        const signature = flavours.join('-');
        const itemId = `mixed-${signature}`;

        set((state) => {
          const existing = state.items.find((i) => i.id === itemId);
          if (existing) {
            return {
              items: state.items.map((i) =>
                i.id === itemId ? { ...i, quantity: Math.min(99, i.quantity + 1) } : i,
              ),
              mixSlots: createEmptyMixSlots(),
              lastAddedTimestamp: Date.now(),
              checkoutReceipt: null,
              checkoutError: null,
            };
          }
          const newItem: CartItem = {
            id: itemId,
            type: 'mixed',
            flavours: [...flavours],
            quantity: 1,
            unitPriceCents: MIXED_PACK_PRICE_CENTS,
          };
          return {
            items: [...state.items, newItem],
            mixSlots: createEmptyMixSlots(),
            lastAddedTimestamp: Date.now(),
            checkoutReceipt: null,
            checkoutError: null,
          };
        });
        return true;
      },

      incrementItem: (id) =>
        set((state) => ({
          items: state.items.map((item) =>
            item.id === id ? { ...item, quantity: Math.min(99, item.quantity + 1) } : item,
          ),
          lastAddedTimestamp: Date.now(),
        })),

      decrementItem: (id) =>
        set((state) => ({
          items: state.items
            .map((item) => (item.id === id ? { ...item, quantity: item.quantity - 1 } : item))
            .filter((item) => item.quantity > 0),
        })),

      removeItem: (id) =>
        set((state) => ({
          items: state.items.filter((item) => item.id !== id),
        })),

      clearCart: () =>
        set({
          items: [],
          mixSlots: createEmptyMixSlots(),
        }),

      addCanToMixSlot: (flavour) => {
        const current = get().mixSlots;
        const emptyIdx = current.findIndex((s) => s === null);
        if (emptyIdx === -1) return -1;
        const next = [...current];
        next[emptyIdx] = flavour;
        set({ mixSlots: next });
        return emptyIdx;
      },

      removeCanFromMixSlot: (index) =>
        set((state) => {
          if (index < 0 || index >= CANS_PER_PACK) return state;
          const next = [...state.mixSlots];
          next[index] = null;
          return { mixSlots: next };
        }),

      fillMixSlotsRandomly: () =>
        set((state) => {
          const next = state.mixSlots.map((slot) => {
            if (slot !== null) return slot;
            const randomIdx = Math.floor(Math.random() * FLAVOUR_ORDER.length);
            return FLAVOUR_ORDER[randomIdx];
          });
          return { mixSlots: next };
        }),

      emptyMixSlots: () => set({ mixSlots: createEmptyMixSlots() }),

      setCheckoutReceipt: (receipt) => set({ checkoutReceipt: receipt }),
      setIsSubmittingCheckout: (val) => set({ isSubmittingCheckout: val }),
      setCheckoutError: (err) => set({ checkoutError: err }),
    }),
    {
      name: 'sprig-fridge-cart-v1',
      partialize: (state) => ({
        items: state.items,
        mixSlots: state.mixSlots,
      }),
    },
  ),
);
