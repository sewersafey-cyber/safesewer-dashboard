# SafeSewer admin dashboard (Next.js)

Owner: Nandkishor. Status: **working demo on SIMULATED data**. Not connected to real sensors. Nothing here has been field tested.

React + Next.js (App Router, TypeScript), exported as a static website. Charts: Chart.js. Map: Leaflet + OpenStreetMap.

## Run on your laptop
```bash
npm install
npm run dev        # http://localhost:3000
```

## Build the website
```bash
npm run build      # writes a plain static site to ./out
npx serve out      # preview it
```

## Login and roles
- Everyone signs in at `/login/`. Staff roles: **admin** and **supervisor** (same rights on the dashboard). Cleaners (workers) use the mobile app and cannot sign in here.
- Live backend: the first admin is `admin`, with the password set by `ADMIN_PASSWORD` on the backend server.
- Built-in simulator: demo accounts `admin / admin123` and `supervisor / super123` (simulator only).
- The token is kept in the browser and sent as `Authorization: Bearer …`. If the server says 401, the site logs out and returns to the login page. **The server enforces the roles.** Hiding buttons in the website is not security.

## Data source
- **Live backend** (default): `https://safesewer-backend-one8.onrender.com/api/v1`. Change it with the `NEXT_PUBLIC_API_BASE` environment variable at build time, or add `?api=<url>` to the page address once.
  It is a free server that sleeps after 15 minutes idle. Open the site about a minute before recording. The top bar shows "backend not answering yet… retrying" while it wakes.
- **Built-in simulator**: pick "Built-in simulator" under *Data source* on the left, or open `?source=sim`. Works offline, good for practising the video. It also has a "Node offline" scenario.

The choice is remembered in the browser. Both modes show SIMULATED tags.

## Pages
Overview & map · Manholes · Manhole profile (`/manhole/?id=MH-PN-002`) · Alerts · Tasks & workers · Which changed first · DRP & SHI · Methane hotspots · Before / after · Device health · Reports & audit (CSV, PDF via print, audit trail).

## Deploy for a public link (free)
**Render** (same place as the backend): New → Blueprint → pick this repo. It reads `render.yaml` (static site, build `npm ci && npm run build`, publish `out`).
**Vercel** also works: import the repo, framework Next.js, no settings needed.

## Safety rules built in
- Never shows "safe". The best state is "No active alert".
- Gas is always "raw sensor value, not ppm".
- Every alert shows: "Do not enter. Follow your supervisor and use a certified gas detector."
- SHI is labelled as pipe condition, not worker safety, and shows "Insufficient data" when data is poor.
- Alert limits come from the backend (`/config/limits`), fixed by the team, never learned. `lib/config.ts` only holds a fallback copy.

## Code map
- `app/` one folder per page, `app/layout.tsx` wraps everything in `components/Shell.tsx` (top bar, menu, demo controls, safety footer).
- `components/AppContext.tsx` API client + 5-second polling (`usePoll`).
- `lib/api.ts` live/simulator switch. `lib/mock-api.js` the built-in simulator (same API shapes as the backend, contract v0.3).
- `components/LineChart.tsx`, `components/MapView.tsx`, `components/Scores.tsx` (DRP/SHI, follows `SCORES_CONTRACT.md`).
