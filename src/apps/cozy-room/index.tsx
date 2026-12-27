// i18n: values
import { tr } from '@/i18n';
import {
  ArrowDownToLine,
  ArrowUpToLine,
  FlipHorizontal2,
  Palette,
  Plus,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  clamp,
  cx,
  launch,
  openMenu,
  pickOne,
  play,
  prefersReducedMotion,
  uid,
  useAppData,
  useFileUrl,
  useNow,
  rng,
} from '@/os/sdk';
import { setAmbience, useAmbiencePlayer, type Sound } from '@/lib/ambience';
import { Button, Segmented, Toolbar } from '@/ui';
import { KINDS, TONES, type Item, type Kind } from './things';

const WEATHER = ['Clear', 'Rain', 'Snow'] as const;
type Weather = (typeof WEATHER)[number];
interface Room {
  wall: number;
  floor: number;
  weather: Weather;
  light: 'auto' | 'day' | 'night';
  items: Item[];
}
const WALLS = ['#e4cdb4', '#b9cdbf', '#c3cfd8', '#e3bfb0', '#d5c4d6', '#e8d79f', '#56706f', '#6a5a66'];
const FLOORS = ['#a87650', '#c79a6b', '#7a553f', '#8d8a84'];
const start = (): Room => ({
  wall: 0,
  floor: 0,
  weather: 'Rain',
  light: 'auto',
  items: (
    [
      ['lights', 640, 100, 3, true],
      ['picture', 780, 260, 6],
      ['clock', 480, 230, 0],
      ['shelf', 110, 520, 1],
      ['fire', 850, 520, 5, true],
      ['rug', 520, 610, 0],
      ['plant', 640, 525, 7],
      ['lamp', 225, 535, 3, true],
      ['sofa', 420, 565, 1],
      ['cat', 640, 600, 3],
    ] as [Kind, number, number, number, boolean?][]
  ).map(([kind, x, y, color, on]) => ({ id: uid(), kind, x, y, color, on })),
});
const DROPS = (() => {
  const r = rng(5);
  return Array.from({ length: 46 }, () => ({ x: r() * 250, y: r() * 210, d: r() }));
})();

