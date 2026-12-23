# Minesweeper

Modern, mobile-first, client-only Minesweeper for the 718labs games suite.

**Play:** https://718labs.github.io/minesweeper/

- Daily board (same for everyone) with streak, plus Beginner / Intermediate / Expert
- First-click-safe opening, flood reveal, flags (long-press, right-click, or
  Flag mode), chording
- Best times and stats per difficulty, save/resume — all in `localStorage`
- Light/dark themes, Web Audio sounds with mute, shareable results
- Zero-build vanilla HTML/CSS/ES modules; no server, no account

## Develop

Static site — serve the repo root with any file server, e.g.
`python3 -m http.server`. Tests: `npm test`. Syntax: `npm run check`.
See `SPEC.md` for the full spec and asset-versioning rule.

## Deploy

GitHub Pages from `main` branch, root folder.
