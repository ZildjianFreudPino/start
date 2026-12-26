export type SectionId =
  | 'PIT'
  | 'ORCH-C'
  | 'ORCH-L'
  | 'ORCH-R'
  | 'BOX-L'
  | 'BOX-R'
  | 'MEZZ'
  | 'BALC';

export type PriceTier = 'vip' | 'prime' | 'standard' | 'value';

export type SeatStatus = 'available' | 'taken';

export type CameraMode = 'overview' | 'section' | 'pov';

export type ZoomLens = '1x' | '2x' | '5x';

export type LightingPreset = 'showtime' | 'house';

export type AcousticGrade = 'Studio Reference' | 'Direct Clarity' | 'Balanced Hall' | 'Panoramic Blend';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface SectionMeta {
  id: SectionId;
  name: string;
  shortName: string;
  tier: PriceTier;
  basePrice: number;
  gate: string;
  levelLabel: string;
  description: string;
  quote: string;
  quoteAuthor: string;
  cameraPosition: Vec3;
  cameraTarget: Vec3;
}

export interface Seat {
  id: string;
  index: number;
  sectionId: SectionId;
  sectionName: string;
  row: string;
  rowIndex: number;
  seatNumber: number;
  label: string;
  code: string;
  tier: PriceTier;
  price: number;
  status: SeatStatus;
  isAisle: boolean;
  position: Vec3;
  eyePosition: Vec3;
  rotationY: number;
  distanceToStage: number;
  elevationMeters: number;
  sightlineScore: number;
  acousticGrade: AcousticGrade;
  viewSummary: string;
}

export interface ConcertEvent {
  id: string;
  title: string;
  artist: string;
  subtitle: string;
  venueName: string;
  city: string;
  dateLabel: string;
  timeLabel: string;
  doorsLabel: string;
  durationLabel: string;
  seed: number;
  priceMultiplier: number;
  stagePalette: {
    primary: string;
    secondary: string;
    accent: string;
    beamHex: number;
    accentHex: number;
  };
  stageVisualMode: 'symphony' | 'aurora' | 'acoustic';
}

export interface SeatFilterState {
  sectionId: SectionId | 'ALL';
  maxPrice: number;
  onlyAisle: boolean;
  onlyBestSightline: boolean;
  minAdjacent: 1 | 2;
}

export interface PriceBreakdown {
  ticketSubtotal: number;
  venueFee: number;
  promoDiscount: number;
  total: number;
  perTicketFee: number;
  promoCodeApplied: string | null;
}

export interface BookedOrder {
  orderId: string;
  eventId: string;
  eventTitle: string;
  artist: string;
  venueName: string;
  dateLabel: string;
  timeLabel: string;
  doorsLabel: string;
  buyerName: string;
  buyerEmail: string;
  createdAtIso: string;
  seats: Array<{
    seatId: string;
    code: string;
    sectionId: SectionId;
    sectionName: string;
    row: string;
    seatNumber: number;
    gate: string;
    price: number;
    sightlineScore: number;
    qrToken: string;
  }>;
  breakdown: PriceBreakdown;
}
