# Sightline — Interactive 3D Concert Seat Preview & Spatial Ticketing

Sightline lets concertgoers step directly into any seat in a real-time 3D concert hall before buying tickets. Compare exact eye-level sightlines, test `1x / 2x / 5x` camera framing, switch between concert showtime lighting and full house lights, filter by acoustic rating or price, and book with transparent all-in pricing into scannable digital QR passes.

## Architecture & Performance Engineering

- **Zero-Lag 3D Rendering (`src/engine/Venue3DEngine.ts`)**:
  - Built directly on Three.js without React reconciler overhead inside the render loop.
  - Renders **1,084 individually clickable 3D seats** across 8 sections in **2 `THREE.InstancedMesh` draw calls**.
  - Uses pre-allocated scratch vectors/matrices/colors for zero per-frame garbage-collection stutter, capped DPR (`<= 1.75`), throttled pointer raycasting, and throttled live LED concert stage canvas rendering.
  - Critically damped exponential camera smoothing between **Arena Overview**, **Section Focus**, and **Seat Eye-Level POV** (`seat.eyePosition -> stage focal target`), with `prefers-reduced-motion` support and live FPS/draw-call HUD telemetry.
- **Spatial Data & Sightline Engine (`src/engine/venueLayout.ts`)**:
  - Deterministic venue layout generator for Meridian Concert Hall (Floor Pit, Orchestra Center/Left/Right, West & East Acoustic Boxes, Mezzanine Dress Circle, Grand Balcony).
  - Computes real 3D distance-to-stage, elevation relative to stage deck, sightline score (`0–100`), acoustic grade, aisle flags, and adjacent seat navigation (`ArrowLeft/Right/Up/Down` in POV mode).
- **End-to-End Booking Flow (`src/components/CheckoutModal.tsx`, `src/components/PassesModal.tsx`)**:
  - Up to 6 seats per order with live 10-minute reservation hold countdown.
  - Upfront all-in pricing with flat `$12` venue fee and promo code support (`SIGHTLINE10`, `ENCORE15`).
  - Persistent digital passes (`localStorage`) with deterministic 21×21 SVG QR codes and one-click **"Re-open 3D seat view"** directly from any booked ticket.

## Scripts

```bash
npm install
npm run dev          # Start local development server
npm run typecheck    # Strict TypeScript verification
npm run test         # Run Vitest unit & UI integration suite
npm run verify:rules # Audit all 17 pre-publish craftsmanship rules
npm run build        # Production typecheck + Vite bundle
```

See [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) for full design tokens and pre-publish craft standards.

## Deployment

- **GitHub Pages (Automated CI/CD)**: Pushing to `main` triggers [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml), which runs `typecheck`, `test`, `verify:rules`, and `build`, then publishes `dist/` automatically to GitHub Pages (`https://zildjianfreudpino.github.io/start/`).
  - *One-time GitHub repo setting (if not yet enabled)*: In **Settings → Pages → Build and deployment → Source**, select **GitHub Actions**.
- **Vercel / Netlify Ready**: Includes [`vercel.json`](./vercel.json) and [`netlify.toml`](./netlify.toml) with immutable asset caching and security headers for zero-config edge deployment.
