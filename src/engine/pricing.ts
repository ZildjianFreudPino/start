import type { PriceBreakdown, Seat } from '../types/venue';

export const MAX_SEATS_PER_ORDER = 6;
export const SEAT_HOLD_SECONDS = 600; // 10 minutes
export const TRANSPARENT_VENUE_FEE_PER_SEAT = 12;

export const PROMO_CODES: Record<string, { label: string; percentOff: number }> = {
  SIGHTLINE10: { label: '10% Launch Member Credit', percentOff: 10 },
  ENCORE15: { label: '15% Philharmonic Patron', percentOff: 15 },
};

export function calculatePriceBreakdown(
  selectedSeats: readonly Seat[],
  promoCodeInput: string
): PriceBreakdown {
  const ticketSubtotal = selectedSeats.reduce((sum, seat) => sum + seat.price, 0);
  const venueFee = selectedSeats.length * TRANSPARENT_VENUE_FEE_PER_SEAT;
  const normalizedCode = promoCodeInput.trim().toUpperCase();
  const promo = normalizedCode ? PROMO_CODES[normalizedCode] : undefined;

  const promoDiscount = promo ? Math.round((ticketSubtotal * promo.percentOff) / 100) : 0;
  const total = Math.max(0, ticketSubtotal + venueFee - promoDiscount);

  return {
    ticketSubtotal,
    venueFee,
    promoDiscount,
    total,
    perTicketFee: TRANSPARENT_VENUE_FEE_PER_SEAT,
    promoCodeApplied: promo ? normalizedCode : null,
  };
}

export function formatCurrency(amount: number): string {
  return `$${amount.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

export function formatHoldClock(secondsRemaining: number): string {
  const clamped = Math.max(0, Math.floor(secondsRemaining));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export function generateOrderId(seedInput: string): string {
  let hash = 2166136261;
  for (let i = 0; i < seedInput.length; i++) {
    hash ^= seedInput.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const codeNum = Math.abs(hash % 9000) + 1000;
  return `SL-2026-${codeNum}`;
}

export function validatePromoCode(code: string): { valid: boolean; message: string } {
  const normalized = code.trim().toUpperCase();
  if (!normalized) {
    return { valid: false, message: 'Enter a promo code to apply.' };
  }
  const match = PROMO_CODES[normalized];
  if (!match) {
    return { valid: false, message: 'Code not recognized. Try SIGHTLINE10 for 10% off.' };
  }
  return { valid: true, message: `${match.label} applied.` };
}
