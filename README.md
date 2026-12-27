# Daymark — Everyday Planner

A calm, offline-ready planner PWA for tasks, events, habits, focus, and reflection.

## Use on iPhone

1. Open **https://vp3509.github.io/daymark-planner/** in **Safari**.
2. Tap **Share** → **Add to Home Screen** → **Add**.
3. Launch Daymark from the Home Screen icon.

Daymark runs full screen and works offline after the first load. All planner data
(tasks, events, habits, journal, focus log) is stored locally on the device using
`localStorage` — there is no account or cloud sync.

## Task reminders

Open **Settings → Reminders → Set up** to create an Apple Calendar (`.ics`) file.
It can include:

- a daily summary notification at a chosen time listing that day's pending tasks
- a reminder before or at each timed task (default: 10 minutes before)

Download the `.ics` file on the iPhone, open it (Files → Downloads if needed), and
tap **Add All**. Apple Calendar then delivers the alerts, even when Daymark is closed.
After changing tasks, create and import a fresh file to update the events.
Daymark can't remove entries from Apple Calendar automatically — delete old
Daymark events you no longer need, or keep a dedicated "Daymark" calendar that
you clear before re-importing.

## Updating the app

Push changes to the `main` branch; GitHub Pages republishes automatically.
If you change any file cached by the service worker, also bump `VERSION` in
`sw.js` so installed copies refresh their cache.

## Hosting

Static site hosted free on GitHub Pages. No build step required.
