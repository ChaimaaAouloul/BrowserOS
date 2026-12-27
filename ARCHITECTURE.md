# Architecture

BrowserOS is a static site. There is no server part, and the page may not contact any address but its own.

```text
 apps/<id>          one folder per app, loaded on first use
     │  imports only
     ▼
 os/sdk.tsx   ui/   what apps may use: files, saved data, windows, dialogs, sound, controls
     │
     ▼
 os/                fs · appdata · settings · wm · registry · themes · backup
     │
     ▼
 os/db.ts           IndexedDB, three stores: nodes, blobs, appdata
```

`shell/` draws the desktop around the windows and uses `os/` directly. `lib/` holds logic without any interface (formulas, GIF and WAV writers, EPUB, recipes), which is what most unit tests cover.

## Start-up

`src/main.tsx` opens the database, reads the file list and app data into memory, restores the last session, and renders. After that, reads are synchronous. File contents are the exception: they stay in IndexedDB until a file is opened.

## Files (`os/fs.ts`)

A node is a file or a folder: id, parent, name, type, size, dates. Metadata is in memory and in the `nodes` store; contents are in `blobs`. Every change that touches several records is one IndexedDB transaction, so a closed tab cannot leave half a move behind. Trash is a folder that remembers where things came from.

Safari's private windows refuse Blobs in IndexedDB. `os/db.ts` tries once at start and stores plain bytes there instead. If the browser blocks IndexedDB altogether, everything runs from memory.

## App data (`os/appdata.ts`)

`useAppData(key, initial)` works like `useState` and is saved. Writes are grouped every 250 ms, flushed when the page is hidden, and sent to other open tabs. Prefix keys with the app id: `budget.entries`.

## Windows (`os/wm.ts`)

Position, size, stacking, snapping, four desktops and full screen live in one Zustand store and are saved as the session. Each app is wrapped in an error boundary, so a crash stays in its window. An app window is a CSS container: layouts answer to the window's width (`@xl:`), not the screen's. That is also how the same app works on a phone.

## Apps (`apps/index.ts`)

The registry holds a manifest for each app: name, category, size, file types, and a function that imports its code. Search, launcher, App Library, "Open with", the website and the README list all read it.

## Looks (`os/themes.ts`, `os/settings.ts`)

A theme is eight colours, a font, radii and a window style, applied as CSS variables. Apps use names such as `bg-surface`, `text-muted` and `bg-accent`, never fixed colours, unless the colour is content. A shared desktop is a JSON of appearance keys only, packed into the link after `#`, which browsers do not send to the server.

## Languages (`i18n/`, `src/i18n/`)

The source is written in English. A small Vite plugin (`i18n/transform.mjs`) wraps the texts the interface shows (JSX text, labels, messages, whole sentences) in a lookup, and leaves alone everything people type or save. Words held in variables are marked with `tr()`, or by a comment on the first line of the file. The dictionary is a separate file, loaded before the rest and only when needed, so the English version does not carry it. Changing the language reloads the page.

## Trust

- Settings, shared looks and backups are validated field by field. A backup is checked completely before one byte is replaced, then written in a single transaction.
- HTML from documents, Markdown and books goes through DOMPurify.
- The content security policy is added at build time (`vite.config.ts`). `tests/e2e/desktop.spec.ts` checks that a request to another address fails.
- Microphone and screen are requested only on a click in the app that needs them.

## Tests

|                            |                                                               |
| -------------------------- | ------------------------------------------------------------- |
| `tests/unit`               | Logic: files, backups, formulas, game rules, engines, parsers |
| `tests/e2e/apps.spec.ts`   | Opens every app: no errors, no serious accessibility problem  |
| `tests/e2e/*.spec.ts`      | Real use: draw, save, reload, find it again                   |
| `tests/e2e/mobile.spec.ts` | Phone layout, and that no app is wider than the screen        |
| `scripts/theme-check.mjs`  | Text contrast of twelve apps in every theme                   |

## Website

`site/` is the presentation page in plain HTML. `scripts/site.mjs` puts it at the root and the desktop in `app/`. GitHub Actions tests and publishes every push to `main`. The page counts visits with Cloudflare Web Analytics, without cookies; the desktop counts nothing.
