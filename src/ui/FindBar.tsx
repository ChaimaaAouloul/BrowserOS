import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '.';

export function FindBar({
  query,
  count,
  at,
  onQuery,
  onStep,
  onReplace,
  onReplaceAll,
  onClose,
}: {
  query: string;
  count: number;
  /** Number of the current match, from 0. Below 0 when none was visited. */
  at: number;
  onQuery: (q: string) => void;
  onStep: (d: 1 | -1) => void;
  onReplace: (by: string) => void;
  onReplaceAll: (by: string) => void;
  onClose: () => void;
}) {
  const [by, setBy] = useState('');
  return (
    <div
      role="search"
      className="flex flex-wrap items-center gap-2 border-b border-line bg-sunken p-2"
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        onClose();
      }}
    >
      <form
        className="flex min-w-56 flex-1 items-center gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          onStep(1);
        }}
      >
        <input
          autoFocus
          aria-label="Find"
          placeholder="Find"
          className="field min-w-0 flex-1"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || !e.shiftKey) return;
            e.preventDefault();
            onStep(-1);
          }}
        />
        <span role="status" className="min-w-16 text-center text-sm text-muted tabular-nums">
          {!query ? '' : count ? (at < 0 ? `${count} found` : `${at + 1} of ${count}`) : 'Not found'}
        </span>
        <Button
          tone="ghost"
          aria-label="Previous match"
          disabled={!count}
          icon={<ChevronUp size={16} />}
          onClick={() => onStep(-1)}
        />
        <Button
          type="submit"
          tone="ghost"
          aria-label="Next match"
          disabled={!count}
          icon={<ChevronDown size={16} />}
        />
      </form>
      <form
        className="flex min-w-56 flex-1 items-center gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          onReplace(by);
        }}
      >
        <input
          aria-label="Replace with"
          placeholder="Replace with"
          className="field min-w-0 flex-1"
          value={by}
          onChange={(e) => setBy(e.target.value)}
        />
        <Button type="submit" disabled={!count}>
          Replace
        </Button>
        <Button disabled={!count} onClick={() => onReplaceAll(by)}>
          All
        </Button>
        <Button tone="ghost" aria-label="Close search" icon={<X size={16} />} onClick={onClose} />
      </form>
    </div>
  );
}
