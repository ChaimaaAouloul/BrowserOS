import type { Act, Pet } from './logic';

/** The animal itself, drawn around (100, 110). `look` moves the shine of its eyes. */
export function Body({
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
