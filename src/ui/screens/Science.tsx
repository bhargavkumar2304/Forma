import { ChevronDown } from 'lucide-react';
import { useEffect } from 'react';
import * as engine from '@/engine';
import { useData } from '@/state/selectors';
import { Panel, Screen, SectionTitle, cx } from '../kit/kit';
import s from './Science.module.css';

const RULES: ReadonlyArray<[string, string]> = [
  ['Adults only', 'No calorie or body-fat targets for anyone under 18.'],
  ['Calorie floor', `A deficit never takes you below ${engine.CALORIE_FLOOR.male} kcal a day for men or ${engine.CALORIE_FLOOR.female} kcal for women.`],
  ['Leanness limit', `Body-fat targets go no lower than ${engine.TARGET_BODY_FAT_LIMITS.male.min} % for men or ${engine.TARGET_BODY_FAT_LIMITS.female.min} % for women.`],
  ['Rate of loss', 'Planned weight loss is capped near 1 % of body weight per week.'],
  ['Healthy weight', `FORMA never plans a cut below a healthy weight for your height (BMI ${engine.HEALTHY_BMI_MIN}).`],
  ['Estimates only', 'Nothing here is a measurement or a diagnosis.'],
];

const cite = (id: string): string | null => {
  const ref = engine.findReference(id);
  return ref ? `${ref.authors.replace(/\.$/, '')} (${ref.year})` : null;
};

export function Science() {
  const plan = useData().plan;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  return (
    <Screen testId="screen-science" onBack bare eyebrow="Method" title="How FORMA works">
      <p className="t-body">
        FORMA estimates your body composition, the energy you use each day, and how fast you can safely change. It turns those into calories, protein, training and habits. Every number is an estimate, and it gets corrected from your own data: your weigh-ins, your food log and the sets you record.
      </p>

      {plan && plan.explanations.length > 0 && (
        <>
          <SectionTitle>Why your plan looks like this</SectionTitle>
          <Panel className={s.list}>
            {plan.explanations.map((e) => (
              <details key={e.id} className={s.item}>
                <summary className={s.summary}>
                  <span>{e.title}</span>
                  <ChevronDown size={18} aria-hidden />
                </summary>
                <div className={s.body}>
                  <p>{e.body}</p>
                  {e.refs && <p className="t-small">{e.refs.map(cite).filter(Boolean).join(' · ')}</p>}
                </div>
              </details>
            ))}
          </Panel>
        </>
      )}

      <SectionTitle>Safety rules FORMA never breaks</SectionTitle>
      <Panel ticks>
        <ul className={s.rules}>
          {RULES.map(([title, text]) => (
            <li key={title}>
              <p className={s.strong}>{title}</p>
              <p className="t-small">{text}</p>
            </li>
          ))}
        </ul>
      </Panel>

      <SectionTitle>Before you start</SectionTitle>
      <Panel>
        <ul className={s.rules}>
          {engine.READINESS_QUESTIONS.map((q) => (
            <li key={q}>{q}</li>
          ))}
        </ul>
        <p className={cx(s.strong, s.after)}>If you answer yes to any of these, talk to a doctor before you start.</p>
      </Panel>

      <SectionTitle>References</SectionTitle>
      <Panel>
        <ul className={s.rules}>
          {engine.REFERENCES.map((r) => (
            <li key={r.id}>
              <p className="t-small">
                {r.authors.replace(/\.$/, '')} ({r.year})
              </p>
              <p className={s.strong}>
                {r.url ? (
                  <a className="t-link" href={r.url} target="_blank" rel="noreferrer">
                    {r.title}
                  </a>
                ) : (
                  r.title
                )}
              </p>
              <p className={s.source}>{r.source}</p>
            </li>
          ))}
        </ul>
      </Panel>

      <SectionTitle>Food data</SectionTitle>
      <Panel>
        <p className="t-small">
          The common foods and Indian dishes are typical values put together for FORMA. The large search list comes from{' '}
          <a className="t-link" href="https://fdc.nal.usda.gov" target="_blank" rel="noreferrer">
            USDA FoodData Central
          </a>{' '}
          (public domain) and, for packets sold in India, from{' '}
          <a className="t-link" href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer">
            Open Food Facts
          </a>
          , whose volunteers type in the labels, under the{' '}
          <a className="t-link" href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">
            Open Database License
          </a>
          . It is stored in the app, so searches stay on your device. The packet in your hand is always right.
        </p>
      </Panel>

      <p className="t-small">{engine.DISCLAIMER}</p>
    </Screen>
  );
}
