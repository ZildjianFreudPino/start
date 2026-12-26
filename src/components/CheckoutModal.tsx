import { CheckCircle2, Clock, CreditCard, Lock, Tag, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  calculatePriceBreakdown,
  formatCurrency,
  formatHoldClock,
  validatePromoCode,
} from '../engine/pricing';
import type { ConcertEvent, PriceBreakdown, Seat } from '../types/venue';

interface CheckoutModalProps {
  event: ConcertEvent;
  selectedSeats: readonly Seat[];
  holdSecondsRemaining: number | null;
  promoCode: string;
  onChangePromoCode: (code: string) => void;
  onClose: () => void;
  onConfirmBooking: (details: {
    buyerName: string;
    buyerEmail: string;
    breakdown: PriceBreakdown;
  }) => void;
}

function formatCardInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function formatExpiryInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length >= 3) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }
  return digits;
}

export function CheckoutModal({
  event,
  selectedSeats,
  holdSecondsRemaining,
  promoCode,
  onChangePromoCode,
  onClose,
  onConfirmBooking,
}: CheckoutModalProps) {
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [cardNumber, setCardNumber] = useState('4242 4242 4242 4242');
  const [cardExpiry, setCardExpiry] = useState('09/29');
  const [cardCvc, setCardCvc] = useState('408');
  const [promoDraft, setPromoDraft] = useState(promoCode);
  const [promoFeedback, setPromoFeedback] = useState<{ valid: boolean; message: string } | null>(
    promoCode ? validatePromoCode(promoCode) : null
  );
  const [formError, setFormError] = useState<string | null>(null);

  const breakdown = calculatePriceBreakdown(selectedSeats, promoCode);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleApplyPromo = () => {
    const res = validatePromoCode(promoDraft);
    setPromoFeedback(res);
    if (res.valid) {
      onChangePromoCode(promoDraft.trim().toUpperCase());
    } else {
      onChangePromoCode('');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = buyerName.trim();
    const trimmedEmail = buyerEmail.trim();
    const digitsOnly = cardNumber.replace(/\D/g, '');

    if (trimmedName.length < 2) {
      setFormError('Enter the full name to print on your concert passes.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFormError('Enter a valid email address for digital pass delivery.');
      return;
    }
    if (digitsOnly.length < 15) {
      setFormError('Enter a valid 16-digit card number.');
      return;
    }
    if (!/^\d{2}\/\d{2}$/.test(cardExpiry)) {
      setFormError('Enter card expiry in MM/YY format.');
      return;
    }
    if (!/^\d{3,4}$/.test(cardCvc.trim())) {
      setFormError('Enter a 3 or 4 digit security code.');
      return;
    }

    setFormError(null);
    onConfirmBooking({
      buyerName: trimmedName,
      buyerEmail: trimmedEmail,
      breakdown,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-heading"
      className="fade-group fixed inset-0 z-50 flex items-center justify-center bg-[hsla(224,42%,3%,0.76)] p-4 backdrop-blur-md"
    >
      <div className="relative flex max-h-[92svh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface-1)] shadow-floating">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[var(--border-subtle)] px-6 py-4">
          <div>
            <h2 id="checkout-heading" className="font-display text-2xl text-[var(--text-primary)]">
              Complete Reservation
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {event.artist}: {event.title} · {event.dateLabel}
            </p>
          </div>

          <div className="flex items-center gap-3">
            {holdSecondsRemaining !== null && (
              <div className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-surface)] px-3 py-1 text-xs text-[var(--accent-300)]">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="code-num font-semibold">
                  {formatHoldClock(holdSecondsRemaining)}
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close checkout"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="custom-scroll flex-1 overflow-y-auto px-6 py-5">
          <div className="grid gap-6 md:grid-cols-2">
            {/* Left Column: Buyer & Payment Fields */}
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="buyer-name"
                  className="block text-xs font-semibold text-[var(--text-primary)]"
                >
                  Passholder full name
                </label>
                <input
                  id="buyer-name"
                  type="text"
                  required
                  autoComplete="name"
                  placeholder="Alex Mercer"
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </div>

              <div>
                <label
                  htmlFor="buyer-email"
                  className="block text-xs font-semibold text-[var(--text-primary)]"
                >
                  Email for instant digital passes
                </label>
                <input
                  id="buyer-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="alex@example.com"
                  value={buyerEmail}
                  onChange={(e) => setBuyerEmail(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </div>

              <div className="border-t border-[var(--border-subtle)] pt-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                    <CreditCard className="h-3.5 w-3.5 text-[var(--accent-400)]" aria-hidden="true" />
                    Payment method
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">Demo test card ready</span>
                </div>

                <div className="mt-2.5 space-y-3">
                  <div>
                    <label htmlFor="card-number" className="sr-only">
                      Card number
                    </label>
                    <input
                      id="card-number"
                      type="text"
                      inputMode="numeric"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(formatCardInput(e.target.value))}
                      className="code-num w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="card-expiry" className="sr-only">
                        Card expiry
                      </label>
                      <input
                        id="card-expiry"
                        type="text"
                        inputMode="numeric"
                        placeholder="MM/YY"
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(formatExpiryInput(e.target.value))}
                        className="code-num w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)]"
                      />
                    </div>
                    <div>
                      <label htmlFor="card-cvc" className="sr-only">
                        Card security code
                      </label>
                      <input
                        id="card-cvc"
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        placeholder="CVC"
                        value={cardCvc}
                        onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        className="code-num w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--text-primary)]"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Order Manifest & Promo */}
            <div className="flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-4">
              <div>
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  Reserved Seats ({selectedSeats.length})
                </h3>
                <ul className="mt-2.5 space-y-2">
                  {selectedSeats.map((seat) => (
                    <li
                      key={seat.id}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="code-num font-semibold text-[var(--text-primary)]">
                          {seat.code}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {seat.sectionName} · Sightline {seat.sightlineScore}
                        </p>
                      </div>
                      <span className="tabular-price font-semibold text-[var(--text-primary)]">
                        {formatCurrency(seat.price)}
                      </span>
                    </li>
                  ))}
                </ul>

                {/* Promo Code */}
                <div className="mt-4 border-t border-[var(--border-subtle)] pt-3.5">
                  <label
                    htmlFor="promo-input"
                    className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]"
                  >
                    <Tag className="h-3 w-3 text-[var(--accent-400)]" aria-hidden="true" />
                    Promo code (try <span className="code-num text-[var(--text-primary)]">SIGHTLINE10</span>)
                  </label>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      id="promo-input"
                      type="text"
                      value={promoDraft}
                      onChange={(e) => setPromoDraft(e.target.value)}
                      placeholder="SIGHTLINE10"
                      className="code-num min-w-0 flex-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs uppercase text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                    />
                    <button
                      type="button"
                      onClick={handleApplyPromo}
                      className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-3)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-4)]"
                    >
                      Apply
                    </button>
                  </div>
                  {promoFeedback && (
                    <p
                      className={`mt-1.5 text-xs ${
                        promoFeedback.valid
                          ? 'text-[var(--status-success)]'
                          : 'text-[var(--status-danger)]'
                      }`}
                    >
                      {promoFeedback.message}
                    </p>
                  )}
                </div>
              </div>

              {/* Price Breakdown */}
              <div className="mt-4 space-y-1.5 border-t border-[var(--border-subtle)] pt-3.5 text-xs">
                <div className="flex justify-between text-[var(--text-secondary)]">
                  <span>Tickets ({selectedSeats.length})</span>
                  <span className="tabular-price">{formatCurrency(breakdown.ticketSubtotal)}</span>
                </div>
                <div className="flex justify-between text-[var(--text-secondary)]">
                  <span>Venue preservation fee</span>
                  <span className="tabular-price">{formatCurrency(breakdown.venueFee)}</span>
                </div>
                {breakdown.promoDiscount > 0 && (
                  <div className="flex justify-between text-[var(--status-success)]">
                    <span>Promo ({breakdown.promoCodeApplied})</span>
                    <span className="tabular-price">-{formatCurrency(breakdown.promoDiscount)}</span>
                  </div>
                )}
                <div className="flex items-baseline justify-between border-t border-[var(--border-subtle)] pt-2.5 text-sm font-semibold text-[var(--text-primary)]">
                  <span>Total due</span>
                  <span className="tabular-price text-lg">{formatCurrency(breakdown.total)}</span>
                </div>
              </div>
            </div>
          </div>

          {formError && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-[var(--status-danger)]/40 bg-[var(--status-danger-bg)] px-3.5 py-2.5 text-xs text-[var(--status-danger)]"
            >
              {formError}
            </div>
          )}

          {/* Footer Submit */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
            <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
              <Lock className="h-3.5 w-3.5 text-[var(--status-success)]" aria-hidden="true" />
              Instant verified passes · Zero hidden checkout fees
            </span>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-2)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-3)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-400)] px-5 py-2 text-xs font-semibold text-[hsl(224_34%_8%)] shadow-accent transition-colors hover:bg-[var(--accent-300)]"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Confirm &amp; issue passes · {formatCurrency(breakdown.total)}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
