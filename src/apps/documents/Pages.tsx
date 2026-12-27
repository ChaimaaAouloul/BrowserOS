import { useState } from 'react';
import type { PageLook } from '@/lib/docx';
import { Button, Field, Segmented, Sheet } from '@/ui';

/** Asks for the words at the top and bottom of every page. */
export function Pages({
  look,
  onDone,
  onClose,
}: {
  look: PageLook;
  onDone: (l: PageLook) => void;
  onClose: () => void;
}) {
  const [top, setTop] = useState(look.top ?? '');
  const [bottom, setBottom] = useState(look.bottom ?? '');
  const [numbers, setNumbers] = useState<'none' | 'one' | 'all'>(look.numbers ?? 'none');
  return (
    <Sheet
      title="Every page"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            tone="primary"
            onClick={() =>
              onDone({
                top: top.trim() || undefined,
                bottom: bottom.trim() || undefined,
                numbers: numbers === 'none' ? undefined : numbers,
              })
            }
          >
            Done
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <Field label="At the top">
          <input
            className="field"
            dir="auto"
            maxLength={200}
            value={top}
            onChange={(e) => setTop(e.target.value)}
          />
        </Field>
        <Field label="At the bottom">
          <input
            className="field"
            dir="auto"
            maxLength={200}
            value={bottom}
            onChange={(e) => setBottom(e.target.value)}
          />
        </Field>
        <div className="grid gap-1 text-sm">
          <span className="text-muted">Page numbers</span>
          <Segmented
            label="Page numbers"
            value={numbers}
            onChange={setNumbers}
            options={[
              { value: 'none', label: 'None' },
              { value: 'one', label: '3' },
              { value: 'all', label: '3 / 8' },
            ]}
          />
        </div>
        <p className="text-sm text-muted">You see them when you print and in the Word file.</p>
        {!('CSSMarginRule' in window) && (
          <p className="text-sm text-muted">
            This browser may leave them out when it prints. The Word file has them.
          </p>
        )}
      </div>
    </Sheet>
  );
}