function Window({ night, weather, still }: { night: boolean; weather: Weather; still: boolean }) {
  return (
    <g transform="translate(180 90)">
      <clipPath id="cozy-window">
        <rect width="250" height="210" />
      </clipPath>
      <rect x="-14" y="-14" width="278" height="238" fill="#fbf3e2" rx="4" />
      <g clipPath="url(#cozy-window)">
        <rect
          width="250"
          height="210"
          fill={night ? '#22324d' : weather === 'Clear' ? '#a8d3df' : '#b4c3c9'}
        />
        {weather === 'Clear' && <circle cx="185" cy="52" r="20" fill={night ? '#f3ecd2' : '#fbd877'} />}
        {night &&
          weather === 'Clear' &&
          DROPS.slice(0, 22).map((s, i) => <circle key={i} cx={s.x} cy={s.y * 0.6} r="1.300" fill="#fff" />)}
        <path
          d="M0 150 C50 110 90 130 130 116 C180 100 210 126 250 112 V210 H0 Z"
          fill={night ? '#31466a' : '#8fb0a4'}
        />
        <path
          d="M0 184 C60 150 110 172 160 158 C200 148 230 160 250 156 V210 H0 Z"
          fill={night ? '#1a2740' : '#5f8a76'}
        />
        {[
          [38, 176],
          [82, 168],
          [205, 162],
        ].map(([x, y]) => (
          <path key={x} d={`M${x} ${y - 46} l16 46 h-32 z`} fill={night ? '#142036' : '#44705d'} />
        ))}
        {weather !== 'Clear' && (
          <g className={still ? '' : weather === 'Rain' ? 'cozy-rain' : 'cozy-snow'}>
            {[0, -210].map((o) => (
              <g key={o} transform={`translate(0 ${o})`}>
                {DROPS.map((s, i) =>
                  weather === 'Rain' ? (
                    <path
                      key={i}
                      d={`M${s.x} ${s.y} l-3 ${10 + s.d * 9}`}
                      stroke="#e4eef2"
                      strokeOpacity=".6"
                      strokeWidth="1.500"
                    />
                  ) : (
                    <circle key={i} cx={s.x} cy={s.y} r={1.4 + s.d * 2} fill="#fff" />
                  ),
                )}
              </g>
            ))}
          </g>
        )}
      </g>
      <path d="M125 0 V210 M0 100 H250" stroke="#fbf3e2" strokeWidth="9" />
      <rect x="-24" y="218" width="298" height="13" rx="3" fill="#f3e6cb" />
    </g>
  );
}
function Thing({ item, time, still }: { item: Item; time: Date; still: boolean }) {
  const pic = useFileUrl(item.file ?? null);
  return (
    <>
      {KINDS[item.kind].draw({
        c: TONES[item.color % TONES.length],
        on: !!item.on,
        time,
        pic: pic || undefined,
        still,
      })}
    </>
  );
}
export default function CozyRoom() {
  const [room, setRoom] = useAppData<Room>('cozy.room', start());
  const [edit, setEdit] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const amb = useAmbiencePlayer();
  const time = useNow(20000);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const still = prefersReducedMotion();
  const hour = time.getHours();
  const night = room.light === 'night' || (room.light === 'auto' && (hour < 7 || hour >= 19));
  const patch = (p: Partial<Room>) => setRoom({ ...room, ...p });
  const change = (id: string, p: Partial<Item>) =>
    patch({ items: room.items.map((i) => (i.id === id ? { ...i, ...p } : i)) });
  const item = room.items.find((i) => i.id === sel);
  const fire = room.items.some((i) => i.kind === 'fire' && i.on);
  // The room decides which sounds play, the switch in the toolbar whether they do.
  const [sound, setSound] = useState(false);
  useEffect(() => {
    if (!sound) return;
    const levels: Partial<Record<Sound, number>> = {};
    if (room.weather === 'Rain') levels.Rain = 0.55;
    if (room.weather === 'Snow') levels.Wind = 0.35;
    if (room.weather === 'Clear') levels[night ? 'Crickets' : 'Birds'] = 0.45;
    if (fire) levels.Fire = 0.6;
    setAmbience({ levels, playing: true });
  }, [sound, room.weather, fire, night]);
  const at = (e: React.PointerEvent) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    return [p.x, p.y];
  };
  const act = async (i: Item) => {
    if (i.kind === 'lamp' || i.kind === 'lights' || i.kind === 'fire') {
      play('tap');
      change(i.id, { on: !i.on });
    } else if (i.kind === 'cat') {
      play('tap');
      change(i.id, { on: true });
      setTimeout(
        () =>
          setRoom((r) => ({ ...r, items: r.items.map((x) => (x.id === i.id ? { ...x, on: false } : x)) })),
        1800,
      );
    } else if (i.kind === 'radio') launch('music');
    else if (i.kind === 'clock') launch('clock');
    else if (i.kind === 'shelf') launch('ebook');
    else if (i.kind === 'picture') {
      const node = await pickOne(['image/']);
      if (node) change(i.id, { file: node.id });
    }
  };
  const add = (e: React.MouseEvent) => {
    const b = e.currentTarget.getBoundingClientRect();
    openMenu(
      b.left,
      b.bottom + 4,
      (Object.keys(KINDS) as Kind[]).map((kind) => ({
        label: KINDS[kind].name,
        onClick: () => {
          const id = uid();
          patch({
            items: [
              ...room.items,
              {
                id,
                kind,
                x: 500,
                y: KINDS[kind].wall ? 220 : 570,
                color: room.items.length % TONES.length,
                on: true,
              },
            ],
          });
          setSel(id);
        },
      })),
    );
  };
  const lampOn = room.items.filter(
    (i) => i.on && (i.kind === 'lamp' || i.kind === 'fire' || i.kind === 'lights'),
  );
  return (
    <div className="flex h-full flex-col">
      <Toolbar>
        <Button pressed={edit} onClick={() => (setEdit(!edit), setSel(null))}>
          {edit ? 'Done' : 'Arrange'}
        </Button>
        {edit ? (
          <>
            <Button icon={<Plus size={15} />} onClick={add}>
              Add
            </Button>
            <Button
              icon={<Palette size={15} />}
              onClick={() => patch({ wall: (room.wall + 1) % WALLS.length })}
            >
              Wall
            </Button>
            <Button
              icon={<Palette size={15} />}
              onClick={() => patch({ floor: (room.floor + 1) % FLOORS.length })}
            >
              Floor
            </Button>
          </>
        ) : (
          <>
            <Segmented
              label="Weather outside"
              value={room.weather}
              options={WEATHER.map((w) => ({
                value: w,
                label: tr(w === 'Clear' ? 'Clear\u0004cozy-room' : w),
              }))}
              onChange={(weather) => patch({ weather })}
            />
            <Segmented
              label="Light"
              value={room.light}
              onChange={(light) => patch({ light })}
              options={[
                { value: 'auto', label: 'Auto' },
                { value: 'day', label: 'Day' },
                { value: 'night', label: 'Night' },
              ]}
            />
            <Button
              pressed={sound && amb.playing}
              icon={sound && amb.playing ? <Volume2 size={16} /> : <VolumeX size={16} />}
              onClick={() => {
                if (sound && amb.playing) setAmbience({ playing: false });
                setSound(!(sound && amb.playing));
              }}
            >
              Sound
            </Button>
          </>
        )}
      </Toolbar>
      <div
        className="relative min-h-0 flex-1 overflow-x-auto overflow-y-hidden"
        style={{ background: WALLS[room.wall], containerType: 'size' }}
      >
        <svg
          ref={svg}
          viewBox="0 0 1000 640"
          preserveAspectRatio="xMidYMid meet"
          className={cx('block h-full w-[max(100cqw,85cqh)]', edit ? 'touch-none' : 'touch-pan-x')}
          role="group"
          aria-label="Your room"
          onPointerDown={(e) => e.target === e.currentTarget && setSel(null)}
        >
          <rect x="-900" y="-900" width="2800" height="1400" fill={WALLS[room.wall]} pointerEvents="none" />
          <rect x="-900" y="484" width="2800" height="16" fill="#fbf3e2" pointerEvents="none" />
          <rect x="-900" y="500" width="2800" height="1400" fill={FLOORS[room.floor]} pointerEvents="none" />
          <path
            d="M-900 532 H1900 M-900 572 H1900 M-900 616 H1900 M-900 664 H1900 M-900 716 H1900 M-900 772 H1900 M60 500 V532 M380 500 V532 M720 500 V532 M200 532 V572 M560 532 V572 M900 532 V572 M90 572 V616 M440 572 V616 M790 572 V616"
            stroke="#000"
            strokeOpacity=".13"
            strokeWidth="2.500"
            pointerEvents="none"
          />
          <Window night={night} weather={room.weather} still={still} />
          {room.items.map((i) => {
            const k = KINDS[i.kind];
            const live = edit || k.act;
            return (
              <g
                key={i.id}
                transform={`translate(${i.x} ${i.y})`}
                {...(live
                  ? {
                      role: 'button',
                      tabIndex: 0,
                      'aria-label': edit ? k.name : `${tr(k.name)}: ${tr(k.act ?? '')}`,
                      'aria-pressed': edit ? sel === i.id : undefined,
                    }
                  : { pointerEvents: 'none' as const })}
                className={cx('outline-none', live && 'cursor-pointer focus-visible:[&>.ring]:opacity-100')}
                onPointerDown={(e) => {
                  if (!edit) return;
                  setSel(i.id);
                  const [x, y] = at(e);
                  drag.current = { dx: i.x - x, dy: i.y - y };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  if (!drag.current || sel !== i.id) return;
                  const [x, y] = at(e);
                  change(i.id, {
                    x: clamp(x + drag.current.dx, 20, 980),
                    y: clamp(y + drag.current.dy, 60, 640),
                  });
                }}
                onPointerUp={() => (drag.current = null)}
                onPointerCancel={() => (drag.current = null)}
                onClick={() => !edit && act(i)}
                onKeyDown={(e) => {
                  const d = {
                    ArrowLeft: [-10, 0],
                    ArrowRight: [10, 0],
                    ArrowUp: [0, -10],
                    ArrowDown: [0, 10],
                  }[e.key];
                  if (edit && d) {
                    e.preventDefault();
                    setSel(i.id);
                    change(i.id, { x: clamp(i.x + d[0], 20, 980), y: clamp(i.y + d[1], 60, 640) });
                  } else if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (edit) setSel(i.id);
                    else void act(i);
                  }
                }}
              >
                <g transform={i.flip ? 'scale(-1 1)' : undefined}>
                  <Thing item={i} time={time} still={still} />
                </g>
                <rect
                  className="ring"
                  x={-k.w / 2 - 5}
                  y={-k.h - 5}
                  width={k.w + 10}
                  height={k.h + 10}
                  rx="8"
                  fill="transparent"
                  stroke="#17323a"
                  strokeWidth="3"
                  strokeDasharray="9 7"
                  opacity={edit && sel === i.id ? 1 : 0}
                />
              </g>
            );
          })}
          {night && (
            <g pointerEvents="none" style={{ mixBlendMode: 'multiply' }}>
              <mask id="cozy-glow" maskUnits="userSpaceOnUse" x="-900" y="-900" width="2800" height="2800">
                <rect x="-900" y="-900" width="2800" height="2800" fill="#fff" />
                {lampOn.map((i) => (
                  <circle
                    key={i.id}
                    cx={i.x}
                    cy={i.y - { lamp: 180, fire: 40, lights: 30 }[i.kind as 'lamp']}
                    r={i.kind === 'lights' ? 330 : 280}
                    fill="url(#cozy-soft)"
                  />
                ))}
              </mask>
              <radialGradient id="cozy-soft">
                <stop offset="0" stopColor="#000" />
                <stop offset="0.35" stopColor="#000" stopOpacity=".75" />
                <stop offset="1" stopColor="#000" stopOpacity="0" />
              </radialGradient>
              <rect x="-900" y="-900" width="2800" height="2800" fill="#5a6390" mask="url(#cozy-glow)" />
            </g>
          )}
        </svg>
        {item && (
          <div
            role="toolbar"
            aria-label={KINDS[item.kind].name}
            className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1 rounded-ui border border-line bg-surface p-1 shadow-pop"
          >
            <Button
              tone="ghost"
              icon={<Palette size={16} />}
              aria-label="Next colour"
              title="Next colour"
              onClick={() => change(item.id, { color: (item.color + 1) % TONES.length })}
            />
            <Button
              tone="ghost"
              icon={<FlipHorizontal2 size={16} />}
              aria-label="Mirror"
              title="Mirror"
              onClick={() => change(item.id, { flip: !item.flip })}
            />
            <Button
              tone="ghost"
              icon={<ArrowUpToLine size={16} />}
              aria-label="To the front"
              title="To the front"
              onClick={() => patch({ items: [...room.items.filter((i) => i !== item), item] })}
            />
            <Button
              tone="ghost"
              icon={<ArrowDownToLine size={16} />}
              aria-label="To the back"
              title="To the back"
              onClick={() => patch({ items: [item, ...room.items.filter((i) => i !== item)] })}
            />
            <Button
              tone="ghost"
              icon={<Trash2 size={16} />}
              aria-label="Remove"
              title="Remove"
              onClick={() => {
                patch({ items: room.items.filter((i) => i !== item) });
                setSel(null);
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
