// i18n: values
import { APPS } from '@/os/registry';
import { useNow, useFs } from '@/os/sdk';
import { Logo } from '@/shell/Bar';

export default function About() {
  useNow(5000);
  const files = useFs((s) => Object.values(s.nodes).filter((n) => n.kind === 'file').length);
  const ua = navigator.userAgent;
  const browser = /Edg\/([\d]+)/.exec(ua)
    ? `Edge ${RegExp.$1}`
    : /Firefox\/(\d+)/.exec(ua)
      ? `Firefox ${RegExp.$1}`
      : /Chrome\/(\d+)/.exec(ua)
        ? `Chrome ${RegExp.$1}`
        : /Version\/([\d.]+).*Safari/.exec(ua)
          ? `Safari ${RegExp.$1}`
          : 'Unknown';
  const rows: [string, React.ReactNode][] = [
    ['Version', `1.0 (${__BUILD_DATE__})`],
    ['Apps', APPS.length],
    ['Files stored', files],
    ['Browser', browser],
    ['Screen', `${screen.width} × ${screen.height} at ${devicePixelRatio}x`],
    ['Processor threads', navigator.hardwareConcurrency ?? 'Not reported'],
    ['Language', navigator.language],
    ['Connection', navigator.onLine ? 'Online' : 'Offline'],
    ['Installed as an app', matchMedia('(display-mode: standalone)').matches ? 'Yes' : 'No'],
    ['Works offline', navigator.serviceWorker?.controller ? 'Yes' : 'After the first full visit'],
  ];
  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mb-5 flex items-center gap-4">
        <span className="grid size-16 place-items-center rounded-[var(--icon-radius)] bg-accent text-on-accent">
          <Logo size={36} />
        </span>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">BrowserOS</h1>
          <p className="text-sm text-muted">Your entire digital world. One browser tab.</p>
        </div>
      </div>
      <dl className="divide-y divide-line text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-1.5">
            <dt className="text-muted">{k}</dt>
            <dd className="text-end tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-5 text-sm">
        Free and open source under the MIT licence.{' '}
        <a
          className="text-accent underline"
          href="https://github.com/ChaimaaAouloul/BrowserOS"
          target="_blank"
          rel="noreferrer"
        >
          Source code
        </a>
      </p>
      <p className="mt-3 text-[0.8125rem] text-muted">
        Icons, wallpapers and sounds are original and drawn or synthesised in code. Interface symbols by
        Lucide (ISC). Fonts: Onest, Nunito, Chakra Petch, Space Grotesk, Pixelify Sans, VT323 and Vazirmatn
        (OFL). Country data by mledoze/countries (ODbL) and Natural Earth (public domain).
      </p>
      <p className="mt-2 text-[0.8125rem] text-muted">
        BrowserOS is a desktop that runs in a web page, not a computer operating system.
      </p>
    </div>
  );
}
