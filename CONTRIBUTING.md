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
- A better word in `src/i18n/fr.json`.
- More quiz questions, recipes or history events in the folders of those apps.

## Translate it

Write the interface in English, as usual: the build finds the texts and looks them up. For a new language, copy `src/i18n/fr.json`, translate the right-hand side (keep `{0}`, `{1}`), and add the language in `src/i18n/index.ts`. For the website, translate `site/fr.json` the same way, and add the language in `scripts/site.mjs` and in the footer of `site/index.html`. `i18n/context.mjs` lists words that mean two things. If a sentence is new or changed, `npm test` tells you which translation is missing.

Arabic runs from right to left. Use `ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-` and `text-start` in class names, not `ml-`, `pr-`, `left-` or `text-left`, and the page mirrors itself. Boards, keyboards, maps and drawings stay as they are, with `dir="ltr"`.

## Bugs

Say what you did, what you expected and what happened, with the browser and its version (About BrowserOS shows it). For anything about security, read [SECURITY.md](SECURITY.md) first.
