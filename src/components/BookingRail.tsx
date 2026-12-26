import {
  Check,
  Eye,
  MapPin,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { SECTION_ORDER, VENUE_SECTIONS } from '../data/concerts';
import {
  MAX_SEATS_PER_ORDER,
  TRANSPARENT_VENUE_FEE_PER_SEAT,
  formatCurrency,
  formatHoldClock,
} from '../engine/pricing';
import type {
  CameraMode,
  ConcertEvent,
  PriceBreakdown,
  Seat,
  SeatFilterState,
  SectionId,
} from '../types/venue';

interface BookingRailProps {
  event: ConcertEvent;
  seats: readonly Seat[];
  matchingSeats: readonly Seat[];
  selectedSeats: readonly Seat[];
  inspectedSeat: Seat | null;
  cameraMode: CameraMode;
  filters: SeatFilterState;
  breakdown: PriceBreakdown;
  holdSecondsRemaining: number | null;
  selectionNotice: string | null;
  onChangeFilters: (next: SeatFilterState) => void;
  onFocusSection: (sectionId: SectionId | 'ALL') => void;
  onInspectSeat: (seat: Seat) => void;
  onPreviewSeatPov: (seat: Seat) => void;
  onExitPov: () => void;
  onToggleSeatSelection: (seat: Seat) => void;
  onRemoveSeat: (seatId: string) => void;
  onOpenCheckout: () => void;
}

export function BookingRail({
  event,
  seats,
  matchingSeats,
  selectedSeats,
  inspectedSeat,
  cameraMode,
  filters,
  breakdown,
  holdSecondsRemaining,
  selectionNotice,
  onChangeFilters,
  onFocusSection,
  onInspectSeat,
  onPreviewSeatPov,
  onExitPov,
  onToggleSeatSelection,
  onRemoveSeat,
  onOpenCheckout,
}: BookingRailProps) {
  const availableTotal = seats.filter((s) => s.status === 'available').length;
  const selectedIds = new Set(selectedSeats.map((s) => s.id));

  // Section-level availability stats
  const sectionStats = SECTION_ORDER.map((id) => {
    const inSection = seats.filter((s) => s.sectionId === id);
    const open = inSection.filter((s) => s.status === 'available');
    const minPrice = open.length > 0 ? Math.min(...open.map((s) => s.price)) : VENUE_SECTIONS[id].basePrice;
    const bestSeat =
      open.slice().sort((a, b) => b.sightlineScore - a.sightlineScore || a.price - b.price)[0] ??
      null;
    return {
      meta: VENUE_SECTIONS[id],
      openCount: open.length,
      minPrice,
      bestSeat,
    };
  });

  // Top 5 recommended available seats matching current filters
  const recommendedSeats = matchingSeats
    .filter((s) => s.status === 'available')
    .slice()
    .sort((a, b) => b.sightlineScore - a.sightlineScore || a.price - b.price)
    .slice(0, 5);

  const inspectedSectionMeta = inspectedSeat ? VENUE_SECTIONS[inspectedSeat.sectionId] : null;
  const isInspectedSelected = inspectedSeat ? selectedIds.has(inspectedSeat.id) : false;
  const isViewingInspectedPov = cameraMode === 'pov' && inspectedSeat !== null;

  // Rule 14: Urgency in plain, truthful human words
  const inventoryCopy =
    filters.sectionId !== 'ALL'
      ? `${sectionStats.find((s) => s.meta.id === filters.sectionId)?.openCount ?? 0} open seats left in ${VENUE_SECTIONS[filters.sectionId].name}`
      : `${availableTotal} open seats left across 8 sections — all-in pricing shown upfront`;

  return (
    <aside
      aria-label="Seat Selection and Booking"
      className="flex w-full max-w-full min-w-0 flex-col border-t border-[var(--border-subtle)] bg-[var(--bg-surface-1)] lg:h-full lg:w-[412px] lg:shrink-0 lg:border-l lg:border-t-0"
    >
      {/* Scrollable Inspector & Filters Area */}
      <div className="custom-scroll flex-1 overflow-y-auto overflow-x-clip px-4 py-5 sm:px-6">
        {/* Event Title & Truthful Inventory Copy (Rule 1 + Rule 14) */}
        <section>
          <p className="text-xs font-medium text-[var(--accent-300)]">{event.artist}</p>
          <h1 className="font-display mt-0.5 text-[30px] leading-[1.08] text-[var(--text-primary)]">
            {event.title}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
              {event.venueName}
            </span>
            <span className="text-[var(--text-muted)]">·</span>
            <span>{event.dateLabel}</span>
            <span className="text-[var(--text-muted)]">·</span>
            <span>{event.timeLabel}</span>
          </div>
          <p className="mt-3 text-xs text-[var(--text-muted)]">{inventoryCopy}</p>
        </section>

        {/* Active Seat Inspector Card */}
        {inspectedSeat && inspectedSectionMeta && (
          <section
            aria-label="Selected seat details"
            className="mt-5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-2)] p-4 shadow-surface"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="code-num text-xs font-semibold text-[var(--accent-300)]">
                  {inspectedSeat.code}
                </p>
                <h2 className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
                  {inspectedSeat.sectionName}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  {inspectedSectionMeta.levelLabel} · {inspectedSectionMeta.gate}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="tabular-price text-lg font-semibold text-[var(--text-primary)]">
                  {formatCurrency(inspectedSeat.price)}
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  +{formatCurrency(TRANSPARENT_VENUE_FEE_PER_SEAT)} venue fee
                </p>
              </div>
            </div>

            {/* Sightline & Acoustic Metrics */}
            <div className="mt-3.5 grid grid-cols-3 gap-2 border-y border-[var(--border-subtle)] py-2.5">
              <div>
                <p className="text-[11px] text-[var(--text-muted)]">Sightline</p>
                <p className="code-num mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
                  {inspectedSeat.sightlineScore}
                  <span className="text-xs text-[var(--text-muted)]">/100</span>
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[var(--text-muted)]">Distance</p>
                <p className="code-num mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
                  {inspectedSeat.distanceToStage}m
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[var(--text-muted)]">Elevation</p>
                <p className="code-num mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
                  {inspectedSeat.elevationMeters >= 0 ? '+' : ''}
                  {inspectedSeat.elevationMeters}m
                </p>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <Volume2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent-400)]" aria-hidden="true" />
              <span className="font-medium text-[var(--text-primary)]">
                {inspectedSeat.acousticGrade}
              </span>
              {inspectedSeat.isAisle && (
                <span className="rounded bg-[var(--bg-surface-3)] px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)]">
                  Aisle access
                </span>
              )}
            </div>

            <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              {inspectedSeat.viewSummary}
            </p>

            {/* Rule 17: Hanging quotation marks on verified passholder note */}
            <blockquote className="mt-3 border-l-2 border-[var(--accent-border)] pl-3">
              <p className="hanging-quote text-xs leading-relaxed text-[var(--text-secondary)]">
                “{inspectedSectionMeta.quote}”
              </p>
              <footer className="mt-1 text-[11px] text-[var(--text-muted)]">
                {inspectedSectionMeta.quoteAuthor}
              </footer>
            </blockquote>

            {/* Primary Inspector Actions (Rule 5: Buttons on one line) */}
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  isViewingInspectedPov ? onExitPov() : onPreviewSeatPov(inspectedSeat)
                }
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-3)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-4)]"
              >
                <Eye className="h-3.5 w-3.5 text-[var(--accent-400)]" aria-hidden="true" />
                <span>{isViewingInspectedPov ? 'Back to hall' : 'Preview view'}</span>
              </button>

              {inspectedSeat.status === 'available' ? (
                <button
                  type="button"
                  onClick={() => onToggleSeatSelection(inspectedSeat)}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                    isInspectedSelected
                      ? 'border border-[var(--accent-border)] bg-[var(--accent-surface)] text-[var(--accent-300)] hover:bg-[var(--bg-surface-3)]'
                      : 'bg-[var(--accent-400)] text-[hsl(224_34%_8%)] shadow-accent hover:bg-[var(--accent-300)]'
                  }`}
                >
                  {isInspectedSelected ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Selected</span>
                    </>
                  ) : (
                    <span>Select seat</span>
                  )}
                </button>
              ) : (
                <span className="inline-flex flex-1 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-1)] px-3 py-2 text-xs text-[var(--text-muted)]">
                  Seat booked
                </span>
              )}
            </div>
          </section>
        )}

        {/* Inline Selection Limit Notice */}
        {selectionNotice && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-surface)] px-3.5 py-2.5 text-xs text-[var(--accent-300)]"
          >
            {selectionNotice}
          </div>
        )}

        {/* Smart Filters */}
        <section className="mt-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent-400)]" aria-hidden="true" />
              <span>Filter Seats</span>
            </div>
            <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <span>Max</span>
              <span className="code-num font-semibold text-[var(--text-primary)]">
                {formatCurrency(filters.maxPrice)}
              </span>
            </label>
          </div>

          <input
            type="range"
            min={120}
            max={420}
            step={10}
            value={filters.maxPrice}
            aria-label="Maximum ticket price"
            onChange={(e) =>
              onChangeFilters({ ...filters, maxPrice: Number(e.target.value) })
            }
            className="mt-2.5 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--bg-surface-3)] accent-[#F2B84B]"
          />

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              aria-pressed={filters.onlyBestSightline}
              onClick={() =>
                onChangeFilters({ ...filters, onlyBestSightline: !filters.onlyBestSightline })
              }
              className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                filters.onlyBestSightline
                  ? 'border-[var(--accent-border)] bg-[var(--accent-surface)] text-[var(--accent-300)]'
                  : 'border-[var(--border-default)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Sightline 93+
            </button>

            <button
              type="button"
              aria-pressed={filters.onlyAisle}
              onClick={() => onChangeFilters({ ...filters, onlyAisle: !filters.onlyAisle })}
              className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                filters.onlyAisle
                  ? 'border-[var(--accent-border)] bg-[var(--accent-surface)] text-[var(--accent-300)]'
                  : 'border-[var(--border-default)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Aisle seats
            </button>

            <button
              type="button"
              aria-pressed={filters.minAdjacent === 2}
              onClick={() =>
                onChangeFilters({
                  ...filters,
                  minAdjacent: filters.minAdjacent === 2 ? 1 : 2,
                })
              }
              className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                filters.minAdjacent === 2
                  ? 'border-[var(--accent-border)] bg-[var(--accent-surface)] text-[var(--accent-300)]'
                  : 'border-[var(--border-default)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              2+ together
            </button>
          </div>
        </section>

        {/* Sections Browser (Rule 1 + Rule 9: Highlight bleed keeps text strictly flush) */}
        <section className="mt-6">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-[var(--text-primary)]">Sections</h2>
            {filters.sectionId !== 'ALL' && (
              <button
                type="button"
                onClick={() => onFocusSection('ALL')}
                className="text-xs text-[var(--accent-300)] hover:underline"
              >
                Show all
              </button>
            )}
          </div>

          <div className="mt-2 space-y-1">
            {sectionStats.map(({ meta, openCount, minPrice, bestSeat }) => {
              const isSelected = filters.sectionId === meta.id;
              return (
                <div
                  key={meta.id}
                  className={`highlight-bleed flex items-center justify-between gap-2 py-2 transition-colors ${
                    isSelected
                      ? 'bg-[var(--accent-surface)]'
                      : 'hover:bg-[var(--bg-surface-2)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onFocusSection(meta.id)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-sm"
                      style={{
                        backgroundColor:
                          meta.tier === 'vip'
                            ? '#D95F76'
                            : meta.tier === 'prime'
                              ? '#4B74D4'
                              : meta.tier === 'value'
                                ? '#395AA6'
                                : '#3F65BF',
                      }}
                    />
                    <span className="min-w-0 flex-1 whitespace-normal">
                      <span className="block truncate text-sm font-medium text-[var(--text-primary)]">
                        {meta.name}
                      </span>
                      <span className="block text-xs text-[var(--text-muted)]">
                        {openCount} open · from{' '}
                        <span className="tabular-price text-[var(--text-secondary)]">
                          {formatCurrency(minPrice)}
                        </span>
                      </span>
                    </span>
                  </button>

                  {bestSeat && (
                    <button
                      type="button"
                      onClick={() => {
                        onInspectSeat(bestSeat);
                        onPreviewSeatPov(bestSeat);
                      }}
                      className="shrink-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 py-1 text-xs text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent-300)]"
                      title={`Jump to 3D seat POV in ${meta.name}`}
                    >
                      3D View
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Top Curated Open Seats */}
        <section className="mt-6 pb-2">
          <div className="flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-400)]" aria-hidden="true" />
            <h2 className="text-xs font-semibold text-[var(--text-primary)]">
              Best Sightlines Available
            </h2>
          </div>

          {recommendedSeats.length === 0 ? (
            <p className="mt-2.5 text-xs text-[var(--text-muted)]">
              No open seats match your current filters. Raise the maximum price or clear a filter.
            </p>
          ) : (
            <div className="mt-2.5 space-y-1.5">
              {recommendedSeats.map((seat) => {
                const isChosen = selectedIds.has(seat.id);
                const isInspected = inspectedSeat?.id === seat.id;
                return (
                  <div
                    key={seat.id}
                    className={`highlight-bleed flex items-center justify-between gap-2 py-2 transition-colors ${
                      isInspected
                        ? 'bg-[var(--bg-surface-3)]'
                        : 'hover:bg-[var(--bg-surface-2)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onInspectSeat(seat);
                        onPreviewSeatPov(seat);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="code-num block text-xs font-semibold text-[var(--text-primary)]">
                        {seat.code}
                      </span>
                      <span className="mt-0.5 block text-xs text-[var(--text-muted)]">
                        Sightline <span className="code-num">{seat.sightlineScore}</span> ·{' '}
                        <span className="code-num">{seat.distanceToStage}m</span>
                        {seat.isAisle ? ' · Aisle' : ''}
                      </span>
                    </button>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="tabular-price text-xs font-semibold text-[var(--text-primary)]">
                        {formatCurrency(seat.price)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleSeatSelection(seat)}
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                          isChosen
                            ? 'border border-[var(--accent-border)] bg-[var(--accent-surface)] text-[var(--accent-300)]'
                            : 'border border-[var(--border-default)] bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:border-[var(--accent-border)]'
                        }`}
                      >
                        {isChosen ? 'Added' : 'Add'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Sticky Bottom Selection & Transparent Checkout Dock */}
      <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/95 px-6 py-4 backdrop-blur-md">
        {selectedSeats.length === 0 ? (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Select up to {MAX_SEATS_PER_ORDER} seats
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Click any glowing seat in 3D to inspect and reserve
              </p>
            </div>
            <ShieldCheck className="h-5 w-5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          </div>
        ) : (
          <div>
            {/* Selected Seats Chips */}
            <div className="flex flex-wrap gap-1.5">
              {selectedSeats.map((seat) => (
                <div
                  key={seat.id}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-border)] bg-[var(--accent-surface)] pl-2 pr-1 py-0.5 text-xs text-[var(--accent-300)]"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onInspectSeat(seat);
                      onPreviewSeatPov(seat);
                    }}
                    className="code-num font-semibold hover:underline"
                    title="Jump to 3D view from this seat"
                  >
                    {seat.sectionId} R{seat.row}·S{seat.seatNumber < 10 ? `0${seat.seatNumber}` : seat.seatNumber}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveSeat(seat.id)}
                    aria-label={`Remove ${seat.label}`}
                    className="inline-flex h-4 w-4 items-center justify-center rounded hover:bg-[var(--bg-surface-3)]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>

            {/* Hold Urgency Copy + All-In Total */}
            <div className="mt-3 flex items-baseline justify-between gap-3">
              <div>
                <p className="text-xs text-[var(--text-secondary)]">
                  {holdSecondsRemaining !== null ? (
                    <>
                      Holding for{' '}
                      <span className="code-num font-semibold text-[var(--accent-300)]">
                        {formatHoldClock(holdSecondsRemaining)}
                      </span>
                    </>
                  ) : (
                    'All-in transparent total'
                  )}
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Includes {formatCurrency(breakdown.venueFee)} venue fee · zero surprise charges
                </p>
              </div>
              <p className="tabular-price text-xl font-semibold text-[var(--text-primary)]">
                {formatCurrency(breakdown.total)}
              </p>
            </div>

            <button
              type="button"
              onClick={onOpenCheckout}
              className="mt-3 w-full rounded-xl bg-[var(--accent-400)] px-4 py-2.5 text-sm font-semibold text-[hsl(224_34%_8%)] shadow-accent transition-colors hover:bg-[var(--accent-300)]"
            >
              Continue to checkout ({selectedSeats.length}{' '}
              {selectedSeats.length === 1 ? 'seat' : 'seats'})
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
