# Leonida 100% Tracker

Personal, offline-capable web app (PWA) to track the 35 requirements of the in-game
"100% Completion" screen, with per-location sub-tasks.

- `data.js` — catalog (requirements, required/total counts, optional location names) + starting snapshot
- `app.js` — app logic (vanilla JS, no build step)
- `style.css`, `index.html`, `manifest.webmanifest`, `sw.js`, `icons/`

Progress is stored in the browser (localStorage) on the device only. Use Settings > Export to back it up.

Fan-made, not affiliated with Rockstar Games.
