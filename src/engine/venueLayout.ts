import { STAGE_FOCAL_POINT, VENUE_SECTIONS } from '../data/concerts';
import type { AcousticGrade, ConcertEvent, Seat, SectionId } from '../types/venue';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

function computeSightlineMetrics(
  sectionId: SectionId,
  x: number,
  y: number,
  z: number,
  rowIndex: number
): {
  distanceToStage: number;
  elevationMeters: number;
  sightlineScore: number;
  acousticGrade: AcousticGrade;
  viewSummary: string;
} {
  const dx = x - STAGE_FOCAL_POINT.x;
  const dy = y + 1.08 - STAGE_FOCAL_POINT.y;
  const dz = z - STAGE_FOCAL_POINT.z;
  const distanceToStage = Math.round(Math.hypot(dx, dy, dz) * 10) / 10;
  const elevationMeters = Math.round((y + 1.08 - 1.35) * 10) / 10;

  // Angle off center axis
  const lateralAngle = Math.abs(Math.atan2(dx, Math.max(4, z - STAGE_FOCAL_POINT.z)));

  // Score rewards direct center axis, ideal 15-28m distance, and good rake
  const distPenalty = Math.max(0, Math.abs(distanceToStage - 19) * 0.72);
  const anglePenalty = lateralAngle * 14.5;
  const balconyBonus = sectionId === 'MEZZ' ? 4.5 : sectionId === 'BOX-L' || sectionId === 'BOX-R' ? 3.0 : 0;
  const frontRowBonus = rowIndex <= 2 ? 2.5 : 0;

  const rawScore = 99 - distPenalty - anglePenalty + balconyBonus + frontRowBonus;
  const sightlineScore = Math.max(76, Math.min(99, Math.round(rawScore)));

  let acousticGrade: AcousticGrade = 'Balanced Hall';
  if (sectionId === 'ORCH-C' || (sectionId === 'MEZZ' && rowIndex <= 3 && Math.abs(x) < 7)) {
    acousticGrade = 'Studio Reference';
  } else if (sectionId === 'PIT' || sectionId === 'BOX-L' || sectionId === 'BOX-R') {
    acousticGrade = 'Direct Clarity';
  } else if (sectionId === 'BALC') {
    acousticGrade = 'Panoramic Blend';
  }

  let viewSummary = 'Unobstructed view of the main stage and overhead lighting rig.';
  if (sectionId === 'PIT') {
    viewSummary = 'Immediate floor-level sightline right beside the runway with full stage detail.';
  } else if (sectionId === 'ORCH-C') {
    viewSummary =
      rowIndex <= 4
        ? 'Centered close-axis view of center stage, runway, and panoramic LED backdrop.'
        : 'Elevated center-axis sweet spot balancing stage intimacy and full lighting width.';
  } else if (sectionId === 'ORCH-L' || sectionId === 'ORCH-R') {
    viewSummary = 'Inward-angled main-floor perspective with clear diagonal view across the stage.';
  } else if (sectionId === 'BOX-L' || sectionId === 'BOX-R') {
    viewSummary = 'Elevated gallery overlook with zero rows ahead and dramatic angle onto stage center.';
  } else if (sectionId === 'MEZZ') {
    viewSummary = 'Elevated front-facing panoramic view framing the full stage, pit, and ceiling rig.';
  } else if (sectionId === 'BALC') {
    viewSummary = 'Steeply raked upper-tier sweep capturing the full hall architecture and light show.';
  }

  return {
    distanceToStage,
    elevationMeters,
    sightlineScore,
    acousticGrade,
    viewSummary,
  };
}

function roundPrice(amount: number): number {
  return Math.round(amount / 5) * 5;
}

