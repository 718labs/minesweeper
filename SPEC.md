# Minefield — Spec

718labs game. Client-only, zero-build vanilla HTML/CSS/ES modules, GitHub Pages
from `main` root at https://718labs.github.io/minesweeper/. No server
components, no accounts; all state in `localStorage`.

Display name is **Minefield** (renamed Dec 24, 2026). The URL stays
`/minesweeper/` and the repo stays `718labs/minesweeper` so existing
installs, bookmarks, and saved stats keep working.

## Style
Modeled on the Five Dice / Five Letters / Solitaire / Sudoku style guide: deep
slate `#0F172A`, surface `#1E293B`, felt emerald `#10B981`, amber `#F59E0B`,
Space Grotesk display, Inter body, JetBrains Mono numbers. Mobile-first,
responsive, modern clean, a bit gamey. Light theme toggle included.
Shared tokens in `src/styles/tokens.css`. Classic number colors, restyled.

## Gameplay
- Difficulties: Beginner 9×9 · 10 mines, Intermediate 16×16 · 40,
  Expert 30×16 · 99. Board cells scale to fit the screen; Expert keeps a
  minimum cell size and scrolls sideways on phones.
- **First-click safe**: mines are placed after the first reveal, excluding the
  clicked cell and its neighbors, so the opening always floods.
- Flood reveal of zero regions; flags via long-press, right-click, or Flag
  mode toggle for touch; **chording** on a satisfied number; mine counter,
  timer, face button for new game; loss reveals all mines and marks wrong
  flags; win auto-flags the rest.
- **Daily board**: date-seeded (mulberry32), same board for everyone,
  difficulty rotates by weekday, center 3×3 kept clear as the safe opening
  (marked until first reveal); streak + solved dates in localStorage.
- Best times and stats per difficulty (played/won/win %/best/average) in
  localStorage; in-progress game saves and resumes.
- Web Audio sounds with mute; rules and stats dialogs; share result.

## Assets & caching
CSS/JS URLs in `index.html` carry `?v=YYYYMMDD-<short-sha>`. **Bump the
version on every CSS/JS change** so returning browsers don't serve stale
assets (lesson from Five Dice, Dec 22, 2026).
Favicons: `favicon.ico`, `favicon-32.png`, `apple-touch-icon.png`,
`icon-192.png` (PNG/ICO, not SVG-only).

## Tests
`npm test` — engine tests: presets, mine count/adjacency, first-click safety,
flood, loss, flags, chord (right and wrong), win auto-flag, daily
determinism, serialize round-trip.
`npm run check` — syntax check.

## PWA (installable)
- `manifest.webmanifest`: standalone display, theme/background from game
  tokens, 192/512 `any` icons + 512 `maskable` icon (safe-zone padded).
- `sw.js`: precaches the app shell (index, versioned CSS/JS, manifest,
  icons); cache-first static assets, network-first navigation with cache
  fallback; `skipWaiting`/`clients.claim`; old caches deleted on activate.
- Cache name is tied to the asset version (`?v=20261224-mf01` in
  `index.html`): **bump the asset version and the `sw.js` CACHE name
  together** on every CSS/JS change, or installed PWAs keep stale assets.
- Install affordance:
- Rules/help includes permanent “Install on your phone” instructions
  (Android, iPhone/iPad Safari, desktop Chrome/Edge). `beforeinstallprompt` button where supported; iOS
  Share → Add to Home Screen hint. Dismissible, remembered in
  localStorage; hidden when already running standalone.
