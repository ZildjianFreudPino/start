import { describe, expect, it } from 'vitest';
import { CONCERT_EVENTS } from '../data/concerts';
import {
  findAdjacentSeat,
  generateVenueSeats,
  hasAvailableAdjacentPair,
} from './venueLayout';

describe('venueLayout engine', () => {
  it('generates over 1,000 unique seats across all 8 sections with valid 3D coordinates', () => {
    const seats = generateVenueSeats(CONCERT_EVENTS[0]!);
    expect(seats.length).toBeGreaterThan(1000);

    const uniqueIds = new Set(seats.map((s) => s.id));
    expect(uniqueIds.size).toBe(seats.length);

    const sections = new Set(seats.map((s) => s.sectionId));
    expect(sections.size).toBe(8);

    for (const seat of seats) {
      expect(Number.isFinite(seat.position.x)).toBe(true);
      expect(Number.isFinite(seat.position.y)).toBe(true);
      expect(Number.isFinite(seat.position.z)).toBe(true);
      expect(seat.eyePosition.y).toBeCloseTo(seat.position.y + 1.08, 2);
      expect(seat.sightlineScore).toBeGreaterThanOrEqual(76);
      expect(seat.sightlineScore).toBeLessThanOrEqual(99);
      expect(seat.distanceToStage).toBeGreaterThan(4);
    }
  });

  it('marks explicitly booked seats as taken immediately', () => {
    const initial = generateVenueSeats(CONCERT_EVENTS[0]!);
    const openSeat = initial.find((s) => s.status === 'available');
    expect(openSeat).toBeDefined();

    const updated = generateVenueSeats(CONCERT_EVENTS[0]!, new Set([openSeat!.id]));
    const updatedSeat = updated.find((s) => s.id === openSeat!.id);
    expect(updatedSeat?.status).toBe('taken');
  });

  it('navigates cleanly to adjacent left/right/forward/back seats within a section', () => {
    const seats = generateVenueSeats(CONCERT_EVENTS[0]!);
    const centerSeat = seats.find(
      (s) => s.sectionId === 'ORCH-C' && s.rowIndex === 4 && s.seatNumber === 9
    );
    expect(centerSeat).toBeDefined();

    const left = findAdjacentSeat(seats, centerSeat!, 'left');
    const right = findAdjacentSeat(seats, centerSeat!, 'right');
    const forward = findAdjacentSeat(seats, centerSeat!, 'forward');
    const back = findAdjacentSeat(seats, centerSeat!, 'back');

    expect(left?.seatNumber).toBe(8);
    expect(right?.seatNumber).toBe(10);
    expect(forward?.rowIndex).toBe(3);
    expect(back?.rowIndex).toBe(5);
  });

  it('detects available adjacent seat pairs accurately', () => {
    const seats = generateVenueSeats(CONCERT_EVENTS[0]!);
    const map = new Map(seats.map((s) => [`${s.sectionId}|${s.rowIndex}|${s.seatNumber}`, s]));
    const paired = seats.filter((s) => hasAvailableAdjacentPair(s, map));
    expect(paired.length).toBeGreaterThan(100);
    for (const s of paired) {
      expect(s.status).toBe('available');
    }
  });
});
