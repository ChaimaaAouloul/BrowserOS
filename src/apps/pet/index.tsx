// i18n: list
import { tr } from '@/i18n';
import { Bath, Bone, Hand, Moon, Sun, ToyBrick } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { askConfirm, cx, play, useAppData, useWindow } from '@/os/sdk';
import { Button, Field, Segmented } from '@/ui';
import { care, mood, passTime, stage, type Act, type Pet } from './logic';

const KINDS: Pet['kind'][] = ['cat', 'dog', 'bunny', 'dragon'];
const COLORS = ['#e8973f', '#8fa7b3', '#c9a27a', '#7fb58a', '#d98a8f', '#8a74b0'];
const COLOR_NAMES = ['Ginger', 'Grey', 'Sand', 'Green', 'Rose', 'Violet'];
function Body({
  kind,
  color,
  face,
  look,
  busy,
}: {
  kind: Pet['kind'];
  color: string;
  face: string;
  look: [number, number];
  busy: Act | null;
}) {
  const dark = `color-mix(in srgb, ${color} 72%, #2b2430)`;
  const pale = `color-mix(in srgb, ${color} 35%, #fff6e6)`;
  const shut = face === 'asleep' || busy === 'pet' || busy === 'wash';
  const sad = ['hungry', 'bored', 'dirty', 'sleepy'].includes(face) && !busy;
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      {kind === 'cat' && <path d="M148 168c26 4 34-22 20-38" fill="none" stroke={color} strokeWidth="13" />}
      {kind === 'dog' && <path d="M146 158c16-2 24-14 22-28" fill="none" stroke={color} strokeWidth="13" />}
      {kind === 'bunny' && <circle cx="150" cy="166" r="12" fill={pale} />}
      {kind === 'dragon' && (
        <>
          <path d="M146 172c30 2 38-14 34-30l10 2-12-16-10 16 6 0c0 10-10 14-28 10z" fill={color} />
          <path
            d="M136 120c20-26 38-24 46-20-8 6-6 12-4 18-10-2-14 2-16 10-8-6-16-6-26-8zM64 120c-20-26-38-24-46-20 8 6 6 12 4 18 10-2 14 2 16 10 8-6 16-6 26-8z"
            fill={dark}
          />
        </>
      )}
      <ellipse cx="100" cy="156" rx="48" ry="38" fill={color} />
      <ellipse cx="100" cy="164" rx="30" ry="26" fill={pale} />
      <ellipse cx="76" cy="190" rx="16" ry="9" fill={dark} />
      <ellipse cx="124" cy="190" rx="16" ry="9" fill={dark} />
      {kind === 'cat' && (
        <path d="M56 74L54 36l30 18zM144 74l2-38-30 18z" fill={color} stroke={dark} strokeWidth="3" />
      )}
      {kind === 'bunny' && (
        <g fill={color}>
          <ellipse cx="78" cy="30" rx="11" ry="34" transform="rotate(-8 78 30)" />
          <ellipse cx="122" cy="30" rx="11" ry="34" transform="rotate(8 122 30)" />
          <ellipse cx="78" cy="32" rx="5" ry="24" fill={pale} transform="rotate(-8 78 32)" />
          <ellipse cx="122" cy="32" rx="5" ry="24" fill={pale} transform="rotate(8 122 32)" />
        </g>
      )}
      {kind === 'dragon' && (
        <path d="M66 50l-6-24 20 14zM134 50l6-24-20 14zM100 36l-8-14 8-10 8 10z" fill="#f2d9a0" />
      )}
      <ellipse cx="100" cy="88" rx="54" ry="46" fill={color} />
      {kind === 'dog' && (
        <path
          d="M50 66c-18 4-20 40-8 54 12-4 18-24 18-42zM150 66c18 4 20 40 8 54-12-4-18-24-18-42z"
          fill={dark}
        />
      )}
      <ellipse cx="100" cy="104" rx="26" ry="19" fill={pale} />
      {shut ? (
        <path d="M66 86q10 8 20 0M114 86q10 8 20 0" fill="none" stroke="#2b2430" strokeWidth="4" />
      ) : (
        <g>
          <ellipse cx="76" cy="84" rx="9" ry={sad ? 8 : 11} fill="#2b2430" />
          <ellipse cx="124" cy="84" rx="9" ry={sad ? 8 : 11} fill="#2b2430" />
          <circle cx={78 + look[0]} cy={80 + look[1]} r="3.500" fill="#fff" />
          <circle cx={126 + look[0]} cy={80 + look[1]} r="3.500" fill="#fff" />
        </g>
      )}
      <path d="M94 97h12l-6 7z" fill="#5a3a40" />
      {busy === 'feed' ? (
        <ellipse cx="100" cy="112" rx="8" ry="6" fill="#7c3038" />
      ) : (
        <path
          d={sad ? 'M90 115q10-7 20 0' : 'M90 109q5 6 10 0q5 6 10 0'}
          fill="none"
          stroke="#5a3a40"
          strokeWidth="3"
        />
      )}
      <circle cx="60" cy="102" r="7" fill="#e88a80" opacity=".45" />
      <circle cx="140" cy="102" r="7" fill="#e88a80" opacity=".45" />
      {face === 'dirty' && (
        <g fill="#6b5638" opacity=".55">
          <circle cx="70" cy="150" r="6" />
          <circle cx="128" cy="164" r="8" />
          <circle cx="118" cy="62" r="5" />
        </g>
      )}
    </g>
  );
}
export default function PetApp() {
  const [pet, setPet] = useAppData<Pet | null>('pet.pet', null);
  const win = useWindow();
  const [busy, setBusy] = useState<Act | null>(null);
  const [say, setSay] = useState('');
  const [look, setLook] = useState<[number, number]>([0, 0]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    const tick = () => setPet((p) => p && passTime(p, Date.now()));
    tick();
    const h = setInterval(tick, 5000);
    return () => (clearInterval(h), clearTimeout(timer.current));
  }, [setPet]);
  useEffect(() => {
    if (pet) win.setTitle(pet.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pet?.name]);
  if (!pet) return <Adopt done={setPet} />;
  const act = (a: Act) => {
    const r = care(passTime(pet, Date.now()), a);
    setPet(r.pet);
    setSay(r.say);
    setBusy(r.pet.love > pet.love ? a : null);
    play(r.pet.love > pet.love ? 'tap' : 'error');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => (setBusy(null), setSay('')), 1700);
  };
  const m = mood(pet);
  const night = pet.asleep;
  const days = Math.floor((Date.now() - pet.born) / 864e5);
  const size = { baby: 0.72, young: 0.86, 'grown up': 1 }[stage(pet)];
  const words = {
    hungry: 'I could eat a whole folder',
    bored: 'Shall we play?',
    dirty: 'A bath would be nice',
    sleepy: 'So sleepy',
    delighted: 'Best day ever',
    content: '',
    asleep: '',
  }[m];
  return (
    <div className="flex h-full flex-col">
      <div
        className="relative min-h-0 flex-1 overflow-hidden"
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setLook([((e.clientX - r.left) / r.width - 0.5) * 7, ((e.clientY - r.top) / r.height - 0.4) * 7]);
        }}
      >
        <svg
          viewBox="0 0 320 240"
          preserveAspectRatio="xMidYMax slice"
          className="absolute inset-0 size-full"
          role="img"
          aria-label={`${pet.name}, ${tr(pet.kind[0].toUpperCase() + pet.kind.slice(1))}: ${tr(m)}`}
        >
          <rect width="320" height="240" fill={night ? '#2c3550' : '#f3dfc1'} />
          <g fill={night ? '#35405f' : '#ecd3ae'}>
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <rect key={i} x={i * 44} width="22" height="180" />
            ))}
          </g>
          <rect
            x="26"
            y="28"
            width="66"
            height="72"
            rx="4"
            fill={night ? '#17203a' : '#a9d8e2'}
            stroke={night ? '#59688f' : '#fff8ea'}
            strokeWidth="7"
          />
          <path d="M59 28v72M26 64h66" stroke={night ? '#59688f' : '#fff8ea'} strokeWidth="5" />
          <circle cx="76" cy="46" r="8" fill={night ? '#f1ead2' : '#f6c453'} />
          <g transform="translate(238 34)">
            <rect width="54" height="40" rx="3" fill={night ? '#4b5a80' : '#c8623a'} />
            <rect x="5" y="5" width="44" height="30" fill={night ? '#28324f' : '#fff3dc'} />
            <path d="M8 34l12-14 8 8 8-12 10 18z" fill={night ? '#3f4f78' : '#7fb58a'} />
          </g>
          <rect y="180" width="320" height="60" fill={night ? '#3a3550' : '#c08a5c'} />
          <ellipse cx="160" cy="212" rx="112" ry="20" fill={night ? '#4a5a86' : '#d9705a'} />
          <ellipse cx="160" cy="212" rx="88" ry="14" fill={night ? '#5a6b9a' : '#eec28d'} />
          <g transform={`translate(${160 - 100 * size} ${212 - 196 * size}) scale(${size})`}>
            <g
              className={cx(
                'origin-[50%_100%] [transform-box:fill-box]',
                busy === 'play'
                  ? 'animate-[hop_.45s_ease-in-out_infinite]'
                  : 'animate-[breathe_3.2s_ease-in-out_infinite]',
              )}
              role="button"
              onPointerDown={() => act('pet')}
              style={{ cursor: 'pointer' }}
            >
              <Body kind={pet.kind} color={pet.color} face={m} look={look} busy={busy} />
            </g>
          </g>
          {busy === 'feed' && (
            <g className="anim-pop">
              <path d="M214 208h40l-6 16h-28z" fill="#3b7c93" />
              <ellipse cx="234" cy="208" rx="20" ry="6" fill="#a86a3a" />
            </g>
          )}
          {busy === 'play' && (
            <circle
              cx="246"
              cy="206"
              r="14"
              fill="#e8613c"
              stroke="#fff3dc"
              strokeWidth="4"
              className="animate-[hop_.6s_ease-in-out_infinite]"
            />
          )}
          {busy === 'wash' &&
            [
              [110, 96, 12],
              [204, 80, 15],
              [134, 60, 9],
              [190, 130, 11],
              [118, 150, 14],
              [168, 48, 8],
            ].map(([x, y, r]) => (
              <circle
                key={x}
                cx={x}
                cy={y}
                r={r}
                fill="#fff"
                stroke="#9fd3e0"
                strokeWidth="2"
                opacity=".85"
                className="animate-[breathe_1s_ease-in-out_infinite]"
              />
            ))}
          {busy === 'pet' && (
            <path
              d="M214 62c-6-10-20-4-16 8 3 7 10 11 16 16 6-5 13-9 16-16 4-12-10-18-16-8z"
              fill="#e05a5a"
              className="animate-[hop_.7s_ease-in-out_infinite]"
            />
          )}
          {night && (
            <g fill="#dbe2f5" fontWeight="700" className="animate-[breathe_2s_ease-in-out_infinite]">
              <text x="212" y="110" fontSize="18">
                z
              </text>
              <text x="226" y="92" fontSize="24">
                z
              </text>
            </g>
          )}
        </svg>
        {(say || words) && !night && (
          <p
            role="status"
            className="absolute top-3 left-1/2 -translate-x-1/2 rounded-full bg-[#fffaf0] px-4 py-1.5 text-sm font-semibold whitespace-nowrap text-[#3b2f33]"
          >
            {say || words}
          </p>
        )}
      </div>
      <div className="flex-none border-t border-line bg-sunken p-3">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3">
          <h2 className="text-lg font-bold">{pet.name}</h2>
          <p className="text-sm text-muted">
            {stage(pet)}, {days ? `${days} day${days > 1 ? 's' : ''} old` : 'born today'}, {m}
          </p>
        </div>
        <div className="mb-3 grid grid-cols-4 gap-3">
          {(
            [
              ['Food', pet.food, '#d9705a'],
              ['Fun', pet.fun, '#d99a2b'],
              ['Clean', pet.clean, '#4a93b8'],
              ['Rest', pet.rest, '#7a68a6'],
            ] as const
          ).map(([k, v, c]) => (
            <div key={k} className="text-xs">
              {tr(k)}
              <div
                role="meter"
                aria-label={tr(k)}
                aria-valuenow={Math.round(v)}
                aria-valuemin={0}
                aria-valuemax={100}
                className="mt-1 h-2 overflow-hidden rounded-full bg-raised"
              >
                <div
                  className="h-full rounded-full transition-[width] duration-500"
                  style={{ width: `${v}%`, background: c }}
                />
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button icon={<Bone size={16} />} onClick={() => act('feed')}>
            Feed
          </Button>
          <Button icon={<ToyBrick size={16} />} onClick={() => act('play')}>
            Play
          </Button>
          <Button icon={<Bath size={16} />} onClick={() => act('wash')}>
            Wash
          </Button>
          <Button icon={<Hand size={16} />} onClick={() => act('pet')}>
            Cuddle
          </Button>
          <Button
            icon={night ? <Sun size={16} /> : <Moon size={16} />}
            onClick={() => setPet({ ...passTime(pet, Date.now()), asleep: !night })}
          >
            {night ? 'Wake up' : 'Sleep'}
          </Button>
          <Button
            tone="ghost"
            className="ms-auto"
            onClick={() =>
              void askConfirm({
                title: `Say goodbye to ${pet.name}?`,
                body: 'They will move to a farm with plenty of friends, and you can adopt another pet.',
                ok: 'Say goodbye',
                danger: true,
              }).then((ok) => ok && setPet(null))
            }
          >
            New pet
          </Button>
        </div>
      </div>
    </div>
  );
}
function Adopt({ done }: { done: (p: Pet) => void }) {
  const [kind, setKind] = useState<Pet['kind']>('cat');
  const [color, setColor] = useState(COLORS[0]);
  const [name, setName] = useState('');
  return (
    <form
      className="mx-auto flex h-full max-w-sm flex-col gap-4 overflow-y-auto p-5 *:flex-none first:*:mt-auto last:*:mb-auto"
      onSubmit={(e) => {
        e.preventDefault();
        const now = Date.now();
        done({
          name: name.trim() || 'Pixel',
          kind,
          color,
          born: now,
          seen: now,
          food: 60,
          fun: 55,
          clean: 90,
          rest: 80,
          asleep: false,
          love: 0,
        });
      }}
    >
      <svg viewBox="0 0 200 200" className="mx-auto w-44" aria-hidden>
        <Body kind={kind} color={color} face="content" look={[0, 0]} busy={null} />
      </svg>
      <h2 className="text-center text-xl font-bold">Adopt a friend</h2>
      <Segmented
        label="Animal"
        value={kind}
        onChange={setKind}
        options={KINDS.map((k) => ({ value: k, label: tr(k[0].toUpperCase() + k.slice(1)) }))}
      />
      <div className="flex justify-center gap-2.5">
        {COLORS.map((c, i) => (
          <button
            key={c}
            type="button"
            aria-label={tr(COLOR_NAMES[i])}
            aria-pressed={c === color}
            className="size-9 rounded-full aria-pressed:outline-3 aria-pressed:outline-offset-2 aria-pressed:outline-accent"
            style={{ background: c }}
            onClick={() => setColor(c)}
          />
        ))}
      </div>
      <Field label="Name">
        <input
          className="field"
          maxLength={20}
          placeholder="Pixel"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <Button type="submit" tone="primary">
        Adopt
      </Button>
      <p className="text-center text-xs text-muted">
        Your pet lives in this browser and gets hungry in real time, but it always waits for you.
      </p>
    </form>
  );
}
