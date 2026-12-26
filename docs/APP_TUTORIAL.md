# Build an app

An app is a React component in its own folder. The desktop gives it a window, a place to save data and access to files.

## 1. Copy the template

```bash
cp -r docs/template src/apps/counter
```

[The template](template/index.tsx) is a small counter that remembers its number.

## 2. Add it to the list

In `src/apps/index.ts`, next to the others:

```ts
app('counter', 'Counter', 'Utilities', 'Counts whatever you like', [420, 360], () => import('./counter'), {
  single: true,
  keywords: 'tally number',
}),
```

In order: id (same as the folder), name, category, one-line description, first window size, and how to load it. Run `npm run dev`, press Ctrl K and type "counter".

Options:

|            |                                                     |
| ---------- | --------------------------------------------------- |
| `single`   | Opening it again brings back the same window        |
| `opens`    | File types it can open: `['.csv', 'image/']`        |
| `viewer`   | Opens those files on double-click, ahead of editors |
| `keywords` | More words for search                               |

## 3. Draw its icon

Icons are flat shapes on a 64 × 64 tile, in `src/os/icons.ts`. Until you add one, a default icon is shown.

```ts
counter: ['t', R(14, 18, 36, 28, 'w', 5) + L('M24 32h16M32 24v16', 't', 4)],
```

The first letter is the tile colour. `R`, `C`, `D` and `L` draw a rectangle, a circle, a filled path and a line.

## 4. Use the desktop

Import from `@/os/sdk` and `@/ui`, and from nothing else in `src/os`.

```tsx
// Saved on the device. Prefix the key with your app's id.
const [items, setItems] = useAppData<string[]>('counter.items', []);

// The window you are in.
const win = useWindow();
win.setTitle('Three things');
win.visible; // false when minimized: pause what you animate

// Files.
const pictures = useFilesOf(['image/']);
const file = await pickOne(['.txt']);
if (file) console.log(await fs.readText(file.id));
await saveAs(blob, 'Result.png', 'pictures');

// Talk to the person.
toast('Saved', { action: { label: 'Undo', run: undo } });
if (await askConfirm({ title: 'Delete it?', ok: 'Delete', danger: true })) remove();
```

Games have `useFrame`, `useKeys` and `useCanvasSize`. Apps with documents have `useDocument`, which handles opening, saving, the title and unsaved changes.

## 5. Make it feel at home

- Colours come from the theme: `bg-surface`, `bg-sunken`, `text-fg`, `text-muted`, `border-line`, `bg-accent`.
- The window is a container. Write for a narrow window first, then `@xl:` and `@2xl:` for wide ones. This makes it work on phones too.
- Buttons without text need an `aria-label`. Everything must work from the keyboard.
- Release what you take: stop sounds and streams, revoke object URLs.

## 6. Test it

`npx playwright test apps -g Counter` opens your app, looks for errors and checks accessibility; you do not have to write that one. Put real logic in functions and test them in `tests/unit`. Run `node scripts/catalog.mjs` to add the app to the README.
