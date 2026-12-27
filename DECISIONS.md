# Decisions

- **Separate from EvoOS.** EvoOS is an existing, smaller desktop with a different stack; BrowserOS starts fresh and leaves it untouched.
- **Name.** An unrelated open-source browser is also called BrowserOS. The requested name is kept; worth reconsidering before a large public launch.
- **Relative base path**, so one build works on GitHub Pages, any domain and localhost.
- **Metadata in memory, contents in IndexedDB**, so file listings are instant and large files are only read when opened.
- **Wallpapers are drawn in code**: no image downloads, no licensing questions, sharp at any resolution.

## Website and visitor numbers (2026-12-26)

- The presentation page is plain HTML and CSS in `site/`. `scripts/site.mjs` fills in the app list from the registry and puts the desktop in `app/`.
- The desktop moved from `/BrowserOS/` to `/BrowserOS/app/`. Browser storage belongs to the whole address, so nothing saved is lost. `site/sw.js` retires the service worker that used to control the old address.
- Visits are counted with Cloudflare Web Analytics (free, no cookies) on the presentation page only. The desktop has no analytics at all, and the page says so.

## Second day (2026-12-27)

- **Backup password**: built into the browser (Web Crypto), no library. The locked file is not a ZIP, so it gets its own ending, `.locked`. There is no recovery, and the app says so before saving.
- **Content security policy only in the build**, because the development server needs inline scripts and a socket.
- **Safari private windows refuse Blobs in IndexedDB**, so contents are stored as plain bytes there and turned back into Blobs when read.
- **Firefox and Safari tests do not hold back a release.** They run on every change and show up red when they fail.
- **Translation at build time, English as the key.** No translation library and no key files: contributors write plain English and the build does the rest. Changing the language reloads the page, which keeps every text in constants simple.
- **Right to left with logical classes, no second stylesheet.** Boards, pianos, maps, code and spreadsheets keep left to right, as on paper.
- **Western digits in Arabic**, as used in Morocco and the rest of the Maghreb, so numbers read the same in every app.
- **The word game stays in English** in the French version, and says so. A good French list of five-letter words needs its own work.

- Word, Excel and PowerPoint files open as copies: we keep only what we can show, so writing over the original could destroy something in it. Saving makes a file of our own; Export makes an Office file.
- The readers and writers for these files are our own (`src/lib/docx.ts`, `xlsx.ts`, `pptx.ts`), a few hundred lines each. The usual libraries weigh several times more than the whole app that uses them. LibreOffice is the reference for checking both ways.
- A formula we do not know keeps the result Excel had found, instead of showing an error.
- **Charts**: one drawing (`src/lib/chart.ts`) for Slides, Poster and Sheets. On a sheet a chart holds the names of its cells, never a copy of the numbers. Scatter, radar and bubble charts of Office files are left out and the app says so.
- **Summary tables** are plain formulas on a new sheet: they follow the table, work in Excel, and need no special kind of object. New names need a new summary.
- **Formulas answer like Excel, not like a maths book.** `-2^2` is 4, `2^3^2` is 64 and VLOOKUP looks for the nearest value unless told otherwise. Files travel between both programs and must show the same numbers. The Calculator keeps the usual rules.

## A safety copy of the last changes (2026-12-27)

A tab that closes does not wait for IndexedDB. Tests in Firefox on a busy machine lost a change made half a second before a reload. App data that is not confirmed yet is now also written to localStorage when the page is hidden or closed, read at the next start (or taken over by another open tab), and removed as soon as IndexedDB confirms. Only plain JSON up to 2 million characters; files are written straight away and are not part of it.

- **The search of the desktop leaves the journal out.** Ctrl+K finds notes, tasks, events and recipes, but not the journal: private lines should not appear on a screen that others may see. The journal has its own search.
- **Reading aloud uses only voices of the device.** Some browsers offer voices that send the text to a server; they are not listed.
- **Search ignores accents, find and replace does not.** Replacing "ou" must not touch "où".
- **200 + 10% is 220 in the calculator**, as on phones and pocket calculators: a percentage added or taken away is a part of what stands before it. 50 × 10% stays 5.
- **Closing the Voice or Screen Recorder keeps the recording** instead of throwing it away.
- **WEEKNUM follows Excel**: the week of January 1 is the first one. LibreOffice puts the last days of December in week 1 of the next year; ISOWEEKNUM is there for that.
- **“1,234” is one thousand two hundred thirty-four** in Budget, and depends on the language in Unit Converter, where 1,234 km is a likely decimal in French.
