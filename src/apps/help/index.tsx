// i18n: values
import { useState } from 'react';
import { launch, isMac, useWindow } from '@/os/sdk';
import { Button, Segmented } from '@/ui';

const alt = isMac ? '⌥' : 'Alt';
const ctrl = isMac ? '⌘' : 'Ctrl';
const KEYS: [string, [string, string][]][] = [
  [
    'Anywhere',
    [
      [`${ctrl} K`, 'Search apps, files and themes'],
      [`${alt} Space`, 'Open the launcher'],
      [`${alt} 1 to 4`, 'Switch desktop'],
      [`${alt} D`, 'Show the desktop'],
      [`${alt} O`, 'See every open window'],
    ],
  ],
  [
    'Windows',
    [
      [`${alt} \``, 'Next window (add Shift for previous)'],
      [`${alt} W`, 'Close'],
      [`${alt} M`, 'Minimize'],
      [`${alt} Enter`, 'Maximize or restore'],
      [`${alt} ← / →`, 'Snap to the left or right half'],
      [`${alt} ↑ / ↓`, 'Maximize / restore or minimize'],
    ],
  ],
  [
    'Files and desktop',
    [
      ['Enter', 'Open'],
      ['F2', 'Rename'],
      ['Delete', 'Move to Trash'],
      [`${ctrl} A`, 'Select all'],
      [`${ctrl} C, X, V`, 'Copy, cut, paste'],
      ['Backspace', 'Go to the parent folder'],
    ],
  ],
  [
    'Documents',
    [
      [`${ctrl} S`, 'Save'],
      [`${ctrl} Z`, 'Undo'],
      [`${ctrl} F`, 'Find, in Text Editor'],
    ],
  ],
];
const FAQ: [string, React.ReactNode][] = [
  [
    'Where are my files?',
    'In this browser, on this device, inside its private storage. They are not in the Files app of your computer. Use Download in Files to put a copy there.',
  ],
  [
    'Can I lose my data?',
    'Yes, if you clear this site’s data, use a private window, or the device is lost. Some browsers may also clear sites you have not opened for a long time. Make a backup from time to time.',
  ],
  [
    'Does it work offline?',
    'After the first complete visit, yes. Install it from your browser’s menu to get an icon and its own window.',
  ],
  [
    'Who can see what I make?',
    'Nobody. There is no account, no tracking and no server storing your content.',
  ],
  [
    'Can I use it on a phone?',
    'Yes. Apps open full screen, and the bar at the bottom takes you home or to your open apps.',
  ],
  [
    'Is it a real operating system?',
    'No. It is a desktop that runs inside a web page. It cannot see your computer’s files or programs unless you import something yourself.',
  ],
  [
    'My alarm did not ring',
    'Alarms and reminders need BrowserOS open in a tab. Browsers do not let closed pages wake a device.',
  ],
];
export default function Help() {
  const win = useWindow();
  const [tab, setTab] = useState(win.params.tab ?? 'start');
  return (
    <div className="flex h-full flex-col">
      <div className="p-3">
        <Segmented
          label="Section"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'start', label: 'Getting started' },
            { value: 'keys', label: 'Shortcuts' },
            { value: 'faq', label: 'Questions' },
          ]}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
        {tab === 'start' && (
          <div className="grid max-w-[62ch] gap-4 text-[0.9375rem]">
            {[
              [
                'Find anything',
                <>
                  Press <kbd>{ctrl} K</kbd>, then type an app, a file, a theme, or even a sum like 12*8.
                </>,
                'Open the launcher tips',
                'app-store',
              ],
              [
                'Arrange your windows',
                <>
                  Drag a window to the left or right edge to fill half the screen, to a corner for a quarter,
                  or to the top to maximize it.
                </>,
                '',
                '',
              ],
              [
                'Bring in your files',
                <>
                  Drop files from your computer onto the desktop, or use Import in Files. Photos open in
                  Gallery, songs in Music, PDFs in PDF Studio.
                </>,
                'Open Files',
                'files',
              ],
              [
                'Make it yours',
                <>
                  Change the whole look with one theme, add widgets, or draw your own wallpaper. You can share
                  a link to your desktop style.
                </>,
                'Open Themes',
                'themes',
              ],
              [
                'Keep a copy',
                <>Your work lives in this browser only. A backup file protects it.</>,
                'Open Backup',
                'backup',
              ],
            ].map(([t, b, l, id]) => (
              <section key={t as string}>
                <h2 className="font-semibold">{t}</h2>
                <p className="mt-0.5 text-muted">{b}</p>
                {id && (
                  <Button className="mt-2" onClick={() => launch(id as string)}>
                    {id === 'app-store' ? 'Browse all apps' : l}
                  </Button>
                )}
              </section>
            ))}
          </div>
        )}
        {tab === 'keys' && (
          <div className="grid gap-5 @2xl:grid-cols-2">
            {KEYS.map(([t, l]) => (
              <section key={t}>
                <h2 className="mb-1 font-semibold">{t}</h2>
                <dl className="divide-y divide-line text-sm">
                  {l.map(([k, d]) => (
                    <div key={k} className="flex justify-between gap-4 py-1.5">
                      <dt>{d}</dt>
                      <dd className="shrink-0 rounded-ui bg-raised px-2 font-medium">{k}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
        )}
        {tab === 'faq' && (
          <div className="max-w-[62ch]">
            {FAQ.map(([q, a]) => (
              <details key={q} className="border-b border-line py-2">
                <summary className="py-1 font-medium">{q}</summary>
                <p className="pt-1 pb-2 text-sm text-muted">{a}</p>
              </details>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
