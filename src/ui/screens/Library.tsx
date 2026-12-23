import { Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import * as engine from '@/engine';
import { useData } from '@/state/selectors';
import { ExerciseDemo } from '../demo/ExerciseDemo';
import { Button, Chip, Empty, Panel, Screen, cx, kit } from '../kit/kit';
import { href } from '../router';
import s from './Library.module.css';

export type Area = 'push' | 'pull' | 'legs' | 'core' | 'cardio' | 'mobility';

const AREA_OF: Record<engine.Pattern, Area> = {
  hPush: 'push', vPush: 'push', fly: 'push', lateralRaise: 'push', triceps: 'push',
  hPull: 'pull', vPull: 'pull', rearDelt: 'pull', curl: 'pull', shrug: 'pull', grip: 'pull',
  squat: 'legs', lunge: 'legs', hinge: 'legs', bridge: 'legs', kneeFlex: 'legs', kneeExt: 'legs', calf: 'legs', hipAbd: 'legs',
  coreFlex: 'core', coreStab: 'core', coreRot: 'core', backExt: 'core',
  cardio: 'cardio',
  mobility: 'mobility',
};

export const AREA_LABEL: Record<Area, string> = { push: 'Push', pull: 'Pull', legs: 'Legs', core: 'Core', cardio: 'Cardio', mobility: 'Mobility' };

export const areaOf = (pattern: engine.Pattern): Area => AREA_OF[pattern];

export const EQUIPMENT_LABEL: Record<engine.EquipmentId, string> = {
  bands: 'Bands',
  pullupBar: 'Pull-up bar',
  dipStation: 'Dip station',
  rings: 'Rings',
  dumbbells: 'Dumbbells',
  kettlebell: 'Kettlebell',
  bench: 'Bench',
  barbell: 'Barbell',
  rack: 'Rack',
  cable: 'Cable',
  machines: 'Machines',
};

export const equipmentText = (equipment: readonly engine.EquipmentId[]): string => (equipment.length === 0 ? 'No equipment' : equipment.map((e) => EQUIPMENT_LABEL[e]).join(', '));

export function LevelTicks({ level }: { level: number }) {
  return (
    <span className={s.level} role="img" aria-label={`Level ${level} of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={cx(s.tick, n <= level && s.tickOn)} />
      ))}
    </span>
  );
}

const PAGE = 60;
const FILTERS: ReadonlyArray<Area | 'all'> = ['all', 'push', 'pull', 'legs', 'core', 'cardio', 'mobility'];
const plain = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Kept while the app is open, so that coming back from an exercise does not lose your place in the list. */
let memory: { query: string; area: Area | 'all'; mine: boolean | null; limit: number } = { query: '', area: 'all', mine: null, limit: PAGE };

export function Library() {
  const data = useData();
  const plan = data.plan;
  const [state, setState] = useState(memory);
  const { query, area, limit } = state;
  const mine = plan !== null && (state.mine ?? true);
  useEffect(() => {
    memory = state;
  }, [state]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const found = useMemo(() => {
    const q = plain(query);
    return engine.EXERCISES.filter(
      (ex) =>
        (area === 'all' || areaOf(ex.pattern) === area) &&
        (!mine || !plan || engine.hasEquipmentFor(ex, plan.profile.equipment)) &&
        (q === '' || [ex.name, ...(ex.aliases ?? [])].some((name) => plain(name).includes(q))),
    );
  }, [query, area, mine, plan]);

  const change = (patch: Partial<typeof memory>): void => setState((st) => ({ ...st, limit: PAGE, ...patch }));

  return (
    <Screen testId="screen-library" onBack eyebrow={`${engine.EXERCISES.length} movements`} title="Library">
      <div className={kit.stack}>
        <label className={s.search}>
          <Search size={18} aria-hidden />
          <input className={s.searchInput} type="search" value={query} placeholder="Search exercises" aria-label="Search exercises by name" autoComplete="off" data-testid="library-search" onChange={(e) => change({ query: e.target.value })} />
        </label>
        <div className={kit.chipRow} role="group" aria-label="Body area">
          {FILTERS.map((f) => (
            <Chip key={f} active={area === f} onClick={() => change({ area: f })}>
              {f === 'all' ? 'All' : AREA_LABEL[f]}
            </Chip>
          ))}
        </div>
        {plan && (
          <div className={kit.chipRow}>
            <Chip active={mine} onClick={() => change({ mine: !mine })}>
              My equipment
            </Chip>
          </div>
        )}
      </div>

      <p className="t-label" role="status">
        {found.length} {found.length === 1 ? 'exercise' : 'exercises'}
      </p>

      {found.length === 0 ? (
        <Panel>
          <Empty title="Nothing matches" action={<Button onClick={() => change({ query: '', area: 'all', mine: false })}>Clear filters</Button>}>
            Try a shorter name, another body area{mine ? ', or turn off My equipment' : ''}.
          </Empty>
        </Panel>
      ) : (
        <ul className={s.list}>
          {found.slice(0, limit).map((ex) => (
            <li key={ex.id}>
              <a className={s.row} href={href(`exercise/${ex.id}`)} data-testid={`exercise-row-${ex.id}`}>
                <span className={s.thumb} aria-hidden>
                  <ExerciseDemo id={ex.id} size={56} playing={false} />
                </span>
                <span className={s.info}>
                  <span className={s.name}>{ex.name}</span>
                  <span className={s.meta}>{ex.primary.map((m) => engine.MUSCLE_INFO[m].label).join(', ') || AREA_LABEL[areaOf(ex.pattern)]}</span>
                  <span className={s.meta}>{equipmentText(ex.equipment)}</span>
                </span>
                <LevelTicks level={ex.level} />
              </a>
            </li>
          ))}
        </ul>
      )}

      {found.length > limit && (
        <Button block onClick={() => setState((st) => ({ ...st, limit: st.limit + PAGE }))}>
          Show more ({found.length - limit} left)
        </Button>
      )}
    </Screen>
  );
}
