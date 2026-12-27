// i18n: list
import { tr } from '@/i18n';
import {
  Copy,
  Download,
  FolderOpen,
  MonitorPlay,
  MoveDown,
  MoveUp,
  Palette,
  Play,
  Plus,
  Redo2,
  Save,
  FilePlus2,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { lang } from '@/i18n';
import { drawPage, fitText, loadFonts, type Page } from '@/lib/page';
import { readPptx, writePptx } from '@/lib/pptx';
import {
  canvasBlob,
  cx,
  openMenu,
  saveAs,
  toast,
  toastError,
  uid,
  useDocument,
  useWindow,
  type MenuItem,
} from '@/os/sdk';
import { mimeOf } from '@/os/mime';
import { Button, Divider, Field, Loading, Segmented, Sheet, Spacer, Toolbar } from '@/ui';
import {
  AddButtons,
  Items,
  Mini,
  Panel,
  Stage,
  useHistory,
  useImages,
  usePageEditor,
} from '@/ui/page-editor';
import {
  chartColors,
  cleanDeck,
  dress,
  LAYOUTS,
  LOOKS,
  makeDeck,
  makeSlide,
  MOVES,
  settleText,
  type Deck,
  type Slide,
} from './looks';
import { OUTLINES, type Layout } from './texts';
import { Rehearse, Show } from './Show';

const measure = (d: Deck): Deck => ({
  ...d,
  slides: d.slides.map((s) => ({ ...s, items: s.items.map(fitText) })),
});
export default function Slides() {
  const win = useWindow();
  const past = useHistory<Deck>(
    () => makeDeck('Empty presentation', 'Harbour'),
    () => doc.touch(),
  );
  const deck = past.value;
  const [at, setAt] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'new' | 'slide' | 'look' | null>(win.params.fileId ? null : 'new');
  const [mode, setMode] = useState<'edit' | 'show' | 'rehearse'>('edit');
  const n = Math.max(
    0,
    deck.slides.findIndex((s) => s.id === at),
  );
  const slide = deck.slides[n];
  const images = useImages(deck.slides);
  const setSlide = (s: Slide, merge: string | null = null) =>
    past.change({ ...deck, slides: deck.slides.map((x) => (x.id === s.id ? s : x)) }, merge);
  const ed = usePageEditor({
    page: slide,
    change: (p: Page, merge) => setSlide({ ...slide, ...p }, merge),
    settle: past.settle,
    images,
    textSize: 40,
    chart: {
      colors: chartColors(LOOKS[deck.look], slide.strong),
      ink: slide.strong ? LOOKS[deck.look].on : LOOKS[deck.look].ink,
      font: LOOKS[deck.look].font,
      role: 'ink',
    },
    label: `Slide ${n + 1} of ${deck.slides.length}`,
  });
  const go = (id: string | undefined) => {
    if (!id || id === slide.id) return;
    past.settle();
    ed.select(null);
    setAt(id);
  };
  const doc = useDocument({
    ext: '.bslides',
    folder: 'documents',
    untitled: 'Untitled presentation',
    load: async (b, node) => {
      await loadFonts().catch(() => {});
      ed.select(null);
      setAt(null);
      setSheet(null);
      if (!/\.pptx$/i.test(node.name)) return past.reset(measure(cleanDeck(JSON.parse(await b.text()))));
      const r = readPptx(new Uint8Array(await b.arrayBuffer()));
      past.reset({
        w: r.w,
        h: r.h,
        look: 'Paper',
        move: 'Fade',
        slides: r.slides.map((s) => ({ ...s, own: true, items: s.items.map(settleText) })),
      });
      toast(
        r.left
          ? 'Opened as a copy. Charts and some drawings cannot be shown.'
          : 'Opened as a copy. The PowerPoint file stays as it is.',
      );
      return 'copy';
    },
    serialize: () => JSON.stringify(deck),
  });
  useEffect(() => {
    void loadFonts().finally(() => past.adjust(measure));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const strip = useRef<HTMLOListElement>(null);
  useEffect(() => {
    strip.current
      ?.querySelector('[aria-current=true]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [slide.id]);

  const name = ((doc.node ?? doc.origin)?.name ?? tr('Untitled presentation')).replace(/\.\w+$/, '');
  const insert = (s: Slide) => {
    past.change({ ...deck, slides: [...deck.slides.slice(0, n + 1), s, ...deck.slides.slice(n + 1)] });
    ed.select(null);
    setAt(s.id);
    setSheet(null);
  };
  const add = (l: Layout) => {
    const s = makeSlide(l, deck.look);
    // Presentations from elsewhere can have other proportions.
    const k = Math.min(deck.w / s.w, deck.h / s.h);
    const [ox, oy] = [(deck.w - s.w * k) / 2, (deck.h - s.h * k) / 2];
    insert({
      ...s,
      w: deck.w,
      h: deck.h,
      items: s.items.map((i) =>
        fitText({
          ...i,
          x: i.x * k + ox,
          y: i.y * k + oy,
          w: i.w * k,
          h: i.h * k,
          size: i.size && i.size * k,
        }),
      ),
    });
  };
  const copy = (s: Slide) => insert({ ...s, id: uid(), items: s.items.map((i) => ({ ...i, id: uid() })) });
  const drop = (s: Slide) => {
    const i = deck.slides.indexOf(s);
    past.change({ ...deck, slides: deck.slides.filter((x) => x !== s) });
    ed.select(null);
    setAt((deck.slides[i + 1] ?? deck.slides[i - 1]).id);
  };
  const place = (id: string, to: number) => {
    const s = deck.slides.find((x) => x.id === id);
    if (!s || deck.slides.indexOf(s) === to) return;
    const rest = deck.slides.filter((x) => x !== s);
    past.change({ ...deck, slides: [...rest.slice(0, to), s, ...rest.slice(to)] });
  };
  const menuOf = (s: Slide): MenuItem[] => {
    const i = deck.slides.indexOf(s);
    return [
      { label: 'Duplicate', icon: <Copy size={14} />, onClick: () => copy(s) },
      { label: 'Move up', icon: <MoveUp size={14} />, disabled: !i, onClick: () => place(s.id, i - 1) },
      {
        label: 'Move down',
        icon: <MoveDown size={14} />,
        disabled: i === deck.slides.length - 1,
        onClick: () => place(s.id, i + 1),
      },
      '-',
      {
        label: 'Delete',
        icon: <Trash2 size={14} />,
        danger: true,
        disabled: deck.slides.length === 1,
        onClick: () => drop(s),
      },
    ];
  };
  const picture = async (s: Slide, width: number, type: string) => {
    const k = width / deck.w;
    const c = document.createElement('canvas');
    c.width = width;
    c.height = Math.round(deck.h * k);
    drawPage(c.getContext('2d')!, s, k, images);
    return canvasBlob(c, type, 0.92);
  };
  const guard = (run: () => Promise<unknown>) => void run().catch(toastError);
  const powerpoint = () =>
    saveAs(
      new Blob([writePptx(deck, name, lang) as BlobPart], { type: mimeOf('a.pptx') }),
      `${name}.pptx`,
      'documents',
    );
  const pdf = async () => {
    const { PDFDocument } = await import('pdf-lib');
    const out = await PDFDocument.create();
    out.setTitle(name);
    for (const s of deck.slides) {
      const img = await out.embedJpg(await (await picture(s, 1920, 'image/jpeg')).arrayBuffer());
      const p = out.addPage([deck.w * 0.75, deck.h * 0.75]);
      p.drawImage(img, { x: 0, y: 0, width: p.getWidth(), height: p.getHeight() });
    }
    await saveAs(
      new Blob([(await out.save()) as BlobPart], { type: 'application/pdf' }),
      `${name}.pdf`,
      'documents',
    );
  };
  const pictures = async () => {
    const { zipSync } = await import('fflate');
    const files: Record<string, Uint8Array> = {};
    for (const [i, s] of deck.slides.entries())
      files[`${String(i + 1).padStart(2, '0')}.png`] = new Uint8Array(
        await (await picture(s, 1920, 'image/png')).arrayBuffer(),
      );
    await saveAs(
      new Blob([zipSync(files, { level: 0 }) as BlobPart], { type: 'application/zip' }),
      `${name}.zip`,
      'documents',
    );
  };
  const start = async (outline: string) => {
    if (!(await doc.reset())) return;
    past.reset(makeDeck(outline, deck.look));
    ed.select(null);
    setAt(null);
    setSheet(null);
  };
  const wear = (look: string) =>
    past.change({ ...deck, look, slides: deck.slides.map((s) => dress(s, look, deck.look)) });

  if (doc.loading) return <Loading what="Opening presentation" />;
  if (mode === 'rehearse')
    return (
      <Rehearse
        deck={deck}
        start={n}
        images={images}
        onClose={(i) => (setAt(deck.slides[i].id), setMode('edit'))}
      />
    );
  const small = (s: Slide) => <Mini page={s} images={images} size={320} />;
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Button
          tone="ghost"
          aria-label="New presentation"
          icon={<FilePlus2 size={16} />}
          onClick={() => setSheet('new')}
        />
        <Button
          tone="ghost"
          aria-label="Open"
          icon={<FolderOpen size={16} />}
          onClick={() => void doc.openPicker(['.bslides', '.pptx'])}
        />
        <Button tone="ghost" aria-label="Save" icon={<Save size={16} />} onClick={() => void doc.save()} />
        <Button
          tone="ghost"
          aria-label="Export"
          aria-haspopup="menu"
          icon={<Download size={16} />}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            openMenu(r.left, r.bottom + 4, [
              { label: 'PowerPoint (.pptx)', onClick: () => guard(powerpoint) },
              { label: 'PDF', onClick: () => guard(pdf) },
              { label: 'All slides as pictures', onClick: () => guard(pictures) },
              {
                label: 'This slide as a picture',
                onClick: () =>
                  guard(async () =>
                    saveAs(await picture(slide, 1920, 'image/png'), `${name}.png`, 'pictures'),
                  ),
              },
            ]);
          }}
        />
        <Divider />
        <Button
          tone="ghost"
          aria-label="Undo"
          disabled={!past.canUndo}
          icon={<Undo2 size={16} />}
          onClick={past.undo}
        />
        <Button
          tone="ghost"
          aria-label="Redo"
          disabled={!past.canRedo}
          icon={<Redo2 size={16} />}
          onClick={past.redo}
        />
        <Divider />
        <Button icon={<Plus size={16} />} onClick={() => setSheet('slide')}>
          Slide
        </Button>
        <AddButtons
          ed={ed}
          look={{
            bold: false,
            role: 'ink',
            font: LOOKS[deck.look].font,
            color: slide.strong ? LOOKS[deck.look].on : LOOKS[deck.look].ink,
          }}
        />
        <Button tone="ghost" icon={<Palette size={16} />} onClick={() => setSheet('look')}>
          Look
        </Button>
        <Spacer />
        <Button icon={<MonitorPlay size={16} />} onClick={() => setMode('rehearse')}>
          Rehearse
        </Button>
        <Button
          tone="primary"
          className="@max-2xl:order-first"
          icon={<Play size={16} />}
          onClick={() => setMode('show')}
        >
          Present
        </Button>
      </Toolbar>
      <div className="flex min-h-0 flex-1 flex-col @2xl:flex-row">
        <ol
          ref={strip}
          aria-label="Slides"
          className="flex shrink-0 gap-2 overflow-auto border-line bg-sunken p-2 @max-2xl:border-b @2xl:w-44 @2xl:flex-col @2xl:border-e"
        >
          {deck.slides.map((s, i) => (
            <li
              key={s.id}
              className="w-28 shrink-0 @2xl:w-full"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('text/x-slide', s.id);
                e.dataTransfer.effectAllowed = 'move';
              }}
              onDragOver={(e) => e.dataTransfer.types.includes('text/x-slide') && e.preventDefault()}
              onDrop={(e) => {
                const id = e.dataTransfer.getData('text/x-slide');
                if (!id) return;
                e.preventDefault();
                e.stopPropagation();
                place(id, i);
              }}
            >
              <button
                type="button"
                aria-label={`Slide ${i + 1}`}
                aria-current={s.id === slide.id}
                className="flex w-full items-start gap-1.5 text-xs"
                onClick={() => go(s.id)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  openMenu(e.clientX, e.clientY, menuOf(s));
                }}
                onKeyDown={(e) => {
                  const d = { ArrowUp: -1, ArrowDown: 1 }[e.key];
                  if (!d) return;
                  e.preventDefault();
                  e.stopPropagation();
                  if (e.altKey) return place(s.id, Math.max(0, Math.min(deck.slides.length - 1, i + d)));
                  go(deck.slides[i + d]?.id);
                  const li = e.currentTarget.parentElement!;
                  (d > 0 ? li.nextElementSibling : li.previousElementSibling)
                    ?.querySelector('button')
                    ?.focus();
                }}
              >
                <span className="w-4 shrink-0 text-end text-muted tabular-nums">{i + 1}</span>
                <span
                  className={cx(
                    'min-w-0 flex-1 rounded-[5px]',
                    s.id === slide.id && 'outline-2 outline-offset-1 outline-accent',
                  )}
                >
                  {small(s)}
                </span>
              </button>
            </li>
          ))}
        </ol>
        <Stage ed={ed} />
        <Panel ed={ed}>
          <Field label="Notes for you">
            <textarea
              className="field"
              rows={6}
              dir="auto"
              placeholder="What you want to say. Only you see it, in Rehearse."
              value={slide.notes}
              onChange={(e) => setSlide({ ...slide, notes: e.target.value }, `notes${slide.id}`)}
            />
          </Field>
          <Field label="Background">
            <input
              type="color"
              className="field w-full p-1!"
              value={slide.bg}
              onChange={(e) => setSlide({ ...slide, bg: e.target.value, own: true }, `bg${slide.id}`)}
            />
          </Field>
          <Segmented
            label="From slide to slide"
            value={deck.move}
            onChange={(move) => past.change({ ...deck, move })}
            options={MOVES.map((m) => ({ value: m, label: tr(m) }))}
          />
          <div className="flex gap-1">
            <Button aria-label="Duplicate slide" icon={<Copy size={15} />} onClick={() => copy(slide)} />
            <Button
              aria-label="Move slide up"
              icon={<MoveUp size={15} />}
              disabled={!n}
              onClick={() => place(slide.id, n - 1)}
            />
            <Button
              aria-label="Move slide down"
              icon={<MoveDown size={15} />}
              disabled={n === deck.slides.length - 1}
              onClick={() => place(slide.id, n + 1)}
            />
            <Button
              aria-label="Delete slide"
              icon={<Trash2 size={15} />}
              disabled={deck.slides.length === 1}
              onClick={() => drop(slide)}
            />
          </div>
          <Items ed={ed} />
        </Panel>
      </div>
      {sheet && (
        <Sheet
          title={
            sheet === 'new' ? 'Start a presentation' : sheet === 'slide' ? 'Add a slide' : 'Change the look'
          }
          onClose={() => setSheet(null)}
        >
          <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-3">
            {sheet === 'new' &&
              Object.keys(OUTLINES).map((o) => (
                <Choice
                  key={o}
                  name={tr(o)}
                  page={makeDeck(o, deck.look).slides[0]}
                  onClick={() => void start(o)}
                />
              ))}
            {sheet === 'slide' &&
              LAYOUTS.map((l) => (
                <Choice key={l} name={tr(l)} page={makeSlide(l, deck.look)} onClick={() => add(l)} />
              ))}
            {sheet === 'look' &&
              Object.keys(LOOKS).map((l) => (
                <Choice
                  key={l}
                  name={tr(l)}
                  on={l === deck.look}
                  page={dress(makeSlide('Text', deck.look), l, deck.look)}
                  onClick={() => (wear(l), setSheet(null))}
                />
              ))}
          </div>
        </Sheet>
      )}
      {ed.dialog}
      {mode === 'show' && (
        <Show
          deck={deck}
          start={n}
          images={images}
          onClose={(i) => (setAt(deck.slides[i].id), setMode('edit'))}
        />
      )}
    </div>
  );
}
function Choice({
  name,
  page,
  on,
  onClick,
}: {
  name: string;
  page: Slide;
  on?: boolean;
  onClick: () => void;
}) {
  // The page is made anew on every render, its picture need not be.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const kept = useMemo(() => page, [name]);
  return (
    <button type="button" aria-pressed={on} className="grid content-start gap-1 text-sm" onClick={onClick}>
      <span className={cx('rounded-[5px]', on && 'outline-2 outline-offset-1 outline-accent')}>
        <Mini page={kept} size={360} />
      </span>
      {name}
    </button>
  );
}