export function generateVenueSeats(event: ConcertEvent, bookedIds: ReadonlySet<string> = new Set()): Seat[] {
  const rand = mulberry32(event.seed);
  const seats: Seat[] = [];

  const pushSeat = (
    sectionId: SectionId,
    rowIndex: number,
    seatNumber: number,
    isAisle: boolean,
    x: number,
    y: number,
    z: number,
    rowPriceBoost = 0
  ) => {
    const meta = VENUE_SECTIONS[sectionId];
    const row = pad2(rowIndex + 1);
    const seatPad = pad2(seatNumber);
    const id = `${sectionId}-R${row}-S${seatPad}`;
    const code = `${sectionId} · R${row} · S${seatPad}`;
    const label = `${meta.shortName}, Row ${row}, Seat ${seatPad}`;

    // Face seat directly toward stage center
    const rotationY = Math.atan2(STAGE_FOCAL_POINT.x - x, STAGE_FOCAL_POINT.z - z);

    // Realistic occupancy distribution: front & center slightly fuller, still plenty of inviting choices
    const baseFill =
      sectionId === 'PIT'
        ? 0.54
        : sectionId === 'ORCH-C'
          ? 0.58
          : sectionId === 'BOX-L' || sectionId === 'BOX-R'
            ? 0.45
            : sectionId === 'MEZZ'
              ? 0.48
              : 0.36;

    // Cluster occupancy slightly in realistic pairs
    const centerBias = Math.abs(x) < 4.5 ? 0.08 : -0.04;
    const isSeedTaken = rand() < Math.min(0.74, Math.max(0.18, baseFill + centerBias));
    const status = bookedIds.has(id) || isSeedTaken ? 'taken' : 'available';

    const price = roundPrice((meta.basePrice + rowPriceBoost) * event.priceMultiplier);
    const metrics = computeSightlineMetrics(sectionId, x, y, z, rowIndex);

    seats.push({
      id,
      index: seats.length,
      sectionId,
      sectionName: meta.name,
      row,
      rowIndex,
      seatNumber,
      label,
      code,
      tier: meta.tier,
      price,
      status,
      isAisle,
      position: { x, y, z },
      eyePosition: { x, y: y + 1.08, z },
      rotationY,
      ...metrics,
    });
  };

  // 1. FRONT FLOOR PIT (Rows 01-06 flanking and behind thrust catwalk)
  // Catwalk spans x: [-1.8, 1.8], z: [-12, -5.5]
  for (let r = 0; r < 6; r++) {
    const z = -9.6 + r * 1.15;
    const y = 0.05 + r * 0.08;
    if (r < 4) {
      // Split left and right around the thrust runway
      for (let side = 0; side < 2; side++) {
        const dir = side === 0 ? -1 : 1;
        for (let s = 0; s < 6; s++) {
          const x = dir * (3.1 + s * 0.88);
          const seatNum = side === 0 ? 6 - s : 7 + s;
          const isAisle = s === 0 || s === 5;
          pushSeat('PIT', r, seatNum, isAisle, x, y, z, r === 0 ? 25 : 0);
        }
      }
    } else {
      // Full continuous front pit rows right behind the thrust runway tip
      const cols = 18;
      for (let c = 0; c < cols; c++) {
        const x = (c - (cols - 1) / 2) * 0.88;
        const isAisle = c === 0 || c === cols - 1;
        pushSeat('PIT', r, c + 1, isAisle, x, y, z, 0);
      }
    }
  }

  // 2. ORCHESTRA CENTER (12 raked rows × 18 seats)
  for (let r = 0; r < 12; r++) {
    const z = -0.8 + r * 1.12;
    const y = 0.65 + r * 0.24;
    const cols = 18;
    for (let c = 0; c < cols; c++) {
      const normalized = (c - (cols - 1) / 2) / ((cols - 1) / 2);
      const x = (c - (cols - 1) / 2) * 0.86;
      const subtleCurveZ = z + normalized * normalized * 0.55;
      const isAisle = c === 0 || c === cols - 1;
      const rowBoost = r < 4 ? 20 : r > 8 ? -15 : 0;
      pushSeat('ORCH-C', r, c + 1, isAisle, x, y, subtleCurveZ, rowBoost);
    }
  }

  // 3. ORCHESTRA LEFT & RIGHT (11 rows × 10 seats each, angled gently inward)
  for (let side = 0; side < 2; side++) {
    const dir = side === 0 ? -1 : 1;
    const secId: SectionId = side === 0 ? 'ORCH-L' : 'ORCH-R';
    for (let r = 0; r < 11; r++) {
      const baseZ = -0.5 + r * 1.12;
      const y = 0.72 + r * 0.24;
      const cols = 10;
      for (let c = 0; c < cols; c++) {
        const inwardOffset = c * 0.86;
        const x = dir * (9.4 + inwardOffset * 0.94);
        const z = baseZ - inwardOffset * 0.22;
        const isAisle = c === 0 || c === cols - 1;
        const seatNum = side === 0 ? cols - c : c + 1;
        const rowBoost = r < 3 ? 15 : r > 7 ? -10 : 0;
        pushSeat(secId, r, seatNum, isAisle, x, y, z, rowBoost);
      }
    }
  }

  // 4. SIDE ACOUSTIC BOXES (4 boxes per side × 6 seats each = 48 seats)
  for (let side = 0; side < 2; side++) {
    const dir = side === 0 ? -1 : 1;
    const secId: SectionId = side === 0 ? 'BOX-L' : 'BOX-R';
    for (let boxIdx = 0; boxIdx < 4; boxIdx++) {
      const boxCenterZ = -7.2 + boxIdx * 4.4;
      const y = 5.5 + boxIdx * 0.28;
      for (let subRow = 0; subRow < 2; subRow++) {
        for (let s = 0; s < 3; s++) {
          const x = dir * (17.2 + subRow * 1.05);
          const z = boxCenterZ + (s - 1) * 0.95;
          const seatNum = subRow * 3 + s + 1;
          const isAisle = s === 0 || s === 2;
          pushSeat(secId, boxIdx, seatNum, isAisle, x, y, z, subRow === 0 ? 15 : 0);
        }
      }
    }
  }

  // 5. MEZZANINE DRESS CIRCLE (7 sweeping curved rows × 36 seats)
  for (let r = 0; r < 7; r++) {
    const radius = 29.2 + r * 1.18;
    const y = 6.3 + r * 0.52;
    const cols = 36;
    const halfArc = 0.58; // radians
    for (let c = 0; c < cols; c++) {
      const t = (c / (cols - 1)) * 2 - 1; // -1 to 1
      const angle = t * halfArc;
      const x = Math.sin(angle) * radius;
      const z = -15.5 + Math.cos(angle) * radius;
      const isAisle = c === 0 || c === cols - 1 || c === 11 || c === 12 || c === 23 || c === 24;
      const rowBoost = r === 0 ? 25 : r === 1 ? 15 : 0;
      pushSeat('MEZZ', r, c + 1, isAisle, x, y, z, rowBoost);
    }
  }

  // 6. GRAND BALCONY (6 steeply raked upper curved rows × 42 seats)
  for (let r = 0; r < 6; r++) {
    const radius = 35.6 + r * 1.24;
    const y = 11.4 + r * 0.68;
    const cols = 42;
    const halfArc = 0.56;
    for (let c = 0; c < cols; c++) {
      const t = (c / (cols - 1)) * 2 - 1;
      const angle = t * halfArc;
      const x = Math.sin(angle) * radius;
      const z = -16.2 + Math.cos(angle) * radius;
      const isAisle = c === 0 || c === cols - 1 || c === 13 || c === 14 || c === 27 || c === 28;
      const rowBoost = r === 0 ? 15 : 0;
      pushSeat('BALC', r, c + 1, isAisle, x, y, z, rowBoost);
    }
  }

  return seats;
}

