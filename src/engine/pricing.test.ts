import { describe, expect, it } from 'vitest';
import { CONCERT_EVENTS } from '../data/concerts';
import {
  TRANSPARENT_VENUE_FEE_PER_SEAT,
  calculatePriceBreakdown,
  formatCurrency,
  formatHoldClock,
  generateOrderId,
  validatePromoCode,
} from './pricing';
import { generatePassQrMatrix } from './qrCode';
import { generateVenueSeats } from './venueLayout';

describe('pricing and pass utilities', () => {
  it('computes transparent all-in pricing and applies valid promo codes', () => {
    const seats = generateVenueSeats(CONCERT_EVENTS[0]!)
      .filter((s) => s.status === 'available')
      .slice(0, 2);

    const base = calculatePriceBreakdown(seats, '');
    const expectedSub = seats[0]!.price + seats[1]!.price;
    expect(base.ticketSubtotal).toBe(expectedSub);
    expect(base.venueFee).toBe(2 * TRANSPARENT_VENUE_FEE_PER_SEAT);
    expect(base.promoDiscount).toBe(0);
    expect(base.total).toBe(expectedSub + 2 * TRANSPARENT_VENUE_FEE_PER_SEAT);

    const discounted = calculatePriceBreakdown(seats, 'sightline10');
    expect(discounted.promoCodeApplied).toBe('SIGHTLINE10');
    expect(discounted.promoDiscount).toBe(Math.round(expectedSub * 0.1));
    expect(discounted.total).toBe(base.total - discounted.promoDiscount);
  });

  it('validates promo codes with clear user feedback', () => {
    expect(validatePromoCode('ENCORE15').valid).toBe(true);
    expect(validatePromoCode('INVALID').valid).toBe(false);
    expect(validatePromoCode('').valid).toBe(false);
  });

  it('formats currency, hold timers, order IDs, and deterministic QR matrices', () => {
    expect(formatCurrency(245)).toBe('$245');
    expect(formatHoldClock(600)).toBe('10:00');
    expect(formatHoldClock(65)).toBe('01:05');
    expect(formatHoldClock(-4)).toBe('00:00');
    expect(generateOrderId('demo-seed')).toMatch(/^SL-2026-\d{4}$/);

    const qrA = generatePassQrMatrix('SL-2026-1024-ORCH-C-R04-S08');
    const qrB = generatePassQrMatrix('SL-2026-1024-ORCH-C-R04-S08');
    expect(qrA.length).toBe(21);
    expect(qrA).toEqual(qrB);
  });
});
