import { CheckCircle2, Eye, Printer, Ticket, X } from 'lucide-react';
import { useEffect } from 'react';
import { formatCurrency } from '../engine/pricing';
import { generatePassQrMatrix } from '../engine/qrCode';
import type { BookedOrder } from '../types/venue';

interface PassesModalProps {
  orders: readonly BookedOrder[];
  highlightedOrderId: string | null;
  onClose: () => void;
  onJumpToSeatPov: (eventId: string, seatId: string) => void;
}

function PassQrSvg({ token }: { token: string }) {
  const matrix = generatePassQrMatrix(token);
  const size = matrix.length;
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      width="84"
      height="84"
      className="rounded-lg bg-[#F5F7FC] p-1.5"
      role="img"
      aria-label={`Digital entry QR code for pass ${token}`}
    >
      {matrix.map((row, r) =>
        row.map((filled, c) =>
          filled ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#0B1120" /> : null
        )
      )}
    </svg>
  );
}

export function PassesModal({
  orders,
  highlightedOrderId,
  onClose,
  onJumpToSeatPov,
}: PassesModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="passes-heading"
      className="fade-group fixed inset-0 z-50 flex items-center justify-center bg-[hsla(224,42%,3%,0.78)] p-4 backdrop-blur-md"
    >
      <div className="relative flex max-h-[92svh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface-1)] shadow-floating">
        <div className="flex items-center justify-between gap-4 border-b border-[var(--border-subtle)] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Ticket className="h-5 w-5 text-[var(--accent-400)]" aria-hidden="true" />
            <div>
              <h2 id="passes-heading" className="font-display text-2xl text-[var(--text-primary)]">
                Your Digital Passes
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {orders.length === 0
                  ? 'Booked passes appear here with scannable entry QR codes.'
                  : `${orders.length} confirmed ${orders.length === 1 ? 'order' : 'orders'} stored on this device`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {orders.length > 0 && (
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-3)]"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Print</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close digital passes"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="custom-scroll flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {orders.length === 0 ? (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-8 text-center">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                No concert passes yet
              </p>
              <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                Inspect any seat in 3D, add it to your reservation, and complete checkout to issue
                your digital passes.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-4 rounded-lg bg-[var(--accent-400)] px-4 py-2 text-xs font-semibold text-[hsl(224_34%_8%)] shadow-accent hover:bg-[var(--accent-300)]"
              >
                Explore 3D venue
              </button>
            </div>
          ) : (
            orders.map((order) => {
              const isJustConfirmed = order.orderId === highlightedOrderId;
              return (
                <article
                  key={order.orderId}
                  className="overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface-2)] shadow-surface"
                >
                  {/* Order confirmation banner */}
                  <div className="pass-sheen flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-3.5">
                    <div>
                      <div className="flex items-center gap-2">
                        {isJustConfirmed && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--status-success-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--status-success)]">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            Confirmed
                          </span>
                        )}
                        <span className="code-num text-xs font-semibold text-[var(--accent-300)]">
                          {order.orderId}
                        </span>
                      </div>
                      <h3 className="font-display mt-1 text-2xl text-[var(--text-primary)]">
                        {order.artist}: {order.eventTitle}
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {order.venueName} · {order.dateLabel} · {order.timeLabel} (Doors{' '}
                        {order.doorsLabel})
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-[var(--text-muted)]">Paid in full</p>
                      <p className="tabular-price text-lg font-semibold text-[var(--text-primary)]">
                        {formatCurrency(order.breakdown.total)}
                      </p>
                    </div>
                  </div>

                  {/* Individual Seat Passes */}
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {order.seats.map((seat) => (
                      <div
                        key={seat.seatId}
                        className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="code-num text-sm font-semibold text-[var(--text-primary)]">
                            {seat.code}
                          </p>
                          <p className="text-xs text-[var(--text-secondary)]">
                            {seat.sectionName} · {seat.gate}
                          </p>
                          <p className="text-xs text-[var(--text-muted)]">
                            Passholder: {order.buyerName} · Sightline{' '}
                            <span className="code-num">{seat.sightlineScore}/100</span>
                          </p>
                          <div className="pt-2">
                            <button
                              type="button"
                              onClick={() => onJumpToSeatPov(order.eventId, seat.seatId)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-3)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent-300)]"
                            >
                              <Eye className="h-3.5 w-3.5 text-[var(--accent-400)]" aria-hidden="true" />
                              <span>Re-open 3D seat view</span>
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-col items-center gap-1 shrink-0">
                          <PassQrSvg token={seat.qrToken} />
                          <span className="code-num text-[10px] text-[var(--text-muted)]">
                            {seat.qrToken.slice(-8)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
