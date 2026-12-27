// i18n: list
import { tr } from '@/i18n';
import { Download, FolderOpen, LayoutTemplate, Redo2, Save, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { cleanPage, drawPage, fitText, loadFonts, type Page } from '@/lib/page';
import { canvasBlob, saveAs, toastError, uid, useDocument } from '@/os/sdk';
import { Button, Divider, Field, Sheet, Spacer, Toolbar } from '@/ui';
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
import { SIZES, TEMPLATES } from './templates';

const clone = (p: Page): Page => ({ ...p, items: p.items.map((i) => ({ ...i, id: uid() })) });
const fit = (p: Page): Page => ({ ...p, items: p.items.map(fitText) });
export default function Poster() {
  const [gallery, setGallery] = useState(false);
  const past = useHistory<Page>(
    () => clone(TEMPLATES.Concert),
    () => doc.touch(),
  );
  const page = past.value;
  const images = useImages(useMemo(() => [page], [page]));
  const ed = usePageEditor({
    page,
    change: past.change,
    settle: past.settle,
    images,
    textSize: Math.round(page.w / 11),
    label: `Poster with ${page.items.length} items`,
  });
  const doc = useDocument({
    ext: '.bposter',
    folder: 'pictures',
    untitled: 'Poster',
    load: async (b) => {
      const p = cleanPage(JSON.parse(await b.text()));
      if (!p) throw new Error('This is not a BrowserOS poster.');
      past.reset(p);
      ed.select(null);
    },
    serialize: () => JSON.stringify(page),
  });
  useEffect(() => {
    void loadFonts().finally(() => past.adjust(fit));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const save = async () => {
    try {
      const s = Math.max(1, 2480 / Math.max(page.w, page.h));
      const c = document.createElement('canvas');
      c.width = page.w * s;
      c.height = page.h * s;
      drawPage(c.getContext('2d')!, page, s, images);
      await saveAs(await canvasBlob(c), 'Poster.png', 'pictures');
    } catch (e) {
      toastError(e);
    }
  };
  const choose = async (p: Page) => {
    if (!(await doc.reset())) return;
    past.reset(fit(clone(p)));
    ed.select(null);
    setGallery(false);
  };
  const resize = (name: string) => {
    const [w, h] = SIZES[name];
    // Keep the design in proportion on the new page.
    const s = Math.min(w / page.w, h / page.h);
    const [ox, oy] = [(w - page.w * s) / 2, (h - page.h * s) / 2];
    past.change({
      ...page,
      w,
      h,
      items: page.items.map((i) => ({
        ...i,
        x: i.x * s + ox,
        y: i.y * s + oy,
        w: i.w * s,
        h: i.h * s,
        size: i.size && i.size * s,
      })),
    });
  };
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Button icon={<LayoutTemplate size={16} />} onClick={() => setGallery(true)}>
          Templates
        </Button>
        <Button
          tone="ghost"
          aria-label="Open"
          icon={<FolderOpen size={16} />}
          onClick={() => void doc.openPicker(['.bposter'])}
        />
        <Button tone="ghost" aria-label="Save" icon={<Save size={16} />} onClick={() => void doc.save()} />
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
        <AddButtons ed={ed} />
        <Spacer />
        <Button tone="primary" icon={<Download size={16} />} onClick={() => void save()}>
          Picture
        </Button>
      </Toolbar>
      <div className="flex min-h-0 flex-1 flex-col @2xl:flex-row">
        <Stage ed={ed} />
        <Panel ed={ed}>
          <Field label="Background">
            <input
              type="color"
              className="field w-full p-1!"
              value={page.bg}
              onChange={(e) => past.change({ ...page, bg: e.target.value }, 'bg')}
            />
          </Field>
          <Field label="Size">
            <select
              className="field"
              value={Object.keys(SIZES).find((s) => SIZES[s][0] === page.w && SIZES[s][1] === page.h) ?? ''}
              onChange={(e) => resize(e.target.value)}
            >
              {Object.keys(SIZES).map((s) => (
                <option key={s} value={s}>
                  {tr(s)}
                </option>
              ))}
            </select>
          </Field>
          <Items ed={ed} />
        </Panel>
      </div>
      {gallery && (
        <Sheet title="Start from a template" onClose={() => setGallery(false)}>
          <div className="grid grid-cols-3 gap-3">
            {Object.entries(TEMPLATES).map(([name, p]) => (
              <button
                key={name}
                type="button"
                className="grid content-end gap-1 text-sm"
                onClick={() => void choose(p)}
              >
                <Mini page={p} />
                {tr(name)}
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {ed.dialog}
    </div>
  );
}
