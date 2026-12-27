// i18n: list
import { tr } from '@/i18n';
import { ArrowLeft, Download, Languages, Pencil, Plus, Search, Trash2, Volume2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  askConfirm,
  askText,
  dayKey,
  deleteWithUndo,
  play,
  saveAs,
  shuffle,
  toast,
  uid,
  useAppData,
  useKeys,
} from '@/os/sdk';
import { speak, useSpeechPrefs, useVoices, voiceFor } from '@/lib/speech';
import { Button, Empty, Field, Sheet, Switch } from '@/ui';
import { listText, parseCards, review, type Card, type Grade } from './logic';

interface Deck {
  id: string;
  name: string;
  cards: Card[];
  /** Languages of the front and of the back, to say them aloud. */
  say?: [string, string];
  /** Asks the back and expects the front. */
  turned?: boolean;
}
const fresh = (front: string, back: string): Card => ({
  id: uid(),
  front,
  back,
  due: dayKey(),
  gap: 0,
  ease: 2.5,
});
const CAPITALS =
  'Argentina;Buenos Aires\nAustralia;Canberra\nBrazil;Brasília\nCanada;Ottawa\nEgypt;Cairo\nIndia;New Delhi\nKenya;Nairobi\nMorocco;Rabat\nNew Zealand;Wellington\nNorway;Oslo\nPeru;Lima\nSouth Korea;Seoul\nSwitzerland;Bern\nThailand;Bangkok\nTurkey;Ankara\nVietnam;Hanoi';
