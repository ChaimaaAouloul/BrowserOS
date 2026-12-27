import { tr } from '@/i18n';
import { Children, useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { ICONS } from '@/os/icons';
import { cx } from '@/os/util';

export function AppIcon({
  id,
  size = 48,
  className,
}: {
  id: string;
  size?: number | string;
  className?: string;
}) {
  const icon = ICONS[id] ?? ICONS.about;
  return (
    <span
      aria-hidden
      className={cx('app-icon block shrink-0 overflow-hidden', className)}
      style={{ width: size, height: size, borderRadius: 'var(--icon-radius)' }}
    >
      <svg
        viewBox="0 0 64 64"
        className="block size-full"
        style={{ background: icon.tile }}
        dangerouslySetInnerHTML={{ __html: icon.body }}
      />
    </span>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: 'plain' | 'primary' | 'danger' | 'ghost';
  icon?: ReactNode;
  pressed?: boolean;
};
/** Text button. With only `icon` and `aria-label` it becomes square. */
export function Button({ tone = 'plain', icon, pressed, className, children, ...p }: BtnProps) {
  const iconOnly = Children.count(children) === 0;
  return (
    <button
      type="button"
      title={iconOnly ? p['aria-label'] : undefined}
      aria-pressed={pressed}
      {...p}
      className={cx(
        'btn',
        tone === 'primary' && 'btn-primary',
        tone === 'danger' && 'btn-danger',
        tone === 'ghost' && 'btn-ghost',
        iconOnly && 'btn-icon',
        className,
      )}
    >
      {icon}
      {children}
    </button>
  );
}

export function Toolbar({
  children,
  className,
  label = tr('Toolbar'),
}: {
  children: ReactNode;
  className?: string;
  label?: string;
}) {
  return (
    <div
      role="toolbar"
      aria-label={label}
      className={cx(
        'fade-more flex flex-none items-center gap-1.5 overflow-x-auto border-b border-line bg-sunken px-2 py-1.5',
        className,
      )}
    >
      {children}
    </div>
  );
}
export const Spacer = () => <span className="flex-1" />;
export const Divider = () => <span className="mx-0.5 h-5 w-px shrink-0 bg-line" />;

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
  className,
}: {
  value: T;
  options: readonly (T | { value: T; label: ReactNode; title?: string })[];
  onChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cx('flex shrink-0 gap-0.5 rounded-ui bg-raised p-0.5', className)}
    >
      {options.map((o) => {
        const {
          value: v,
          label: l,
          title,
        } = typeof o === 'object'
          ? (o as { value: T; label: ReactNode; title?: string })
          : { value: o as T, label: tr(String(o)), title: undefined };
        return (
          <button
            key={v}
            type="button"
            title={title}
            aria-label={title}
            aria-pressed={v === value}
            onClick={() => onChange(v)}
            className={cx(
              'min-h-7 flex-1 rounded-[calc(var(--radius)*0.75)] px-2.5 text-[0.8125rem] font-medium whitespace-nowrap pointer-coarse:min-h-9',
              v === value
                ? 'bg-surface text-fg shadow-sm outline-1 outline-line'
                : 'text-muted hover:text-fg',
            )}
          >
            {l}
          </button>
        );
      })}
    </div>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format,
  className,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cx('grid grid-cols-[1fr_auto] items-center gap-x-3 text-sm', className)}>
      <label htmlFor={id}>{label}</label>
      <output htmlFor={id} className="text-muted tabular-nums">
        {format ? format(value) : value}
      </output>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(+e.target.value)}
        className="col-span-2 h-6 w-full accent-accent"
      />
    </div>
  );
}

export function Switch({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="relative flex items-center justify-between gap-4 py-1.5 text-sm">
      <span>
        {label}
        {hint && <span className="block text-[0.8125rem] text-muted">{hint}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className={cx(
          'relative h-6 w-10 shrink-0 rounded-full border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent',
          checked ? 'border-accent bg-accent' : 'border-muted bg-raised',
        )}
      >
        <span
          className={cx(
            'absolute top-0.5 size-[1.125rem] rounded-full transition-[left]',
            checked ? 'start-[1.2rem] bg-on-accent' : 'start-0.5 bg-muted',
          )}
        />
      </span>
    </label>
  );
}

export function Empty({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="grid h-full min-h-40 place-content-center justify-items-center gap-2 p-6 text-center">
      {icon && <div className="text-muted">{icon}</div>}
      <p className="font-semibold">{title}</p>
      {children && (
        <div className="grid max-w-[34ch] justify-items-center gap-3 text-sm text-muted">{children}</div>
      )}
    </div>
  );
}

/** Two-pane layout: the sidebar becomes a separate screen in narrow windows. */
export function Split({
  side,
  children,
  showMain,
  width = 230,
}: {
  side: ReactNode;
  children: ReactNode;
  showMain: boolean;
  width?: number;
}) {
  return (
    <div className="flex h-full" style={{ '--side': `${width}px` } as React.CSSProperties}>
      <aside
        className={cx(
          'min-h-0 w-full flex-none flex-col overflow-hidden border-line bg-sunken @xl:flex @xl:w-(--side) @xl:border-e',
          showMain ? 'hidden' : 'flex',
        )}
      >
        {side}
      </aside>
      <section className={cx('min-w-0 flex-1 flex-col @xl:flex', showMain ? 'flex' : 'hidden')}>
        {children}
      </section>
    </div>
  );
}

/** Modal scoped to the app window. */
export function Sheet({
  title,
  onClose,
  children,
  footer,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const el = ref.current;
    (el?.querySelector<HTMLElement>('[data-autofocus], input, textarea, select') ?? el)?.focus();
    return () => before?.focus?.();
  }, []);
  return (
    <div
      className="anim-fade absolute inset-0 z-30 grid place-items-center bg-black/35 p-3"
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            onClose();
          } else trapTab(e);
        }}
        className="anim-pop flex max-h-full w-full max-w-md flex-col rounded-[calc(var(--radius)*1.4)] border border-line bg-surface shadow-pop"
      >
        <h2 id={id} className="px-4 pt-4 text-base font-semibold">
          {title}
        </h2>
        <div className="grid min-h-0 gap-3 overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line p-3">{footer}</div>}
      </div>
    </div>
  );
}
export function trapTab(e: React.KeyboardEvent<HTMLElement>): void {
  if (e.key !== 'Tab') return;
  const f = [
    ...e.currentTarget.querySelectorAll<HTMLElement>(
      'button, input, select, textarea, a[href], [tabindex="0"]',
    ),
  ].filter((x) => !(x as HTMLButtonElement).disabled && x.offsetParent !== null);
  if (!f.length) return;
  const last = f[f.length - 1];
  if (e.shiftKey && document.activeElement === f[0]) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    f[0].focus();
  }
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1 text-sm">
      <span className="text-muted">{label}</span>
      {children}
    </label>
  );
}

export const Loading = ({ what = 'Loading' }: { what?: string }) => (
  <div role="status" className="grid h-full place-items-center text-sm text-muted">
    <span className="animate-pulse">{tr(what)}…</span>
  </div>
);
