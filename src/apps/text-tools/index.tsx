// i18n: values
import { Copy, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { saveAs, toast, toastError, useAppData } from '@/os/sdk';
import { Button, Segmented, Switch } from '@/ui';
import { OPS, stats } from './logic';

export default function TextTools() {
  const [text, setText] = useAppData('text-tools.text', '');
  const [past, setPast] = useState<string[]>([]);
  const [group, setGroup] = useState('Case');
  const [find, setFind] = useState('');
  const [put, setPut] = useState('');
  const [regex, setRegex] = useState(false);
  const change = (n: string) => {
    if (n === text) return toast('Nothing to change');
    setPast((p) => [...p.slice(-30), text]);
    setText(n);
  };
  const replace = () => {
    try {
      const re = new RegExp(regex ? find : find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gu');
      const n = text.match(re)?.length ?? 0;
      change(regex ? text.replace(re, put) : text.replace(re, () => put));
      if (n) toast(`${n} replaced`);
    } catch {
      toast('This pattern is not valid', { tone: 'error' });
    }
  };
  return (
    <div className="flex h-full flex-col @2xl:flex-row">
      <div className="flex min-h-40 min-w-0 flex-1 flex-col">
        <textarea
          aria-label="Text"
          placeholder="Type or paste text here"
          className="min-h-0 flex-1 resize-none bg-surface p-4 leading-relaxed outline-none"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="flex flex-wrap gap-2 border-t border-line p-2">
          <Button
            icon={<Copy size={15} />}
            disabled={!text}
            onClick={() =>
              void navigator.clipboard.writeText(text).then(
                () => toast('Text copied'),
                () => toast('This browser blocked the clipboard'),
              )
            }
          >
            Copy
          </Button>
          <Button
            icon={<Undo2 size={15} />}
            disabled={!past.length}
            onClick={() => (setText(past.at(-1)!), setPast(past.slice(0, -1)))}
          >
            Undo
          </Button>
          <Button disabled={!text} onClick={() => void saveAs(text, 'Text.txt')}>
            Save as file
          </Button>
          <Button disabled={!text} onClick={() => change('')}>
            Clear
          </Button>
        </div>
      </div>
      <div className="grid flex-none grid-cols-1 content-start gap-4 overflow-y-auto border-line bg-sunken p-4 @max-2xl:max-h-[55%] @max-2xl:border-t @2xl:w-72 @2xl:border-l">
        <Segmented label="Tools" value={group} onChange={setGroup} options={Object.keys(OPS)} />
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(OPS[group]).map(([name, f]) => (
            <Button
              key={name}
              onClick={() =>
                void Promise.resolve()
                  .then(() => f(text))
                  .then(change, toastError)
              }
            >
              {name}
            </Button>
          ))}
        </div>
        <form
          className="grid gap-2 border-t border-line pt-3"
          onSubmit={(e) => (e.preventDefault(), find && replace())}
        >
          <input
            aria-label="Find"
            placeholder="Find"
            className="field"
            value={find}
            onChange={(e) => setFind(e.target.value)}
          />
          <input
            aria-label="Replace with"
            placeholder="Replace with"
            className="field"
            value={put}
            onChange={(e) => setPut(e.target.value)}
          />
          <Switch label="Regular expression" checked={regex} onChange={setRegex} />
          <Button type="submit" disabled={!find}>
            Replace all
          </Button>
        </form>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 border-t border-line pt-3 text-sm">
          {Object.entries(stats(text)).map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted">{k}</dt>
              <dd className="text-right font-medium tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