export function findAdjacentSeat(
  seats: readonly Seat[],
  currentSeat: Seat,
  direction: 'left' | 'right' | 'forward' | 'back'
): Seat | null {
  const inSection = seats.filter((s) => s.sectionId === currentSeat.sectionId);
  if (direction === 'left' || direction === 'right') {
    const delta = direction === 'left' ? -1 : 1;
    return (
      inSection.find(
        (s) => s.rowIndex === currentSeat.rowIndex && s.seatNumber === currentSeat.seatNumber + delta
      ) ?? null
    );
  }

  const targetRow = currentSeat.rowIndex + (direction === 'forward' ? -1 : 1);
  const candidates = inSection.filter((s) => s.rowIndex === targetRow);
  if (candidates.length === 0) return null;

  let closest = candidates[0] ?? null;
  let bestDist = Infinity;
  for (const cand of candidates) {
    const d = Math.abs(cand.position.x - currentSeat.position.x);
    if (d < bestDist) {
      bestDist = d;
      closest = cand;
    }
  }
  return closest;
}

export function hasAvailableAdjacentPair(seat: Seat, seatByKey: ReadonlyMap<string, Seat>): boolean {
  if (seat.status !== 'available') return false;
  const leftKey = `${seat.sectionId}|${seat.rowIndex}|${seat.seatNumber - 1}`;
  const rightKey = `${seat.sectionId}|${seat.rowIndex}|${seat.seatNumber + 1}`;
  const left = seatByKey.get(leftKey);
  const right = seatByKey.get(rightKey);
  return left?.status === 'available' || right?.status === 'available';
}
