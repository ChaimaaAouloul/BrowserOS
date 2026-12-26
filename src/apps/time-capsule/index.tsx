import { Lock, Paperclip, Plus, X } from 'lucide-react';
import { useState } from 'react';
import {
  addDays,
  askConfirm,
  dayKey,
  fromDayKey,
  openFile,
  pickFiles,
  play,
  uid,
  useAppData,
  useFs,
  useNow,
} from '@/os/sdk';
import type { Capsule } from '@/lib/data-types';
import { Button, Empty, Field, Toolbar } from '@/ui';

const long = (k: string) =>
  fromDayKey(k).toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric' });
const inYears = (n: number) => {
  const d = new Date();
  return dayKey(new Date(d.getFullYear() + n, d.getMonth(), d.getDate()));
};
export default function TimeCapsule() {
  const [list, setList] = useAppData<Capsule[]>('capsules', []);
  const [draft, setDraft] = useAppData<Capsule | null>('capsules.draft', null);
  const [open, setOpen] = useState<string | null>(null);
  const today = dayKey(useNow(60000));
  const nodes = useFs((s) => s.nodes);
  const files = (ids: string[]) => ids.flatMap((id) => nodes[id] ?? []);
  const c = list.find((x) => x.id === open && x.opens <= today);
  const start = () =>
    setDraft({ id: uid(), title: '', text: '', files: [], sealed: today, opens: inYears(1) });
  if (draft)
    return (
      <div className="flex h-full flex-col">
        <Toolbar>
          <Button onClick={() => setDraft(null)}>Discard</Button>
          <span className="flex-1" />
          <Button
            tone="primary"
            icon={<Lock size={15} />}
            disabled={!draft.title.trim() || !draft.text.trim() || !(draft.opens > today)}
            onClick={async () => {
              if (
                !(await askConfirm({
                  title: `Seal it until ${long(draft.opens)}?`,
                  body: 'You will not be able to read or change it here before that day.',
                  ok: 'Seal',
                }))
              )
                return;
              setList([...list, { ...draft, title: draft.title.trim(), sealed: today }]);
              setDraft(null);
              play('win');
            }}
          >
            Seal
          </Button>
        </Toolbar>
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-5">
          <input
            className="field text-xl! font-semibold"
            aria-label="Title"
            placeholder="To me, in a year"
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          />
          <textarea
            className="field min-h-48 flex-1 leading-relaxed"
            aria-label="Letter"
            placeholder="What matters to you today? What do you hope will have changed?"
            value={draft.text}
            onChange={(e) => setDraft({ ...draft, text: e.target.value })}
          />
          <ul className="flex flex-wrap gap-2">
            {files(draft.files).map((f) => (
              <li key={f.id} className="flex items-center gap-1 rounded-ui bg-sunken pl-3 text-sm">
                {f.name}
                <Button
                  tone="ghost"
                  icon={<X size={14} />}
                  aria-label={`Remove ${f.name}`}
                  onClick={() => setDraft({ ...draft, files: draft.files.filter((i) => i !== f.id) })}
                />
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-end gap-2">
            <Field label="Open on">
              <input
                className="field"
                type="date"
                min={dayKey(addDays(new Date(), 1))}
                value={draft.opens}
                onChange={(e) => setDraft({ ...draft, opens: e.target.value })}
              />
            </Field>
            {[1, 5, 10].map((n) => (
              <Button key={n} onClick={() => setDraft({ ...draft, opens: inYears(n) })}>
                {n === 1 ? '1 year' : `${n} years`}
              </Button>
            ))}
            <Button
              icon={<Paperclip size={15} />}
              onClick={async () => {
                const ids = await pickFiles({ multiple: true, title: 'Add files' });
                if (ids) setDraft({ ...draft, files: [...new Set([...draft.files, ...ids])] });
              }}
            >
              Add files
            </Button>
          </div>
        </div>
      </div>
    );
  if (c)
    return (
      <div className="flex h-full flex-col">
        <Toolbar>
          <Button onClick={() => setOpen(null)}>Back</Button>
        </Toolbar>
        <article className="min-h-0 flex-1 overflow-y-auto p-6" tabIndex={0} aria-label="Letter">
          <div className="mx-auto max-w-prose">
            <p className="text-muted">Written on {long(c.sealed)}</p>
            <h2 className="mt-1 mb-5 text-3xl font-bold text-balance">{c.title}</h2>
            <p className="text-lg leading-relaxed whitespace-pre-wrap">{c.text}</p>
            <div className="mt-6 flex flex-wrap gap-2">
              {files(c.files).map((f) => (
                <Button key={f.id} icon={<Paperclip size={15} />} onClick={() => openFile(f.id)}>
                  {f.name}
                </Button>
              ))}
              {files(c.files).length < c.files.length && (
                <p className="text-sm text-muted">Some files were deleted since.</p>
              )}
            </div>
          </div>
        </article>
      </div>
    );
  const sorted = [...list].sort((a, b) => a.opens.localeCompare(b.opens));
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <span className="flex-1" />
        <Button tone="primary" icon={<Plus size={15} />} onClick={start}>
          New capsule
        </Button>
      </Toolbar>
      {!list.length ? (
        <Empty title="Write to your future self">
          Seal a letter and choose the day it opens. Keep a backup, since it lives in this browser.
        </Empty>
      ) : (
        <ul className="grid min-h-0 flex-1 auto-rows-min grid-cols-1 gap-3 overflow-y-auto p-4 @lg:grid-cols-2">
          {sorted.map((x) => {
            const ready = x.opens <= today;
            const days = Math.round((fromDayKey(x.opens).getTime() - fromDayKey(today).getTime()) / 86400000);
            return (
              <li key={x.id} className="flex flex-col gap-1 rounded-ui bg-sunken p-4">
                <h2 className="text-lg font-bold wrap-anywhere">{x.title}</h2>
                <p className="text-sm text-muted">
                  {ready ? `Written on ${long(x.sealed)}` : `Opens on ${long(x.opens)}`}
                </p>
                <div className="mt-3 flex items-center justify-between">
                  {ready ? (
                    <Button
                      tone="primary"
                      onClick={() => {
                        if (!x.read) play('win');
                        setList(list.map((y) => (y.id === x.id ? { ...y, read: true, told: true } : y)));
                        setOpen(x.id);
                      }}
                    >
                      {x.read ? 'Read again' : 'Open it'}
                    </Button>
                  ) : (
                    <span className="flex items-center gap-1.5 text-sm font-semibold tabular-nums">
                      <Lock size={15} /> {days === 1 ? '1 day' : `${days.toLocaleString('en')} days`} left
                    </span>
                  )}
                  <Button
                    tone="ghost"
                    icon={<X size={15} />}
                    aria-label={`Delete ${x.title}`}
                    onClick={async () => {
                      if (
                        await askConfirm({
                          title: `Delete “${x.title}”?`,
                          body: ready ? undefined : 'It has not been opened yet.',
                          ok: 'Delete',
                          danger: true,
                        })
                      )
                        setList(list.filter((y) => y.id !== x.id));
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
