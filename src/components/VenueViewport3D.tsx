import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Compass,
  Eye,
  Lightbulb,
  Map as MapIcon,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { Venue3DEngine } from '../engine/Venue3DEngine';
import { formatCurrency } from '../engine/pricing';
import type {
  CameraMode,
  ConcertEvent,
  LightingPreset,
  Seat,
  SectionId,
  ZoomLens,
} from '../types/venue';

interface VenueViewport3DProps {
  event: ConcertEvent;
  seats: Seat[];
  selectedSeatIds: ReadonlySet<string>;
  matchingSeatIds: ReadonlySet<string>;
  cameraMode: CameraMode;
  activeSectionId: SectionId | 'ALL';
  povSeat: Seat | null;
  zoomLens: ZoomLens;
  lightingPreset: LightingPreset;
  showMiniMap: boolean;
  onSelectSeat: (seat: Seat) => void;
  onExitPov: () => void;
  onResetOverview: () => void;
  onChangeZoomLens: (lens: ZoomLens) => void;
  onToggleLighting: () => void;
  onToggleMiniMap: () => void;
  onStepAdjacentSeat: (dir: 'left' | 'right' | 'forward' | 'back') => void;
  onToggleSelectPovSeat: (seat: Seat) => void;
}

export function VenueViewport3D({
  event,
  seats,
  selectedSeatIds,
  matchingSeatIds,
  cameraMode,
  activeSectionId,
  povSeat,
  zoomLens,
  lightingPreset,
  showMiniMap,
  onSelectSeat,
  onExitPov,
  onResetOverview,
  onChangeZoomLens,
  onToggleLighting,
  onToggleMiniMap,
  onStepAdjacentSeat,
  onToggleSelectPovSeat,
}: VenueViewport3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<Venue3DEngine | null>(null);

  const [hoveredSeat, setHoveredSeat] = useState<Seat | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [fpsStats, setFpsStats] = useState<{ fps: number; drawCalls: number }>({
    fps: 60,
    drawCalls: 0,
  });
  const [webglError, setWebglError] = useState<string | null>(null);

  // Keep latest callback ref so engine never needs recreating
  const onSelectRef = useRef(onSelectSeat);
  onSelectRef.current = onSelectSeat;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const engine = new Venue3DEngine(el, event, {
      onHoverSeat: (seat, pointer) => {
        setHoveredSeat(seat);
        if (pointer && el) {
          const rect = el.getBoundingClientRect();
          setTooltipPos({
            x: Math.min(rect.width - 220, Math.max(16, pointer.x - rect.left + 16)),
            y: Math.min(rect.height - 110, Math.max(16, pointer.y - rect.top - 12)),
          });
        }
      },
      onSelectSeat: (seat) => {
        onSelectRef.current(seat);
      },
      onFpsSample: (fps, drawCalls) => {
        setFpsStats({ fps, drawCalls });
      },
      onWebGLError: (message) => {
        setWebglError(message);
      },
    });

    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync concert event lighting & stage visuals
  useEffect(() => {
    engineRef.current?.setEvent(event);
  }, [event]);

  // Sync seat geometry & availability
  useEffect(() => {
    engineRef.current?.setSeats(seats, selectedSeatIds, matchingSeatIds);
  }, [seats, selectedSeatIds, matchingSeatIds]);

  // Sync selection, filters & POV highlight
  useEffect(() => {
    engineRef.current?.updateSelectionAndFilters(
      selectedSeatIds,
      matchingSeatIds,
      povSeat?.id ?? null
    );
  }, [selectedSeatIds, matchingSeatIds, povSeat]);

  // Sync camera mode transitions
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (cameraMode === 'pov' && povSeat) {
      engine.enterSeatPov(povSeat);
      setHoveredSeat(null);
    } else if (cameraMode === 'section' && activeSectionId !== 'ALL') {
      engine.focusSection(activeSectionId);
    } else {
      engine.focusOverview();
    }
  }, [cameraMode, activeSectionId, povSeat]);

  // Sync zoom lens
  useEffect(() => {
    engineRef.current?.setZoomLens(zoomLens);
  }, [zoomLens]);

  // Sync lighting preset
  useEffect(() => {
    engineRef.current?.setLightingPreset(lightingPreset);
  }, [lightingPreset]);

  const isPovSeatSelected = povSeat ? selectedSeatIds.has(povSeat.id) : false;

  return (
    <div className="viewport-3d-frame relative w-full overflow-hidden bg-[var(--bg-canvas)] select-none">
      {/* Three.js WebGL Mount */}
      <div ref={containerRef} className="absolute inset-0 h-full w-full" />

      {/* Graceful fallback if WebGL is unavailable */}
      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center p-6 bg-[var(--bg-canvas)]">
          <div className="max-w-md rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-2)] p-6 shadow-surface">
            <h2 className="font-display text-2xl text-[var(--text-primary)]">
              3D Hardware View Unavailable
            </h2>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              Your browser reported a WebGL initialization error ({webglError}). You can still pick
              seats using the interactive 2D venue map and section controls.
            </p>
          </div>
        </div>
      )}

      {/* Rule 6: Eased multi-stop top scrim */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 scrim-top" />

      {/* Top Viewport HUD — strictly aligned to rail gutter */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 px-4 pt-4 sm:px-6">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          {cameraMode === 'pov' && povSeat ? (
            <div className="fade-group flex items-center gap-2.5 rounded-full border border-[var(--accent-border)] bg-[var(--bg-surface-1)]/92 px-3.5 py-1.5 backdrop-blur-md shadow-floating">
              <span className="inline-flex h-2 w-2 rounded-full bg-[var(--accent-400)]" />
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                Eye-Level View
              </span>
              <span className="code-num text-xs text-[var(--accent-300)]">{povSeat.code}</span>
            </div>
          ) : (
            <div className="fade-group hidden sm:flex items-center gap-2.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-1)]/88 px-3.5 py-1.5 backdrop-blur-md shadow-surface">
              <Compass className="h-3.5 w-3.5 text-[var(--accent-400)]" aria-hidden="true" />
              <span className="text-xs text-[var(--text-secondary)]">
                Drag to orbit · Click any seat to inspect its 3D view
              </span>
            </div>
          )}
        </div>

        {/* Right HUD Controls: Lighting, 2D Map, Reset, FPS Telemetry */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleLighting}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-default)] bg-[var(--bg-surface-1)]/90 px-3 py-1.5 text-xs text-[var(--text-primary)] backdrop-blur-md transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-2)]"
            title="Switch between concert showtime lighting and full house lights"
          >
            {lightingPreset === 'showtime' ? (
              <>
                <Sparkles className="h-3.5 w-3.5 text-[var(--accent-400)]" aria-hidden="true" />
                <span>Showtime</span>
              </>
            ) : (
              <>
                <Lightbulb className="h-3.5 w-3.5 text-[var(--accent-300)]" aria-hidden="true" />
                <span>House Lights</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleMiniMap}
            aria-pressed={showMiniMap}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs backdrop-blur-md transition-colors ${
              showMiniMap
                ? 'border-[var(--accent-border)] bg-[var(--accent-surface)] text-[var(--accent-300)]'
                : 'border-[var(--border-default)] bg-[var(--bg-surface-1)]/90 text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)]'
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Floor Map</span>
          </button>

          <button
            type="button"
            onClick={cameraMode === 'pov' ? onExitPov : onResetOverview}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-default)] bg-[var(--bg-surface-1)]/90 px-3 py-1.5 text-xs text-[var(--text-primary)] backdrop-blur-md transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-2)]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{cameraMode === 'pov' ? 'Exit POV' : 'Reset'}</span>
          </button>

          {/* Rule 3 & Rule 7: Live FPS Telemetry with slashed zeros */}
          <div
            className="hidden xl:inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-1)]/80 px-2.5 py-1.5 text-[11px] text-[var(--text-muted)] backdrop-blur-md"
            title={`WebGL telemetry: ${fpsStats.fps} FPS across ${seats.length} instanced seats (${fpsStats.drawCalls} draw calls)`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                fpsStats.fps >= 45
                  ? 'bg-[var(--status-success)]'
                  : fpsStats.fps >= 24
                    ? 'bg-[var(--accent-400)]'
                    : 'bg-[var(--status-danger)]'
              }`}
            />
            <span className="code-num">{fpsStats.fps} FPS</span>
          </div>
        </div>
      </div>

      {/* Floating Hover Seat Tooltip (Rule 8: fade-group isolation) */}
      {hoveredSeat && cameraMode !== 'pov' && (
        <div
          className="fade-group pointer-events-none absolute z-20 w-56 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface-1)]/95 p-3 backdrop-blur-md shadow-floating"
          style={{ left: `${tooltipPos.x}px`, top: `${tooltipPos.y}px` }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="code-num text-xs font-semibold text-[var(--text-primary)]">
              {hoveredSeat.code}
            </span>
            <span className="tabular-price text-xs font-semibold text-[var(--accent-300)]">
              {hoveredSeat.status === 'taken' ? 'Booked' : formatCurrency(hoveredSeat.price)}
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">{hoveredSeat.sectionName}</p>
          <div className="mt-2 flex items-center justify-between border-t border-[var(--border-subtle)] pt-1.5 text-[11px] text-[var(--text-muted)]">
            <span className="code-num">Sightline {hoveredSeat.sightlineScore}/100</span>
            <span className="code-num">{hoveredSeat.distanceToStage}m</span>
          </div>
        </div>
      )}

      {/* Rule 6: Eased multi-stop bottom scrim */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-36 scrim-bottom" />

      {/* Bottom Viewport Controls: Either Seat POV Dock OR Legend */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 px-4 pb-4 sm:px-6">
        {cameraMode === 'pov' && povSeat ? (
          <div className="pointer-events-auto fade-group flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface-1)]/92 px-4 py-3 backdrop-blur-lg shadow-floating">
            {/* Lens Framing Switcher (1x / 2x / 5x) */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-[var(--text-muted)] hidden sm:inline">Lens</span>
              <div
                role="group"
                aria-label="Camera zoom framing"
                className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5"
              >
                {(['1x', '2x', '5x'] as ZoomLens[]).map((lens) => (
                  <button
                    key={lens}
                    type="button"
                    onClick={() => onChangeZoomLens(lens)}
                    className={`code-num rounded-md px-2.5 py-1 text-xs transition-colors ${
                      zoomLens === lens
                        ? 'bg-[var(--accent-400)] font-semibold text-[hsl(224_34%_8%)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {lens}
                  </button>
                ))}
              </div>
            </div>

            {/* Adjacent Seat Step Controls */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onStepAdjacentSeat('left')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                aria-label="Step one seat left"
                title="Previous seat (Left arrow)"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onStepAdjacentSeat('forward')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                aria-label="Step one row closer to stage"
                title="Row closer (Up arrow)"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onStepAdjacentSeat('back')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                aria-label="Step one row back"
                title="Row back (Down arrow)"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onStepAdjacentSeat('right')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface-2)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                aria-label="Step one seat right"
                title="Next seat (Right arrow)"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Direct Action inside POV */}
            <div className="flex items-center gap-2">
              {povSeat.status === 'available' ? (
                <button
                  type="button"
                  onClick={() => onToggleSelectPovSeat(povSeat)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                    isPovSeatSelected
                      ? 'border border-[var(--accent-border)] bg-[var(--accent-surface)] text-[var(--accent-300)]'
                      : 'bg-[var(--accent-400)] text-[hsl(224_34%_8%)] shadow-accent hover:bg-[var(--accent-300)]'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {isPovSeatSelected
                      ? 'Seat selected'
                      : `Reserve seat · ${formatCurrency(povSeat.price)}`}
                  </span>
                </button>
              ) : (
                <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3 py-1.5 text-xs text-[var(--text-muted)]">
                  Already booked
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="pointer-events-auto flex flex-wrap items-center gap-x-4 gap-y-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-1)]/88 px-4 py-2 text-xs text-[var(--text-secondary)] backdrop-blur-md shadow-surface">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#4B74D4]" />
              Available
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#D95F76]" />
              Floor / Boxes
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#F2B84B]" />
              Selected
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#222A3D]" />
              Booked
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
