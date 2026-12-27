// i18n: list
import { ArrowUpToLine, ImagePlus, Save, StickyNote, Trash2, Type } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  canvasBlob,
  clamp,
  cx,
  deleteWithUndo,
  fs,
  loadImage,
  pickFiles,
  saveAs,
  toast,
  toastError,
  uid,
  useAppData,
  useFileUrl,
} from '@/os/sdk';
import { textDir } from '@/os/util';
import { Button, Empty, Toolbar } from '@/ui';

interface Card {
  id: string;
  kind: 'image' | 'note' | 'word';
  x: number;
  y: number;
  w: number;
  h: number;
  rot: number;
  text: string;
  color: string;
  file?: string;
}
const NOTES = ['#f6e27a', '#f3b8a0', '#b7dcc4', '#b5d3ea', '#e2c3e6', '#fbf6ea'];
const BOARD = { w: 1600, h: 1000 };
const BACKS = ['#c9a273', '#f1ece0', '#2f4a4d', '#e6cfc8'];

function Picture({ file }: { file: string }) {
  const url = useFileUrl(file);
  return url ? (
    <img src={url} alt="" draggable={false} className="size-full object-cover" />
  ) : (
    <span className="grid size-full place-items-center bg-sunken text-sm text-muted">Picture deleted</span>
  );
}
async function draw(cards: Card[], back: string): Promise<Blob> {
  const cv = document.createElement('canvas');
  cv.width = BOARD.w * 1.5;
  cv.height = BOARD.h * 1.5;
  const c = cv.getContext('2d')!;
  c.scale(1.5, 1.5);
  c.fillStyle = back;
  c.fillRect(0, 0, BOARD.w, BOARD.h);
  for (const k of cards) {
    c.save();
    c.translate(k.x + k.w / 2, k.y + k.h / 2);
    c.rotate((k.rot * Math.PI) / 180);
    c.translate(-k.w / 2, -k.h / 2);
    if (k.kind === 'image' && k.file && fs.getNode(k.file)) {
      const im = await loadImage(await fs.readBlob(k.file));
      c.fillStyle = '#fff';
      c.fillRect(0, 0, k.w, k.h);
      const [W, H] = [k.w - 16, k.h - 16];
      const s = Math.max(W / im.width, H / im.height);
      c.drawImage(im, (im.width - W / s) / 2, (im.height - H / s) / 2, W / s, H / s, 8, 8, W, H);
    }
    if (k.kind === 'note') {
      c.fillStyle = k.color;
      c.fillRect(0, 0, k.w, k.h);
    }
    if (k.kind !== 'image') {
      const word = k.kind === 'word';
      const size = word ? k.h * 0.7 : 24;
      c.fillStyle = word ? k.color : '#1c2f36';
      c.font = `${word ? 750 : 500} ${size}px "Onest Variable", sans-serif`;
      c.textBaseline = word ? 'middle' : 'top';
      const rtl = textDir(k.text) === 'rtl';
      c.direction = rtl ? 'rtl' : 'ltr';
      c.textAlign = word ? 'center' : rtl ? 'right' : 'left';
      const start = rtl ? k.w - 18 : 18;
      if (word) c.fillText(k.text, k.w / 2, k.h / 2, k.w);
      else {
        let y = 18;
        for (const para of k.text.split('\n')) {
          let line = '';
          for (const word of para.split(' ')) {
            if (c.measureText(`${line}${word}`).width > k.w - 36 && line) {
              c.fillText(line, start, y);
              y += size * 1.35;
              line = '';
            }
            line += `${word} `;
          }
          c.fillText(line, start, y);
          y += size * 1.35;
        }
      }
    }
    c.restore();
  }
  return canvasBlob(cv);
}
export default function VisionBoard() {
  const [cards, setCards] = useAppData<Card[]>('vision.cards', []);
  const [back, setBack] = useAppData('vision.back', BACKS[0]);
  const [sel, setSel] = useState<string | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const drag = useRef<{ mode: 'move' | 'size'; x: number; y: number; c: Card } | null>(null);
  const card = cards.find((c) => c.id === sel);
  const change = (id: string, p: Partial<Card>) =>
    setCards(cards.map((c) => (c.id === id ? { ...c, ...p } : c)));
  const add = (p: Partial<Card> & Pick<Card, 'kind' | 'w' | 'h'>, i = 0): Card => ({
    id: uid(),
    x: 120 + (((cards.length + i) * 233) % 1050),
    y: 100 + (((cards.length + i) * 171) % 520),
    rot: ((((cards.length + i) * 5) % 9) - 4) * (p.kind === 'word' ? 0 : 1),
    text: '',
    color: NOTES[(cards.length + i) % NOTES.length],
    ...p,
  });
  const remove = (c: Card) => {
    deleteWithUndo('vision.cards', c.text, () => setCards(cards.filter((x) => x.id !== c.id)));
    setSel(null);
  };
  const put = (l: Card[]) => {
    setCards([...cards, ...l]);
    setSel(l[l.length - 1]?.id ?? null);
  };
  const pictures = async () => {
    const ids = (await pickFiles({ accept: ['image/'], multiple: true, title: 'Choose pictures' })) ?? [];
    const l: Card[] = [];
    for (const file of ids)
      try {
        const im = await loadImage(await fs.readBlob(file));
        const k = Math.sqrt(90000 / (im.width * im.height));
        l.push(
          add(
            { kind: 'image', w: Math.round(im.width * k) + 16, h: Math.round(im.height * k) + 16, file },
            l.length,
          ),
        );
      } catch {
        toastError('One picture could not be opened');
      }
    if (l.length) put(l);
  };
  const unit = () => BOARD.w / board.current!.getBoundingClientRect().width;
  const down = (e: React.PointerEvent, c: Card, mode: 'move' | 'size') => {
    e.stopPropagation();
    setSel(c.id);
    drag.current = { mode, x: e.clientX, y: e.clientY, c };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const k = unit();
    const [dx, dy] = [(e.clientX - d.x) * k, (e.clientY - d.y) * k];
    if (d.mode === 'move')
      change(d.c.id, {
        x: clamp(d.c.x + dx, -d.c.w / 2, BOARD.w - d.c.w / 2),
        y: clamp(d.c.y + dy, -d.c.h / 2, BOARD.h - d.c.h / 2),
      });
    else {
      const w = clamp(d.c.w + dx, 90, 1400);
      change(d.c.id, { w, h: d.c.kind === 'image' ? (d.c.h * w) / d.c.w : clamp(d.c.h + dy, 50, 900) });
    }
  };
  const up = () => (drag.current = null);
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Button icon={<ImagePlus size={16} />} onClick={pictures}>
          Pictures
        </Button>
        <Button
          icon={<StickyNote size={16} />}
          onClick={() => put([add({ kind: 'note', w: 240, h: 200, text: 'Write here' })])}
        >
          Note
        </Button>
        <Button
          icon={<Type size={16} />}
          onClick={() =>
            put([
              add({
                kind: 'word',
                w: 460,
                h: 110,
                text: 'Dream',
                color: back === '#2f4a4d' ? '#fbf6ea' : '#17323a',
              }),
            ])
          }
        >
          Word
        </Button>
        <div className="flex shrink-0 gap-1.5 px-2" role="radiogroup" aria-label="Board colour">
          {BACKS.map((b, i) => (
            <button
              key={b}
              role="radio"
              aria-checked={b === back}
              aria-label={`Board ${i + 1}`}
              className={cx(
                'size-7 rounded-full border border-line',
                b === back && 'outline-2 outline-offset-2 outline-accent',
              )}
              style={{ background: b }}
              onClick={() => setBack(b)}
            />
          ))}
        </div>
        <span className="flex-1" />
        <Button
          icon={<Save size={16} />}
          disabled={!cards.length}
          onClick={async () => {
            try {
              if (await saveAs(await draw(cards, back), 'Vision board.png', 'pictures'))
                toast('Saved to Pictures');
            } catch {
              toastError('The board could not be saved');
            }
          }}
        >
          Save picture
        </Button>
      </Toolbar>
      <div
        className="grid min-h-0 flex-1 place-items-center overflow-hidden p-3"
        style={{ containerType: 'size' }}
        onPointerDown={() => setSel(null)}
      >
        <div
          ref={board}
          className="relative overflow-hidden rounded-ui"
          style={{
            aspectRatio: '8/5',
            width: 'min(100cqw, 160cqh)',
            background: back,
            containerType: 'inline-size',
          }}
        >
          {!cards.length && (
            <div className="absolute inset-0 grid place-items-center">
              <div className="rounded-ui bg-surface px-4">
                <Empty title="What do you want your life to look like?">
                  Add pictures, notes and words, then drag them around.
                </Empty>
              </div>
            </div>
          )}
          {cards.map((c) => (
            <div
              key={c.id}
              role="group"
              tabIndex={0}
              aria-label={
                c.kind === 'image' ? 'Picture' : `${c.kind === 'note' ? 'Note' : 'Word'}: ${c.text}`
              }
              className={cx(
                'absolute cursor-grab touch-none',
                sel === c.id ? 'outline-3 outline-accent' : 'outline-none',
              )}
              style={{
                left: `${(c.x / BOARD.w) * 100}%`,
                top: `${(c.y / BOARD.h) * 100}%`,
                width: `${(c.w / BOARD.w) * 100}%`,
                height: `${(c.h / BOARD.h) * 100}%`,
                rotate: `${c.rot}deg`,
              }}
              onPointerDown={(e) => down(e, c, 'move')}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
              onFocus={() => setSel(c.id)}
              onKeyDown={(e) => {
                if (e.target !== e.currentTarget) return;
                const d = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[
                  e.key
                ];
                if (d) {
                  e.preventDefault();
                  change(c.id, { x: c.x + d[0], y: c.y + d[1] });
                }
                if (e.key === 'Delete' || e.key === 'Backspace') remove(c);
              }}
            >
              {c.kind === 'image' ? (
                <div className="size-full bg-white p-[0.5cqw] shadow-md">
                  <Picture file={c.file!} />
                </div>
              ) : c.kind === 'note' ? (
                <div
                  className="size-full overflow-hidden p-[1.1cqw] leading-[1.35] font-medium whitespace-pre-wrap text-[#1c2f36] shadow-md"
                  style={{ background: c.color, fontSize: '1.5cqw' }}
                >
                  {c.text}
                </div>
              ) : (
                <div
                  className="grid size-full place-items-center leading-none font-bold whitespace-nowrap"
                  style={{ color: c.color, fontSize: `${((c.h * 0.7) / BOARD.w) * 100}cqw` }}
                >
                  {c.text}
                </div>
              )}
              {sel === c.id && (
                <span
                  aria-hidden
                  className="absolute -right-2.5 -bottom-2.5 size-5 cursor-nwse-resize touch-none rounded-full border-2 border-white bg-accent"
                  onPointerDown={(e) => down(e, c, 'size')}
                  onPointerMove={move}
                  onPointerUp={up}
                />
              )}
            </div>
          ))}
        </div>
      </div>
      {card && (
        <div
          className="flex flex-none flex-wrap items-center gap-2 border-t border-line bg-sunken p-2"
          role="toolbar"
          aria-label="Selected card"
        >
          {card.kind !== 'image' && (
            <textarea
              className="field min-w-40 flex-1"
              rows={card.kind === 'note' ? 2 : 1}
              aria-label="Text"
              value={card.text}
              onChange={(e) => change(card.id, { text: e.target.value })}
            />
          )}
          {card.kind !== 'image' &&
            (card.kind === 'note'
              ? NOTES
              : ['#17323a', '#fbf6ea', '#d9542f', '#1f7f86', '#b8860b', '#7c5c9c']
            ).map((n, i) => (
              <button
                key={n}
                aria-label={`Colour ${i + 1}`}
                aria-pressed={card.color === n}
                className={cx(
                  'size-7 rounded-full border border-line',
                  card.color === n && 'outline-2 outline-offset-2 outline-accent',
                )}
                style={{ background: n }}
                onClick={() => change(card.id, { color: n })}
              />
            ))}
          <label className="flex items-center gap-2 text-sm">
            Tilt
            <input
              type="range"
              min={-30}
              max={30}
              value={card.rot}
              className="w-28 accent-(--color-accent)"
              onChange={(e) => change(card.id, { rot: Number(e.target.value) })}
            />
          </label>
          <Button
            icon={<ArrowUpToLine size={16} />}
            aria-label="To the front"
            title="To the front"
            onClick={() => setCards([...cards.filter((c) => c !== card), card])}
          />
          <Button
            icon={<Trash2 size={16} />}
            aria-label="Remove"
            title="Remove"
            onClick={() => remove(card)}
          />
        </div>
      )}
    </div>
  );
}
