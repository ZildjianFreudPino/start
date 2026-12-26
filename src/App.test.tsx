import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

// Mock the WebGL 3D engine in jsdom so UI workflows are tested cleanly without a GPU context
vi.mock('./engine/Venue3DEngine', () => {
  return {
    Venue3DEngine: class MockVenue3DEngine {
      setEvent() {}
      setSeats() {}
      updateSelectionAndFilters() {}
      setLightingPreset() {}
      setZoomLens() {}
      focusOverview() {}
      focusSection() {}
      enterSeatPov() {}
      dispose() {}
    },
  };
});

describe('Sightline end-to-end booking workflow', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('selects a seat, applies a promo code, completes checkout, and issues a digital pass', () => {
    render(<App />);

    // Verify concert title and seat inspector are rendered
    expect(screen.getByRole('heading', { name: /Echoes of Cinema/i })).toBeInTheDocument();

    // Select the currently inspected open seat
    const selectBtn = screen.getByRole('button', { name: /^Select seat$/i });
    fireEvent.click(selectBtn);

    // Checkout CTA should now appear for 1 seat
    const checkoutCta = screen.getByRole('button', { name: /Continue to checkout \(1 seat\)/i });
    fireEvent.click(checkoutCta);

    // Fill checkout modal form and apply SIGHTLINE10 promo
    expect(screen.getByRole('heading', { name: /Complete Reservation/i })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Passholder full name/i), {
      target: { value: 'Jordan Rivera' },
    });
    fireEvent.change(screen.getByLabelText(/Email for instant digital passes/i), {
      target: { value: 'jordan@sightline.live' },
    });
    fireEvent.change(screen.getByPlaceholderText('SIGHTLINE10'), {
      target: { value: 'SIGHTLINE10' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Apply$/i }));
    expect(screen.getByText(/10% Launch Member Credit applied/i)).toBeInTheDocument();

    // Confirm reservation
    fireEvent.click(screen.getByRole('button', { name: /Confirm & issue passes/i }));

    // Digital pass modal opens with confirmed order and QR code
    expect(screen.getByRole('heading', { name: /Your Digital Passes/i })).toBeInTheDocument();
    expect(screen.getByText(/^Confirmed$/)).toBeInTheDocument();
    expect(screen.getByText(/1 confirmed order stored on this device/i)).toBeInTheDocument();
    expect(screen.getByText(/Jordan Rivera/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Re-open 3D seat view/i })).toBeInTheDocument();
  });

  it('switches into 3D seat POV mode with lens framing controls and adjacent seat stepping', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /Preview view/i }));

    expect(screen.getByText(/Eye-Level View/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '1x' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '2x' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '5x' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '5x' }));
    fireEvent.click(screen.getByRole('button', { name: /Step one seat right/i }));
    fireEvent.click(screen.getByRole('button', { name: /Exit POV/i }));

    expect(screen.queryByText(/Eye-Level View/i)).not.toBeInTheDocument();
  });
});