const GRADES: [Grade, string, string][] = [
  ['again', 'Again', '1'],
  ['hard', 'Hard', '2'],
  ['good', 'Good', '3'],
  ['easy', 'Easy', '4'],
];
const langName = (l: string) => {
  const n = new Intl.DisplayNames(undefined, { type: 'language' }).of(l) ?? l;
  return n[0].toLocaleUpperCase() + n.slice(1);
};
export default function Flashcards() {
  const [decks, setDecks] = useAppData<Deck[]>('flashcards.decks', [
    { id: 'capitals', name: 'World capitals', cards: parseCards(CAPITALS).map(([a, b]) => fresh(a, b)) },
  ]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [queue, setQueue] = useState<string[] | null>(null);
  const [total, setTotal] = useState(0);
  const [shown, setShown] = useState(false);
  const [edit, setEdit] = useState<Card | null>(null);
  const [bulk, setBulk] = useState<string | null>(null);
  const [setup, setSetup] = useState(false);
  const [find, setFind] = useState('');
  const voices = useVoices();
  const [speech] = useSpeechPrefs();
  const hush = useRef(() => {});
  useEffect(() => () => hush.current(), []);
  const today = dayKey();
  const deck = decks.find((d) => d.id === openId);
  const setCards = (f: (c: Card[]) => Card[]) =>
    setDecks((l) => l.map((d) => (d.id === openId ? { ...d, cards: f(d.cards) } : d)));
  const change = (p: Partial<Deck>) => setDecks((l) => l.map((d) => (d.id === openId ? { ...d, ...p } : d)));
  const voiceOf = (side: 0 | 1) => {
    const l = deck?.say?.[side];
    return voices.length && l ? voiceFor(l, speech) : null;
  };
  const say = (text: string, side: 0 | 1) => {
    const v = voiceOf(side);
    if (!v) return;
    hush.current();
    hush.current = speak(text, v, speech.rate);
  };
  const dueOf = (d: Deck) => d.cards.filter((c) => c.due <= today);
  const study = (d: Deck, all: boolean) => {
    const q = shuffle(all ? d.cards : dueOf(d)).map((c) => c.id);
    setOpenId(d.id);
    setQueue(q);
    setTotal(q.length);
    setShown(false);
  };
  const cur = queue?.length ? deck?.cards.find((c) => c.id === queue[0]) : undefined;
  const grade = (g: Grade) => {
    if (!cur) return;
    setCards((l) => l.map((c) => (c.id === cur.id ? review(c, g) : c)));
    // A missed card comes back at the end of this session.
    setQueue((q) => (g === 'again' ? [...q!.slice(1), q![0]] : q!.slice(1)));
    if (queue!.length === 1 && g !== 'again') play('win');
    setShown(false);
  };
  useKeys((e) => {
    if (!cur) return;
    const g = GRADES.find((x) => x[2] === e.key);
    if (!shown && (e.key === ' ' || e.key === 'Enter')) (e.preventDefault(), setShown(true));
    else if (shown && g) grade(g[0]);
    else if (e.key.toLowerCase() === 's' && !e.ctrlKey && !e.metaKey) {
      const side = shown === !deck?.turned ? 1 : 0;
      say(side ? cur.back : cur.front, side);
    }
  });
  const mouth = (text: string, side: 0 | 1) =>
    voiceOf(side) && (
      <Button
        tone="ghost"
        className="mx-auto mt-2"
        aria-label={`Listen to “${text}”`}
        title="Listen (S)"
        icon={<Volume2 size={18} />}
        onClick={() => say(text, side)}
      />
    );
  const sides: [0 | 1, 0 | 1] = deck?.turned ? [1, 0] : [0, 1];
  const face = (c: Card, side: 0 | 1) => (side ? c.back : c.front);

  if (deck && queue)
    return (
      <div className="flex h-full flex-col p-4">
        <header className="flex items-center gap-3">
          <Button
            tone="ghost"
            aria-label="Stop studying"
            icon={<ArrowLeft size={17} />}
            onClick={() => setQueue(null)}
          />
          <h1 className="flex-1 truncate font-semibold">{deck.name}</h1>
          <span className="text-sm text-muted tabular-nums">{queue.length} left</span>
        </header>
        <div aria-hidden className="mt-2 h-1.5 rounded-full bg-raised">
          <div
            className="h-full rounded-full bg-accent transition-[width]"
            style={{ width: `${total ? (1 - queue.length / total) * 100 : 100}%` }}
          />
        </div>
        {cur ? (
          <>
            <div
              aria-live="polite"
              className="my-4 grid min-h-0 flex-1 content-center-safe justify-center gap-5 overflow-y-auto rounded-[calc(var(--radius)*2)] border border-line bg-sunken p-6 text-center"
            >
              <div>
                <p className="text-3xl font-bold text-balance break-words">{face(cur, sides[0])}</p>
                {mouth(face(cur, sides[0]), sides[0])}
              </div>
              {shown && (
                <div className="anim-pop border-t border-line pt-5">
                  <p className="text-2xl text-balance break-words">{face(cur, sides[1])}</p>
                  {mouth(face(cur, sides[1]), sides[1])}
                </div>
              )}
            </div>
            {shown ? (
              <div className="grid grid-cols-4 gap-2">
                {GRADES.map(([g, label, k]) => {
                  const n = review(cur, g).gap;
                  return (
                    <Button
                      key={g}
                      className="h-14 flex-col gap-0!"
                      title={`Key ${k}`}
                      onClick={() => grade(g)}
                    >
                      {tr(label)}
                      <span className="text-xs font-normal text-muted">
                        {n ? `${n} day${n > 1 ? 's' : ''}` : 'soon'}
                      </span>
                    </Button>
                  );
                })}
              </div>
            ) : (
              <Button tone="primary" className="h-14" onClick={() => setShown(true)}>
                Show answer
              </Button>
            )}
          </>
        ) : (
          <Empty title="Session complete">
            You reviewed {total} {total === 1 ? 'card' : 'cards'}. The next ones come back when it is time to
            refresh them.
            <Button tone="primary" onClick={() => setQueue(null)}>
              Back to the deck
            </Button>
          </Empty>
        )}
      </div>
    );
  if (deck) {
    const due = dueOf(deck).length;
    const q = find.trim().toLowerCase();
    const cards = q
      ? deck.cards.filter((c) => `${c.front}\n${c.back}`.toLowerCase().includes(q))
      : deck.cards;
    const langs = [...new Set(voices.map((v) => v.lang.slice(0, 2).toLowerCase()))]
      .map((l) => [l, langName(l)])
      .sort((a, b) => a[1].localeCompare(b[1]));
    return (
      <div className="flex h-full flex-col">
        <header className="flex flex-wrap items-center gap-2 p-4">
          <Button
            tone="ghost"
            aria-label="All decks"
            icon={<ArrowLeft size={17} />}
            onClick={() => (setOpenId(null), setFind(''))}
          />
          <h1 className="min-w-28 flex-1 truncate text-xl font-bold">{deck.name}</h1>
          <Button
            tone="ghost"
            aria-label="Rename deck"
            icon={<Pencil size={15} />}
            onClick={() =>
              void askText({ title: 'Rename deck', value: deck.name, ok: 'Rename' }).then(
                (n) => n && setDecks((l) => l.map((d) => (d.id === deck.id ? { ...d, name: n } : d))),
              )
            }
          />
          <Button
            tone="ghost"
            aria-label="Delete deck"
            icon={<Trash2 size={15} />}
            onClick={async () => {
              if (
                await askConfirm({
                  title: `Delete “${deck.name}”?`,
                  body: `Its ${deck.cards.length} cards will be deleted.`,
                  ok: 'Delete',
                  danger: true,
                })
              )
                (setDecks((l) => l.filter((d) => d.id !== deck.id)), setOpenId(null));
            }}
          />
          <Button
            tone="ghost"
            aria-label="Save the cards to a file"
            title="Save the cards to a file"
            icon={<Download size={15} />}
            disabled={!deck.cards.length}
            onClick={() => void saveAs(listText(deck.cards), `${deck.name}.txt`)}
          />
          <Button
            tone="ghost"
            aria-label="Languages and direction"
            title="Languages and direction"
            icon={<Languages size={16} />}
            onClick={() => setSetup(true)}
          />
          <Button onClick={() => setBulk('')}>Paste a list</Button>
          <Button icon={<Plus size={15} />} onClick={() => setEdit(fresh('', ''))}>
            Card
          </Button>
          <Button tone="primary" disabled={!deck.cards.length} onClick={() => study(deck, !due)}>
            {due ? `Study ${due} due` : 'Practise all'}
          </Button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          {deck.cards.length > 8 && (
            <label className="relative mb-3 block">
              <Search size={15} className="absolute top-1/2 start-2.5 -translate-y-1/2 text-muted" />
              <input
                type="search"
                aria-label="Search the cards"
                placeholder="Search"
                className="field w-full ps-8!"
                value={find}
                onChange={(e) => setFind(e.target.value)}
              />
            </label>
          )}
          {q && !cards.length ? (
            <p className="text-sm text-muted">No card contains “{find.trim()}”.</p>
          ) : deck.cards.length ? (
            <ul className="divide-y divide-line border-y border-line">
              {cards.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    className="grid w-full grid-cols-[1fr_1fr_auto] gap-3 px-1 py-2 text-start text-sm hover:bg-sunken"
                    onClick={() => setEdit(c)}
                  >
                    <span className="font-medium break-words">{c.front}</span>
                    <span className="break-words">{c.back}</span>
                    <span className="text-xs text-muted">{c.due <= today ? 'Due' : c.due.slice(5)}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="No cards yet">Add them one by one, or paste a whole list.</Empty>
          )}
        </div>
        {edit && (
          <Sheet
            title="Card"
            onClose={() => setEdit(null)}
            footer={
              <>
                {deck.cards.some((c) => c.id === edit.id) && (
                  <Button
                    className="me-auto"
                    onClick={() => {
                      deleteWithUndo('flashcards.decks', edit.front, () =>
                        setCards((l) => l.filter((c) => c.id !== edit.id)),
                      );
                      setEdit(null);
                    }}
                  >
                    Delete
                  </Button>
                )}
                <Button onClick={() => setEdit(null)}>Close</Button>
                <Button
                  tone="primary"
                  disabled={!edit.front.trim() || !edit.back.trim()}
                  onClick={() => {
                    const known = deck.cards.some((c) => c.id === edit.id);
                    setCards((l) => (known ? l.map((c) => (c.id === edit.id ? edit : c)) : [...l, edit]));
                    setEdit(known ? null : fresh('', ''));
                    if (!known) toast('Card added');
                  }}
                >
                  Save
                </Button>
              </>
            }
          >
            <Field label="Front">
              <textarea
                rows={3}
                className="field"
                value={edit.front}
                onChange={(e) => setEdit({ ...edit, front: e.target.value })}
              />
            </Field>
            <Field label="Back">
              <textarea
                rows={3}
                className="field"
                value={edit.back}
                onChange={(e) => setEdit({ ...edit, back: e.target.value })}
              />
            </Field>
          </Sheet>
        )}
        {setup && (
          <Sheet
            title="Languages and direction"
            onClose={() => setSetup(false)}
            footer={
              <Button tone="primary" onClick={() => setSetup(false)}>
                Done
              </Button>
            }
          >
            {langs.length ? (
              ([0, 1] as const).map((side) => (
                <Field key={side} label={side ? 'Language of the back' : 'Language of the front'}>
                  <select
                    className="field"
                    value={deck.say?.[side] ?? ''}
                    onChange={(e) => {
                      const s: [string, string] = [...(deck.say ?? ['', ''])] as [string, string];
                      s[side] = e.target.value;
                      change({ say: s });
                    }}
                  >
                    <option value="">Do not say it aloud</option>
                    {langs.map(([l, name]) => (
                      <option key={l} value={l}>
                        {name}
                      </option>
                    ))}
                  </select>
                </Field>
              ))
            ) : (
              <p className="text-sm text-muted">
                This device has no voice to say the cards aloud. You can add some in its settings.
              </p>
            )}
            <Switch
              label="Show the back first"
              checked={!!deck.turned}
              onChange={(turned) => change({ turned })}
            />
          </Sheet>
        )}
        {bulk !== null && (
          <Sheet
            title="Paste a list"
            onClose={() => setBulk(null)}
            footer={
              <>
                <Button onClick={() => setBulk(null)}>Cancel</Button>
                <Button
                  tone="primary"
                  disabled={!parseCards(bulk).length}
                  onClick={() => {
                    setCards((l) => [...l, ...parseCards(bulk).map(([a, b]) => fresh(a, b))]);
                    setBulk(null);
                  }}
                >
                  Add {parseCards(bulk).length || ''} cards
                </Button>
              </>
            }
          >
            <Field label="One card per line, front and back separated by ; or a tab">
              <textarea
                rows={8}
                className="field font-mono"
                placeholder={'cat; chat\ndog; chien'}
                value={bulk}
                onChange={(e) => setBulk(e.target.value)}
              />
            </Field>
          </Sheet>
        )}
      </div>
    );
  }
  return (
    <div className="h-full overflow-y-auto p-4">
      <header className="mb-4 flex items-center">
        <h1 className="flex-1 text-xl font-bold">Flashcards</h1>
        <Button
          tone="primary"
          icon={<Plus size={15} />}
          onClick={() =>
            void askText({ title: 'New deck', ok: 'Create' }).then((n) => {
              if (!n) return;
              const d = { id: uid(), name: n, cards: [] };
              setDecks((l) => [...l, d]);
              setOpenId(d.id);
            })
          }
        >
          New deck
        </Button>
      </header>
      {!decks.length && <Empty title="No decks yet">Create one to start learning.</Empty>}
      <ul className="grid gap-3 @lg:grid-cols-2 @3xl:grid-cols-3">
        {decks.map((d) => {
          const due = dueOf(d).length;
          return (
            <li key={d.id} className="grid gap-3 rounded-[calc(var(--radius)*1.4)] border border-line p-4">
              <button type="button" className="text-start" onClick={() => setOpenId(d.id)}>
                <span className="block font-semibold hover:underline">{d.name}</span>
                <span className="text-sm text-muted">
                  {d.cards.length} cards, {due ? `${due} due` : 'nothing due'}
                </span>
              </button>
              <Button
                tone={due ? 'primary' : 'plain'}
                disabled={!d.cards.length}
                onClick={() => study(d, !due)}
              >
                {due ? 'Study' : 'Practise'}
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
