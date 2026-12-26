import { X } from 'lucide-react';
import { STAGE_FOCAL_POINT, VENUE_SECTIONS } from '../data/concerts';
import type { Seat, SectionId } from '../types/venue';

interface MiniMapOverlayProps {
  seats: readonly Seat[];
  selectedSeatIds: ReadonlySet<string>;
  matchingSeatIds: ReadonlySet<string>;
  activeSectionId: SectionId | 'ALL';
  povSeat: Seat | null;
  onSelectSection: (sectionId: SectionId) => void;
  onClose: () => void;
}

export function MiniMapOverlay({
  seats,
  selectedSeatIds,
  matchingSeatIds,
  activeSectionId,
  povSeat,
  onSelectSection,
  onClose,
}: MiniMapOverlayProps) {
  // Map 3D venue coords (x: -22..22, z: -24..31) into SVG viewBox (0..220, 0..230)
  const mapX = (x: number) => 110 + x * 4.55;
  const mapY = (z: number) => 96 + z * 3.65;

  const stageTargetX = mapX(STAGE_FOCAL_POINT.x);
  const stageTargetY = mapY(STAGE_FOCAL_POINT.z);

  return (
    <aside
      aria-label="2D Venue Floor Map"
      className="fade-group absolute bottom-16 left-4 z-20 w-[238px] rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface-1)]/94 p-3 backdrop-blur-lg shadow-floating sm:left-6"
    >
      <div className="flex items-center justify-between gap-2 pb-2">
        <div>
          <p className="text-xs font-semibold text-[var(--text-primary)]">Floor Plan</p>
          <p className="text-[11px] text-[var(--text-muted)]">Click any zone to focus 3D view</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close floor map"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-surface-2)] hover:text-[var(--text-primary)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <svg
        viewBox="0 0 220 226"
        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
        role="img"
        aria-label="Meridian Concert Hall top-down seating map"
      >
        {/* Main Stage & Thrust Runway */}
        <rect
          x={mapX(-12.5)}
          y={mapY(-24)}
          width={25 * 4.55}
          height={12 * 3.65}
          rx="4"
          fill="#1B2438"
          stroke="#D9A13B"
          strokeOpacity="0.65"
          strokeWidth="1"
        />
        <rect
          x={mapX(-1.8)}
          y={mapY(-12)}
          width={3.6 * 4.55}
          height={6.6 * 3.65}
          rx="2"
          fill="#1B2438"
          stroke="#D9A13B"
          strokeOpacity="0.55"
          strokeWidth="0.9"
        />
        <text
          x="110"
          y={mapY(-17.8)}
          textAnchor="middle"
          fill="#F2C15A"
          fontSize="7.5"
          fontWeight="600"
          letterSpacing="1.6"
        >
          STAGE
        </text>

        {/* Subtle clickable section hit zones */}
        {(
          [
            { id: 'PIT' as SectionId, x: 64, y: 58, w: 92, h: 30 },
            { id: 'ORCH-C' as SectionId, x: 70, y: 92, w: 80, h: 52 },
            { id: 'ORCH-L' as SectionId, x: 24, y: 92, w: 44, h: 52 },
            { id: 'ORCH-R' as SectionId, x: 152, y: 92, w: 44, h: 52 },
            { id: 'BOX-L' as SectionId, x: 10, y: 66, w: 18, h: 66 },
            { id: 'BOX-R' as SectionId, x: 192, y: 66, w: 18, h: 66 },
            { id: 'MEZZ' as SectionId, x: 26, y: 146, w: 168, h: 34 },
            { id: 'BALC' as SectionId, x: 16, y: 182, w: 188, h: 36 },
          ] as const
        ).map((zone) => {
          const active = activeSectionId === zone.id;
          return (
            <rect
              key={zone.id}
              x={zone.x}
              y={zone.y}
              width={zone.w}
              height={zone.h}
              rx="4"
              fill={active ? 'rgba(242, 184, 75, 0.12)' : 'transparent'}
              stroke={active ? '#F2B84B' : 'transparent'}
              strokeWidth="1"
              className="cursor-pointer transition-colors hover:fill-[rgba(75,116,212,0.12)]"
              onClick={() => onSelectSection(zone.id)}
            >
              <title>{VENUE_SECTIONS[zone.id].name}</title>
            </rect>
          );
        })}

        {/* Seat dots */}
        {seats.map((seat) => {
          const cx = mapX(seat.position.x);
          const cy = mapY(seat.position.z);
          const isSelected = selectedSeatIds.has(seat.id) || povSeat?.id === seat.id;
          const isAvailable = seat.status === 'available';
          const matches = matchingSeatIds.has(seat.id);

          const fill = isSelected
            ? '#F2B84B'
            : !isAvailable
              ? '#1E2638'
              : !matches
                ? '#1A2233'
                : seat.tier === 'vip'
                  ? '#D95F76'
                  : '#4B74D4';

          return (
            <circle
              key={seat.id}
              cx={cx}
              cy={cy}
              r={isSelected ? 1.85 : 1.05}
              fill={fill}
              pointerEvents="none"
            />
          );
        })}

        {/* Live POV Sightline Cone */}
        {povSeat && (
          <g pointerEvents="none">
            <line
              x1={mapX(povSeat.position.x)}
              y1={mapY(povSeat.position.z)}
              x2={stageTargetX}
              y2={stageTargetY}
              stroke="#F2B84B"
              strokeWidth="1.25"
              strokeDasharray="3 2"
              strokeOpacity="0.85"
            />
            <circle
              cx={mapX(povSeat.position.x)}
              cy={mapY(povSeat.position.z)}
              r="4.2"
              fill="rgba(242, 184, 75, 0.28)"
              stroke="#F2B84B"
              strokeWidth="1.2"
            />
          </g>
        )}
      </svg>
    </aside>
  );
}
