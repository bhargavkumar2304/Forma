/** Dev harness: shows the design tokens and type roles. Open /dev/tokens.html on the dev server. */
import { createRoot } from 'react-dom/client';
import '@/styles/base.css';

const SWATCHES = ['bg', 'bg-2', 'surface', 'surface-2', 'surface-3', 'line', 'line-2', 'ink-faint', 'ink-dim', 'ink', 'ink-hi', 'bone', 'volt', 'cyan', 'orange', 'rose', 'violet', 'amber', 'teal', 'green', 'red'];

function Tokens() {
  return (
    <main style={{ padding: 20, display: 'grid', gap: 24, maxWidth: 520, margin: '0 auto' }}>
      <header>
        <p className="t-label">Design tokens · technical atelier</p>
        <h1 className="t-display" style={{ fontSize: 'var(--fs-4xl)', marginTop: 6 }}>
          Forma
        </h1>
        <p className="t-body" style={{ marginTop: 8 }}>
          The plan to your goal body. Carbon surfaces, hairline rules, one volt signal.
        </p>
      </header>
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6 }}>
        {SWATCHES.map((s) => (
          <div key={s}>
            <div style={{ height: 40, borderRadius: 8, background: `var(--${s})`, border: '1px solid var(--line)' }} />
            <p className="t-label" style={{ fontSize: 8, marginTop: 4 }}>
              {s}
            </p>
          </div>
        ))}
      </section>
      <section style={{ display: 'grid', gap: 10 }}>
        <p className="t-h1">Heading one — Upper A</p>
        <p className="t-h2">Heading two — This week</p>
        <p className="t-h3">Heading three — Incline dumbbell press</p>
        <p className="t-body">Body — Last time 3 × 10 at 20 kg. Go 22 kg today and aim for eight or more.</p>
        <p className="t-small">Small — Estimated from your weigh-ins over the last 14 days.</p>
        <p className="t-label">Label — waist · 81.0 cm</p>
        <div style={{ display: 'flex', gap: 24, alignItems: 'baseline' }}>
          <span className="t-num" style={{ fontSize: 'var(--fs-4xl)' }}>
            2,340
          </span>
          <span className="t-num" style={{ fontSize: 'var(--fs-3xl)', color: 'var(--volt)' }}>
            −0.6%
          </span>
          <span className="t-mono" style={{ color: 'var(--ink-dim)' }}>
            kcal · wk
          </span>
        </div>
      </section>
      <section style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button style={{ background: 'var(--volt)', color: 'var(--volt-ink)', fontWeight: 700, padding: '12px 20px', borderRadius: 12 }}>Start session</button>
        <button style={{ border: '1px solid var(--line-2)', color: 'var(--ink-hi)', fontWeight: 600, padding: '12px 20px', borderRadius: 12 }}>Swap exercise</button>
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<Tokens />);
