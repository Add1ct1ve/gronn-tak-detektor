# Grønt Tak Detektor

Automatically identify green roofs (sedum/vegetation roofs) in Oslo by analyzing aerial photography from Kartverket. The system fetches RGB imagery via WMTS, retrieves building polygons via WFS, calculates a vegetation index per rooftop, and presents candidates for manual verification.

## How it works

1. **Building polygons** are fetched from Geonorge's INSPIRE WFS service (`bu-core2d:Building`)
2. **Aerial RGB imagery** is fetched from Kartverket's open WMTS ortofoto cache (EPSG:25833)
3. **Excess Green Index (ExG)** is calculated per rooftop: `ExG = 2g - r - b` (normalized RGB)
4. Buildings exceeding the vegetation threshold are flagged as **candidates**
5. Candidates are presented in a **verification UI** for manual review
6. Verified results can be **exported** as CSV or JSON

## Prerequisites

- [Bun](https://bun.sh/) (v1.0+) or Node.js (v18+)
- Git

## Getting started

```bash
# Install dependencies
bun install

# Start the development server
bun run dev
```

Open http://localhost:3000 in your browser.

### First run

1. Click **"Seed test data"** on the dashboard to populate 5 predefined Oslo areas
2. Navigate to **/scan**, select an area, adjust the threshold, and click **Start Scan**
3. The scanner fetches buildings from WFS, then processes each with WMTS imagery
4. When complete, review candidates at **/verify** or browse all results at **/results**

### Recommended settings

- **Threshold**: 0.03 - 0.05 (ExG range is narrower than NDVI)
- **Tile size**: 256 (default, good balance of detail vs speed)
- **Best area to start**: Grünerløkka (mix of old and new buildings, some green roofs)

## Project structure

```
src/
├── app/                    # Next.js App Router pages & API routes
│   ├── api/
│   │   ├── areas/          # GET/POST scan areas
│   │   ├── candidates/     # GET candidates, PATCH to verify
│   │   ├── export/         # GET CSV/JSON export
│   │   ├── scan/           # POST start, GET SSE status, POST cancel
│   │   ├── seed/           # POST seed test data
│   │   └── stats/          # GET dashboard statistics
│   ├── scan/               # Scan configuration & launch page
│   ├── verify/             # Sequential candidate review
│   ├── results/            # Filterable results table + map
│   └── page.tsx            # Dashboard
├── components/
│   ├── ExportButton.tsx    # CSV/JSON download
│   ├── Map.tsx             # Leaflet map with building polygons
│   ├── MapWrapper.tsx      # Dynamic import wrapper (SSR: false)
│   ├── ScanProgress.tsx    # Real-time progress via EventSource
│   ├── StatsPanel.tsx      # Dashboard statistics
│   └── VerifyCard.tsx      # Candidate review card (keyboard: J/N/S)
├── lib/
│   ├── db.ts               # SQLite database (better-sqlite3, WAL mode)
│   ├── geo-utils.ts        # proj4 UTM33↔WGS84, point-in-polygon, bbox helpers
│   ├── image-processing.ts # Sharp: RGB extraction, polygon mask, heatmap overlay
│   ├── ndvi.ts             # Excess Green Index calculation
│   ├── rate-limiter.ts     # Token bucket (18 req/s for Geonorge APIs)
│   ├── scanner.ts          # Scan orchestration singleton (globalThis pattern)
│   ├── seed.ts             # Oslo area seed data (UTM33 coordinates)
│   ├── tile-cache.ts       # Filesystem tile cache with MD5 hashing
│   ├── wfs.ts              # WFS client for INSPIRE building polygons
│   └── wms.ts              # WMTS client for Kartverket ortofoto tiles
└── types/
    ├── database.ts         # DB row interfaces
    └── index.ts            # Shared types (BBox, BuildingFeature, etc.)

scripts/
└── run-scan.ts             # Playwright script for automated scanning

data/                       # Runtime data (gitignored)
cache/                      # Tile cache (gitignored)
```

## API endpoints

| Route | Method | Description |
|-------|--------|-------------|
| `/api/areas` | GET, POST | List/create scan areas |
| `/api/scan/start` | POST | Start a scan job |
| `/api/scan/status` | GET (SSE) | Stream scan progress |
| `/api/scan/cancel` | POST | Cancel running scan |
| `/api/candidates` | GET | List candidates (filter by status) |
| `/api/candidates/[id]` | GET, PATCH | Get/verify a candidate |
| `/api/candidates/[id]/image` | GET | Serve tile images (?type=rgb/ndvi/overlay) |
| `/api/stats` | GET | Dashboard statistics |
| `/api/export` | GET | Export as CSV or JSON (?format=csv) |
| `/api/seed` | POST | Seed Oslo test areas |

## Data sources

- **Building polygons**: [Geonorge INSPIRE WFS](https://wfs.geonorge.no/skwms1/wfs.inspire-bu-core2d) (open, no auth required)
- **Aerial imagery**: [Kartverket open WMTS ortofoto](https://opencache.statkart.no/gatekeeper/gk/gk.open_nib_utm33_wmts_v2) (open, EPSG:25833)

## Automated scanning with Playwright

```bash
# Install Playwright browsers (first time only)
npx playwright install chromium

# Run automated scan (requires dev server running)
npx tsx scripts/run-scan.ts
```

## Tech stack

- **Next.js 14** (App Router, TypeScript)
- **Tailwind CSS** for styling
- **better-sqlite3** for local database (WAL mode)
- **Sharp** for image processing
- **proj4** for coordinate transformations (UTM33 ↔ WGS84)
- **react-leaflet v4** for map display
- **Playwright** for automated browser testing

## Notes

- The system uses **Excess Green Index (ExG)** instead of NDVI because the NIR imagery from Geonorge requires IP registration with Norge digitalt. ExG works with RGB only and is effective for detecting green vegetation on rooftops.
- All coordinates use **EPSG:25833** (UTM zone 33N), the Norwegian national standard.
- The WFS returns data in **EPSG:4258** (ETRS89), which is automatically converted to UTM33.
- Only one scan runs at a time to respect Geonorge API rate limits.
