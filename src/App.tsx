import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookingRail } from './components/BookingRail';
import { CheckoutModal } from './components/CheckoutModal';
import { Header } from './components/Header';
import { MiniMapOverlay } from './components/MiniMapOverlay';
import { PassesModal } from './components/PassesModal';
import { VenueViewport3D } from './components/VenueViewport3D';
import { CONCERT_EVENTS, VENUE_SECTIONS } from './data/concerts';
import {
  MAX_SEATS_PER_ORDER,
  SEAT_HOLD_SECONDS,
  calculatePriceBreakdown,
  generateOrderId,
} from './engine/pricing';
import {
  findAdjacentSeat,
  generateVenueSeats,
  hasAvailableAdjacentPair,
} from './engine/venueLayout';
import type {
  BookedOrder,
  CameraMode,
  LightingPreset,
  PriceBreakdown,
  Seat,
  SeatFilterState,
  SectionId,
  ZoomLens,
} from './types/venue';

const ORDERS_STORAGE_KEY = 'sightline.orders.v1';

function loadStoredOrders(): BookedOrder[] {
  try {
    const raw = window.localStorage.getItem(ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as BookedOrder[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function App() {
  const [activeEventId, setActiveEventId] = useState<string>(CONCERT_EVENTS[0]!.id);
  const [orders, setOrders] = useState<BookedOrder[]>(() => loadStoredOrders());

  // Camera & interactive 3D viewport state
  const [cameraMode, setCameraMode] = useState<CameraMode>('overview');
  const [zoomLens, setZoomLens] = useState<ZoomLens>('1x');
  const [lightingPreset, setLightingPreset] = useState<LightingPreset>('showtime');
  const [showMiniMap, setShowMiniMap] = useState<boolean>(false);

  // Selection, inspection, hold clock & filters
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [inspectedSeatId, setInspectedSeatId] = useState<string | null>(null);
  const [povSeatId, setPovSeatId] = useState<string | null>(null);
  const [holdSecondsRemaining, setHoldSecondsRemaining] = useState<number | null>(null);
  const [promoCode, setPromoCode] = useState<string>('');
  const [selectionNotice, setSelectionNotice] = useState<string | null>(null);

  const [filters, setFilters] = useState<SeatFilterState>({
    sectionId: 'ALL',
    maxPrice: 420,
    onlyAisle: false,
    onlyBestSightline: false,
    minAdjacent: 1,
  });

  // Modals
  const [checkoutOpen, setCheckoutOpen] = useState<boolean>(false);
  const [passesOpen, setPassesOpen] = useState<boolean>(false);
  const [highlightedOrderId, setHighlightedOrderId] = useState<string | null>(null);

  const activeEvent = useMemo(
    () => CONCERT_EVENTS.find((ev) => ev.id === activeEventId) ?? CONCERT_EVENTS[0]!,
    [activeEventId]
  );

  // Seats already purchased by this user for the current event
  const bookedSeatIdsForEvent = useMemo(() => {
    const ids = new Set<string>();
    for (const order of orders) {
      if (order.eventId === activeEvent.id) {
        for (const s of order.seats) {
          ids.add(s.seatId);
        }
      }
    }
    return ids;
  }, [orders, activeEvent.id]);

  // Deterministic full 3D venue seat manifest (~1,084 seats)
  const seats = useMemo(
    () => generateVenueSeats(activeEvent, bookedSeatIdsForEvent),
    [activeEvent, bookedSeatIdsForEvent]
  );

  const seatById = useMemo(() => {
    const map = new Map<string, Seat>();
    for (const seat of seats) map.set(seat.id, seat);
    return map;
  }, [seats]);

  const seatByGridKey = useMemo(() => {
    const map = new Map<string, Seat>();
    for (const seat of seats) {
      map.set(`${seat.sectionId}|${seat.rowIndex}|${seat.seatNumber}`, seat);
    }
    return map;
  }, [seats]);

  // Default inspected seat (supports shareable ?seat=<seatId> deep-links into 3D POV)
  useEffect(() => {
    if (inspectedSeatId && seatById.has(inspectedSeatId)) return;
    const params = new URLSearchParams(window.location.search);
    const linkedSeatId = params.get('seat');
    if (linkedSeatId && seatById.has(linkedSeatId)) {
      setInspectedSeatId(linkedSeatId);
      setPovSeatId(linkedSeatId);
      setCameraMode('pov');
      return;
    }
    const featured =
      seats.find((s) => s.sectionId === 'ORCH-C' && s.status === 'available' && s.rowIndex >= 3) ??
      seats.find((s) => s.status === 'available') ??
      seats[0] ??
      null;
    if (featured) {
      setInspectedSeatId(featured.id);
    }
  }, [seats, inspectedSeatId, seatById]);

  // Persist booked orders cleanly
  useEffect(() => {
    try {
      window.localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [orders]);

  // Live 10-minute seat hold countdown when seats are selected
  useEffect(() => {
    if (selectedSeatIds.length === 0) {
      setHoldSecondsRemaining(null);
      return;
    }
    if (holdSecondsRemaining === null) {
      setHoldSecondsRemaining(SEAT_HOLD_SECONDS);
    }
    const timer = window.setInterval(() => {
      setHoldSecondsRemaining((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          setSelectedSeatIds([]);
          setCheckoutOpen(false);
          setSelectionNotice('Your 10-minute seat hold expired. Re-select seats to continue.');
          return null;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [selectedSeatIds.length, holdSecondsRemaining === null]);

  // Matching filtered seats
  const matchingSeats = useMemo(() => {
    return seats.filter((seat) => {
      if (filters.sectionId !== 'ALL' && seat.sectionId !== filters.sectionId) return false;
      if (seat.price > filters.maxPrice) return false;
      if (filters.onlyAisle && !seat.isAisle) return false;
      if (filters.onlyBestSightline && seat.sightlineScore < 93) return false;
      if (filters.minAdjacent === 2 && !hasAvailableAdjacentPair(seat, seatByGridKey)) {
        return false;
      }
      return true;
    });
  }, [seats, filters, seatByGridKey]);

  const matchingSeatIds = useMemo(
    () => new Set(matchingSeats.map((s) => s.id)),
    [matchingSeats]
  );

  const selectedSeatIdSet = useMemo(() => new Set(selectedSeatIds), [selectedSeatIds]);

  const selectedSeats = useMemo(
    () => selectedSeatIds.map((id) => seatById.get(id)).filter((s): s is Seat => Boolean(s)),
    [selectedSeatIds, seatById]
  );

  const inspectedSeat = inspectedSeatId ? (seatById.get(inspectedSeatId) ?? null) : null;
  const povSeat = povSeatId ? (seatById.get(povSeatId) ?? null) : null;

  const breakdown = useMemo(
    () => calculatePriceBreakdown(selectedSeats, promoCode),
    [selectedSeats, promoCode]
  );

  const handleSelectEvent = useCallback((eventId: string) => {
    setActiveEventId(eventId);
    setSelectedSeatIds([]);
    setHoldSecondsRemaining(null);
    setPovSeatId(null);
    setInspectedSeatId(null);
    setCameraMode('overview');
    setSelectionNotice(null);
    setFilters((prev) => ({ ...prev, sectionId: 'ALL' }));
  }, []);

  const handleToggleSeatSelection = useCallback((seat: Seat) => {
    if (seat.status !== 'available') return;
    setSelectionNotice(null);
    setSelectedSeatIds((prev) => {
      if (prev.includes(seat.id)) {
        return prev.filter((id) => id !== seat.id);
      }
      if (prev.length >= MAX_SEATS_PER_ORDER) {
        setSelectionNotice(
          `Orders are limited to ${MAX_SEATS_PER_ORDER} seats at a time to ensure fair access.`
        );
        return prev;
      }
      if (prev.length === 0) {
        setHoldSecondsRemaining(SEAT_HOLD_SECONDS);
      }
      return [...prev, seat.id];
    });
  }, []);

  const handleClickSeatIn3D = useCallback((seat: Seat) => {
    setInspectedSeatId(seat.id);
    setPovSeatId(seat.id);
    setCameraMode('pov');
    setSelectionNotice(null);
  }, []);

  const handleFocusSection = useCallback((sectionId: SectionId | 'ALL') => {
    setFilters((prev) => ({ ...prev, sectionId }));
    setPovSeatId(null);
    if (sectionId === 'ALL') {
      setCameraMode('overview');
    } else {
      setCameraMode('section');
    }
  }, []);

  const handlePreviewSeatPov = useCallback((seat: Seat) => {
    setInspectedSeatId(seat.id);
    setPovSeatId(seat.id);
    setCameraMode('pov');
  }, []);

  const handleExitPov = useCallback(() => {
    setPovSeatId(null);
    setCameraMode(filters.sectionId === 'ALL' ? 'overview' : 'section');
  }, [filters.sectionId]);

  const handleResetOverview = useCallback(() => {
    setPovSeatId(null);
    setFilters((prev) => ({ ...prev, sectionId: 'ALL' }));
    setCameraMode('overview');
    setZoomLens('1x');
  }, []);

  const handleStepAdjacentSeat = useCallback(
    (dir: 'left' | 'right' | 'forward' | 'back') => {
      if (!povSeat) return;
      const neighbor = findAdjacentSeat(seats, povSeat, dir);
      if (neighbor) {
        setInspectedSeatId(neighbor.id);
        setPovSeatId(neighbor.id);
        setCameraMode('pov');
      }
    },
    [povSeat, seats]
  );

  // Keyboard shortcuts for POV navigation & Esc
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (checkoutOpen || passesOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape' && cameraMode === 'pov') {
        handleExitPov();
      } else if (cameraMode === 'pov') {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          handleStepAdjacentSeat('left');
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          handleStepAdjacentSeat('right');
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          handleStepAdjacentSeat('forward');
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          handleStepAdjacentSeat('back');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cameraMode, checkoutOpen, passesOpen, handleExitPov, handleStepAdjacentSeat]);

  const handleConfirmBooking = useCallback(
    ({
      buyerName,
      buyerEmail,
      breakdown: finalBreakdown,
    }: {
      buyerName: string;
      buyerEmail: string;
      breakdown: PriceBreakdown;
    }) => {
      const createdAtIso = new Date().toISOString();
      const orderId = generateOrderId(
        `${activeEvent.id}-${buyerEmail}-${selectedSeats.map((s) => s.id).join(',')}-${createdAtIso}`
      );

      const newOrder: BookedOrder = {
        orderId,
        eventId: activeEvent.id,
        eventTitle: activeEvent.title,
        artist: activeEvent.artist,
        venueName: activeEvent.venueName,
        dateLabel: activeEvent.dateLabel,
        timeLabel: activeEvent.timeLabel,
        doorsLabel: activeEvent.doorsLabel,
        buyerName,
        buyerEmail,
        createdAtIso,
        seats: selectedSeats.map((seat) => ({
          seatId: seat.id,
          code: seat.code,
          sectionId: seat.sectionId,
          sectionName: seat.sectionName,
          row: seat.row,
          seatNumber: seat.seatNumber,
          gate: VENUE_SECTIONS[seat.sectionId].gate,
          price: seat.price,
          sightlineScore: seat.sightlineScore,
          qrToken: `${orderId}-${seat.id}`,
        })),
        breakdown: finalBreakdown,
      };

      setOrders((prev) => [newOrder, ...prev]);
      setSelectedSeatIds([]);
      setHoldSecondsRemaining(null);
      setPromoCode('');
      setCheckoutOpen(false);
      setHighlightedOrderId(orderId);
      setPassesOpen(true);
    },
    [activeEvent, selectedSeats]
  );

  const handleJumpToBookedSeatPov = useCallback(
    (eventId: string, seatId: string) => {
      setPassesOpen(false);
      if (eventId !== activeEventId) {
        setActiveEventId(eventId);
      }
      setInspectedSeatId(seatId);
      setPovSeatId(seatId);
      setCameraMode('pov');
    },
    [activeEventId]
  );

  return (
    <div className="app-shell-svh flex w-full flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Header
        events={CONCERT_EVENTS}
        activeEvent={activeEvent}
        selectedCount={selectedSeats.length}
        holdSecondsRemaining={holdSecondsRemaining}
        bookedOrderCount={orders.length}
        onSelectEvent={handleSelectEvent}
        onOpenPasses={() => {
          setHighlightedOrderId(null);
          setPassesOpen(true);
        }}
        onOpenCheckout={() => setCheckoutOpen(true)}
      />

      <main className="workspace-svh flex w-full flex-1 flex-col lg:flex-row lg:overflow-hidden">
        <div className="relative flex min-w-0 flex-1 flex-col lg:h-full">
          <VenueViewport3D
            event={activeEvent}
            seats={seats}
            selectedSeatIds={selectedSeatIdSet}
            matchingSeatIds={matchingSeatIds}
            cameraMode={cameraMode}
            activeSectionId={filters.sectionId}
            povSeat={povSeat}
            zoomLens={zoomLens}
            lightingPreset={lightingPreset}
            showMiniMap={showMiniMap}
            onSelectSeat={handleClickSeatIn3D}
            onExitPov={handleExitPov}
            onResetOverview={handleResetOverview}
            onChangeZoomLens={setZoomLens}
            onToggleLighting={() =>
              setLightingPreset((prev) => (prev === 'showtime' ? 'house' : 'showtime'))
            }
            onToggleMiniMap={() => setShowMiniMap((prev) => !prev)}
            onStepAdjacentSeat={handleStepAdjacentSeat}
            onToggleSelectPovSeat={handleToggleSeatSelection}
          />

          {showMiniMap && (
            <MiniMapOverlay
              seats={seats}
              selectedSeatIds={selectedSeatIdSet}
              matchingSeatIds={matchingSeatIds}
              activeSectionId={filters.sectionId}
              povSeat={povSeat}
              onSelectSection={(sec) => handleFocusSection(sec)}
              onClose={() => setShowMiniMap(false)}
            />
          )}
        </div>

        <BookingRail
          event={activeEvent}
          seats={seats}
          matchingSeats={matchingSeats}
          selectedSeats={selectedSeats}
          inspectedSeat={inspectedSeat}
          cameraMode={cameraMode}
          filters={filters}
          breakdown={breakdown}
          holdSecondsRemaining={holdSecondsRemaining}
          selectionNotice={selectionNotice}
          onChangeFilters={setFilters}
          onFocusSection={handleFocusSection}
          onInspectSeat={(seat) => setInspectedSeatId(seat.id)}
          onPreviewSeatPov={handlePreviewSeatPov}
          onExitPov={handleExitPov}
          onToggleSeatSelection={handleToggleSeatSelection}
          onRemoveSeat={(seatId) =>
            setSelectedSeatIds((prev) => prev.filter((id) => id !== seatId))
          }
          onOpenCheckout={() => setCheckoutOpen(true)}
        />
      </main>

      {checkoutOpen && selectedSeats.length > 0 && (
        <CheckoutModal
          event={activeEvent}
          selectedSeats={selectedSeats}
          holdSecondsRemaining={holdSecondsRemaining}
          promoCode={promoCode}
          onChangePromoCode={setPromoCode}
          onClose={() => setCheckoutOpen(false)}
          onConfirmBooking={handleConfirmBooking}
        />
      )}

      {passesOpen && (
        <PassesModal
          orders={orders}
          highlightedOrderId={highlightedOrderId}
          onClose={() => setPassesOpen(false)}
          onJumpToSeatPov={handleJumpToBookedSeatPov}
        />
      )}
    </div>
  );
}
export default App;
