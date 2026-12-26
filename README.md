# Daymark — Everyday Planner

A calm, offline-ready planner PWA for tasks, events, habits, focus, and reflection.

## Use on iPhone

1. Open **https://vp3509.github.io/daymark-planner/** in **Safari**.
2. Tap **Share** → **Add to Home Screen** → **Add**.
3. Launch Daymark from the Home Screen icon.

Daymark runs full screen and works offline after the first load. All planner data
(tasks, events, habits, journal, focus log) is stored locally on the device using
`localStorage` — there is no account or cloud sync.

## Updating the app

Push changes to the `main` branch; GitHub Pages republishes automatically.
If you change any file cached by the service worker, also bump `VERSION` in
`sw.js` so installed copies refresh their cache.

## Hosting

Static site hosted free on GitHub Pages. No build step required.
