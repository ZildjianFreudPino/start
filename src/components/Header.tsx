import { Calendar, ChevronDown, Clock, Ticket } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatHoldClock } from '../engine/pricing';
import type { ConcertEvent } from '../types/venue';

interface HeaderProps {
  events: readonly ConcertEvent[];
  activeEvent: ConcertEvent;
  selectedCount: number;
  holdSecondsRemaining: number | null;
  bookedOrderCount: number;
  onSelectEvent: (eventId: string) => void;
  onOpenPasses: () => void;
  onOpenCheckout: () => void;
}

export function Header({
  events,
  activeEvent,
  selectedCount,
  holdSecondsRemaining,
  bookedOrderCount,
  onSelectEvent,
  onOpenPasses,
  onOpenCheckout,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-30 h-[60px] w-full border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/92 backdrop-blur-md">
      <div className="flex h-full w-full items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6">
        {/* Brand Wordmark + Event Switcher */}
        <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-5">
          <div className="flex items-center gap-2 shrink-0">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect
                x="2"
                y="2"
                width="20"
                height="20"
                rx="5"
                stroke="#F2B84B"
                strokeWidth="1.75"
              />
              <path
                d="M6.5 16.5C8.5 12.2 15.5 12.2 17.5 16.5"
                stroke="#F2B84B"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
              <path
                d="M8.5 12.5C10.2 9.8 13.8 9.8 15.5 12.5"
                stroke="#9AB4F2"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <circle cx="12" cy="7.5" r="1.4" fill="#F2B84B" />
            </svg>
            <span className="hidden xs:inline sm:inline text-sm font-semibold tracking-tight text-[var(--text-primary)]">
              Sightline
            </span>
          </div>

          <div className="hidden h-4 w-px bg-[var(--border-default)] sm:block" aria-hidden="true" />

          {/* Concert Selector Dropdown */}
          <div ref={menuRef} className="relative min-w-0 flex-1 sm:flex-initial">
            <button
              type="button"
              aria-expanded={menuOpen}
              aria-haspopup="listbox"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="inline-flex max-w-full sm:max-w-[340px] items-center gap-1.5 sm:gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-1)] px-2.5 sm:px-3 py-1.5 text-left text-xs text-[var(--text-primary)] transition-colors hover:border-[var(--border-default)] hover:bg-[var(--bg-surface-2)]"
            >
              <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--accent-400)]" aria-hidden="true" />
              <span className="truncate font-semibold">{activeEvent.artist}</span>
              <span className="hidden md:inline truncate text-[var(--text-muted)]">
                {activeEvent.dateLabel}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform ${
                  menuOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {menuOpen && (
              <div
                role="listbox"
                aria-label="Select concert performance"
                className="fade-group absolute left-0 top-[calc(100%+8px)] z-50 w-[300px] sm:w-[340px] rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-1)] p-2 shadow-floating"
              >
                <p className="px-3 py-1.5 text-xs text-[var(--text-muted)]">
                  Meridian Concert Hall · Season Schedule
                </p>
                <div className="mt-1 space-y-1">
                  {events.map((ev) => {
                    const isActive = ev.id === activeEvent.id;
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        onClick={() => {
                          onSelectEvent(ev.id);
                          setMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
                          isActive
                            ? 'bg-[var(--accent-surface)] text-[var(--text-primary)]'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <div className="min-w-0 whitespace-normal">
                          <div className="truncate text-sm font-semibold text-[var(--text-primary)]">
                            {ev.artist}: {ev.title}
                          </div>
                          <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                            {ev.dateLabel} · {ev.timeLabel}
                          </div>
                        </div>
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: ev.stagePalette.primary }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Controls: Hold Status + Passes + Quick Checkout */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          {selectedCount > 0 && holdSecondsRemaining !== null && (
            <div
              className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-surface)] px-3 py-1 text-xs text-[var(--accent-300)]"
              role="status"
              aria-live="polite"
            >
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Held</span>
              <span className="code-num font-semibold">{formatHoldClock(holdSecondsRemaining)}</span>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenPasses}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-1)] px-2.5 sm:px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-2)]"
          >
            <Ticket className="h-3.5 w-3.5 text-[var(--accent-400)]" aria-hidden="true" />
            <span className="hidden sm:inline">My Passes</span>
            <span className="sm:hidden">Passes</span>
            {bookedOrderCount > 0 && (
              <span className="code-num inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent-400)] px-1 text-[11px] font-semibold text-[hsl(224_34%_8%)]">
                {bookedOrderCount}
              </span>
            )}
          </button>

          {selectedCount > 0 && (
            <button
              type="button"
              onClick={onOpenCheckout}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-400)] px-3.5 py-1.5 text-xs font-semibold text-[hsl(224_34%_8%)] shadow-accent transition-colors hover:bg-[var(--accent-300)]"
            >
              <span>Checkout</span>
              <span className="code-num">({selectedCount})</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
