// i18n: values
import { Lock, Trophy } from 'lucide-react';
import { ACHIEVEMENTS, scoreName } from '@/os/achievements';
import { askConfirm, cx, useAppData } from '@/os/sdk';
import { Button } from '@/ui';

export default function Achievements() {
  const [got] = useAppData<Record<string, number>>('achievements', {});
  const [scores, setScores] = useAppData<Record<string, number>>('scores', {});
  const n = ACHIEVEMENTS.filter((a) => got[a.id]).length;
  return (
    <div className="h-full overflow-y-auto p-4">
      <h1 className="text-xl font-bold">
        {n} of {ACHIEVEMENTS.length} unlocked
      </h1>
      <progress
        aria-label="Progress"
        className="my-2 h-2 w-full accent-accent"
        value={n}
        max={ACHIEVEMENTS.length}
      />
      <ul className="grid gap-1 @lg:grid-cols-2">
        {ACHIEVEMENTS.map((a) => (
          <li key={a.id} className={cx('flex items-center gap-3 rounded-ui p-2', !got[a.id] && 'text-muted')}>
            <span
              className={cx(
                'grid size-10 shrink-0 place-items-center rounded-full',
                got[a.id] ? 'bg-[#f2b33d] text-[#1c2f36]' : 'bg-raised',
              )}
            >
              {got[a.id] ? <Trophy size={18} /> : <Lock size={16} />}
            </span>
            <span>
              <span className="block text-sm font-semibold">{a.name}</span>
              <span className="block text-[0.8125rem]">
                {a.secret && !got[a.id] ? 'A secret. Keep exploring.' : a.how}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <h2 className="mt-5 mb-1 font-semibold">Best scores</h2>
      <ul className="divide-y divide-line text-sm">
        {Object.entries(scores)
          .flatMap(([k, v]) => {
            const name = scoreName(k);
            return name ? [[name, v] as const] : [];
          })
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, v]) => (
            <li key={k} className="flex justify-between py-1.5">
              <span>{k}</span>
              <b className="tabular-nums">{v}</b>
            </li>
          ))}
      </ul>
      {Object.keys(scores).length ? (
        <Button
          className="mt-3"
          onClick={() =>
            void askConfirm({ title: 'Reset all best scores?', ok: 'Reset', danger: true }).then(
              (ok) => ok && setScores({}),
            )
          }
        >
          Reset scores
        </Button>
      ) : (
        <p className="text-sm text-muted">Your game records will be listed here.</p>
      )}
    </div>
  );
}
