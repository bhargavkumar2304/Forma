/** Dev harness: the body figure across body-fat and muscle levels. Open /dev/figure.html. */
import { createRoot } from 'react-dom/client';
import '@/styles/base.css';
import { BodyFigure } from '@/ui/figure/BodyFigure';

const ROWS: Array<['male' | 'female', number[], number[]]> = [
  ['male', [8, 12, 17, 24, 32, 40], [18.5, 21, 24.5]],
  ['female', [16, 21, 26, 33, 40, 48], [14.5, 17, 20]],
];

function Page() {
  return (
    <main style={{ padding: 16, display: 'grid', gap: 18 }}>
      {ROWS.map(([sex, fats, ffmis]) =>
        ffmis.map((ffmi) => (
          <section key={`${sex}${ffmi}`} style={{ display: 'flex', gap: 6, alignItems: 'flex-end' }}>
            <p className="t-label" style={{ width: 70 }}>
              {sex} · ffmi {ffmi}
            </p>
            {fats.map((bf) => (
              <div key={bf} style={{ textAlign: 'center' }}>
                <BodyFigure current={{ sex, bodyFatPct: bf, ffmi }} height={230} />
                <p className="t-label">{bf} %</p>
              </div>
            ))}
            <div style={{ textAlign: 'center', marginLeft: 20 }}>
              <BodyFigure current={{ sex, bodyFatPct: fats[4]!, ffmi: ffmis[0]! }} target={{ sex, bodyFatPct: fats[1]!, ffmi: ffmis[1]! }} height={230} annotate />
              <p className="t-label">now + goal</p>
            </div>
            <div style={{ textAlign: 'center' }}>
              <BodyFigure current={{ sex, bodyFatPct: fats[1]!, ffmi: ffmis[0]! }} target={{ sex, bodyFatPct: fats[1]!, ffmi: ffmis[2]! }} height={230} />
              <p className="t-label">build</p>
            </div>
          </section>
        )),
      )}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<Page />);
