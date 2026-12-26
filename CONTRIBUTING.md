# Contributing

Thank you for looking here. Small, finished changes are the easiest to accept.

## Start

```bash
npm install
npm run dev
```

Before a pull request:

```bash
npm run check                 # types, lint, unit tests, build
npm run format
npx playwright install chromium
npm run test:e2e              # needs the build
```

## What we look for

- **It works completely.** No button without a function, no "coming soon".
- **It keeps data on the device.** No analytics, no remote fonts, no request to another address. The build blocks them.
- **It works with a keyboard, on a phone and in a dark theme.** `node scripts/theme-check.mjs` checks contrast in all themes.
- **It is yours to give.** Only code, pictures and sounds you made or that have a compatible free licence, with the source named.
- **Words are plain.** Say what a button does. Short sentences, British spelling.

## Ideas for a first change

- An app: follow the [tutorial](docs/APP_TUTORIAL.md).
- A theme: eight colours in `src/os/themes.ts`.
- A wallpaper: one drawing function in `src/os/wallpapers.ts`.
- More quiz questions, recipes or history events in the folders of those apps.

## Bugs

Say what you did, what you expected and what happened, with the browser and its version (About BrowserOS shows it). For anything about security, read [SECURITY.md](SECURITY.md) first.
