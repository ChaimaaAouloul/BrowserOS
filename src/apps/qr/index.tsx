// i18n: values
import { useMemo, useState } from 'react';
import { svgToPng } from '@/lib/svg';
import { contrast } from '@/lib/color';
import { saveAs, toast, toastError } from '@/os/sdk';
import { Button, Field, Segmented, Switch } from '@/ui';
import { modules, qrSvg, vcard, wifi, type Level, type Shape } from './logic';

type Kind = 'link' | 'wifi' | 'contact' | 'message';
export default function Qr() {
  const [kind, setKind] = useState<Kind>('link');
  const [text, setText] = useState('https://');
  const [net, setNet] = useState({
    ssid: '',
    pass: '',
    kind: 'WPA' as 'WPA' | 'WEP' | 'nopass',
    hidden: false,
  });
  const [card, setCard] = useState({ first: '', last: '', phone: '', email: '', org: '', url: '' });
  const [msg, setMsg] = useState({ to: '', subject: '', body: '' });
  const [level, setLevel] = useState<Level>('M');
  const [shape, setShape] = useState<Shape>('square');
  const [dark, setDark] = useState('#14262b');
  const [light, setLight] = useState('#ffffff');
  const data =
    kind === 'link'
      ? text.trim()
      : kind === 'wifi'
        ? net.ssid && wifi(net.ssid, net.pass, net.kind, net.hidden)
        : kind === 'contact'
          ? (card.first || card.last || card.org) && vcard(card)
          : msg.to &&
            `mailto:${msg.to}?subject=${encodeURIComponent(msg.subject)}&body=${encodeURIComponent(msg.body)}`;
  const { svg, error } = useMemo(() => {
    if (!data || data === 'https://') return { svg: '', error: '' };
    try {
      return { svg: qrSvg(modules(data, level), shape, dark, light), error: '' };
    } catch (e) {
      return { svg: '', error: (e as Error).message };
    }
  }, [data, level, shape, dark, light]);
  const weak = contrast(dark, light) < 3 || contrast(light, '#000000') < contrast(dark, '#000000');
  const input = (label: string, value: string, set: (v: string) => void, type = 'text') => (
    <Field label={label}>
      <input
        type={type}
        autoComplete="off"
        className="field"
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </Field>
  );
  const copy = async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': svgToPng(svg, 1024, 1024, 1) })]);
      toast('QR code copied');
    } catch {
      toast('This browser does not allow copying pictures. Save it instead.');
    }
  };
  return (
    <div className="grid h-full content-start gap-5 overflow-y-auto p-4 @2xl:grid-cols-[1fr_300px]">
      <div className="grid content-start gap-4">
        <Segmented<Kind>
          label="Content"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'link', label: 'Link or text' },
            { value: 'wifi', label: 'Wi-Fi' },
            { value: 'contact', label: 'Contact' },
            { value: 'message', label: 'E-mail' },
          ]}
        />
        {kind === 'link' && (
          <Field label="Link or text">
            <textarea className="field" rows={4} value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
        )}
        {kind === 'wifi' && (
          <>
            {input('Network name', net.ssid, (ssid) => setNet({ ...net, ssid }))}
            <Field label="Security">
              <select
                className="field"
                value={net.kind}
                onChange={(e) => setNet({ ...net, kind: e.target.value as typeof net.kind })}
              >
                <option value="WPA">WPA, WPA2 or WPA3</option>
                <option value="WEP">WEP</option>
                <option value="nopass">None</option>
              </select>
            </Field>
            {net.kind !== 'nopass' && input('Password', net.pass, (pass) => setNet({ ...net, pass }))}
            <Switch
              label="Hidden network"
              checked={net.hidden}
              onChange={(hidden) => setNet({ ...net, hidden })}
            />
          </>
        )}
        {kind === 'contact' && (
          <div className="grid gap-3 @md:grid-cols-2">
            {input('First name', card.first, (first) => setCard({ ...card, first }))}
            {input('Last name', card.last, (last) => setCard({ ...card, last }))}
            {input('Phone', card.phone, (phone) => setCard({ ...card, phone }), 'tel')}
            {input('E-mail', card.email, (email) => setCard({ ...card, email }), 'email')}
            {input('Company', card.org, (org) => setCard({ ...card, org }))}
            {input('Website', card.url, (url) => setCard({ ...card, url }), 'url')}
          </div>
        )}
        {kind === 'message' && (
          <>
            {input('To', msg.to, (to) => setMsg({ ...msg, to }), 'email')}
            {input('Subject', msg.subject, (subject) => setMsg({ ...msg, subject }))}
            <Field label="Message">
              <textarea
                className="field"
                rows={3}
                value={msg.body}
                onChange={(e) => setMsg({ ...msg, body: e.target.value })}
              />
            </Field>
          </>
        )}
        <div className="flex flex-wrap items-end gap-3 border-t border-line pt-4">
          <Segmented<Shape>
            label="Style"
            value={shape}
            onChange={setShape}
            options={[
              { value: 'square', label: 'Square' },
              { value: 'round', label: 'Round' },
              { value: 'dots', label: 'Dots' },
            ]}
          />
          <Field label="Code">
            <input
              type="color"
              className="field w-14 p-1!"
              value={dark}
              onChange={(e) => setDark(e.target.value)}
            />
          </Field>
          <Field label="Background">
            <input
              type="color"
              className="field w-14 p-1!"
              value={light}
              onChange={(e) => setLight(e.target.value)}
            />
          </Field>
          <Field label="Resists damage">
            <select className="field" value={level} onChange={(e) => setLevel(e.target.value as Level)}>
              <option value="L">7%</option>
              <option value="M">15%</option>
              <option value="Q">25%</option>
              <option value="H">30%</option>
            </select>
          </Field>
        </div>
      </div>
      <div className="grid content-start gap-3">
        {svg ? (
          <img
            src={`data:image/svg+xml,${encodeURIComponent(svg)}`}
            alt="Your QR code"
            className="aspect-square w-full rounded-[calc(var(--radius)*1.4)] border border-line"
          />
        ) : (
          <div className="grid aspect-square w-full place-items-center rounded-[calc(var(--radius)*1.4)] border border-dashed border-muted p-6 text-center text-sm text-muted">
            {error || 'Fill in the form to see your code'}
          </div>
        )}
        {svg && weak && (
          <p role="alert" className="text-sm text-danger">
            These colours may be hard to scan. Use a dark code on a light background.
          </p>
        )}
        <Button
          tone="primary"
          disabled={!svg}
          onClick={() =>
            void svgToPng(svg, 1024, 1024, 1).then((b) => saveAs(b, 'QR code.png', 'pictures'), toastError)
          }
        >
          Save as PNG
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <Button disabled={!svg} onClick={() => void saveAs(svg, 'QR code.svg', 'pictures')}>
            Save as SVG
          </Button>
          <Button disabled={!svg} onClick={() => void copy()}>
            Copy
          </Button>
        </div>
        <p className="text-sm text-muted">
          The code contains your data directly. It never expires and nothing tracks it.
        </p>
      </div>
    </div>
  );
}
