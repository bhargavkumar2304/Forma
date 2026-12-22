/**
 * Dev harness for the exercise demos. Open /dev/demo.html on the dev server.
 *   (default)                        animated gallery of every exercise
 *   ?sheet=1&frames=5&page=N         contact sheet, 10 exercises per page
 *   ?sheet=1&ids=a,b,c               contact sheet for specific ids
 *   ?id=push-up                      one large player
 */
import { createRoot } from 'react-dom/client';
import { EXERCISES } from '@/engine/exercises';
import { DemoFrame, ExerciseDemo } from '@/ui/demo/ExerciseDemo';
import '@/styles/base.css';

const query = new URLSearchParams(window.location.search);
const PER_PAGE = 10;

function Sheet() {
  const frames = Math.max(2, Number(query.get('frames') ?? 5));
  const page = Math.max(1, Number(query.get('page') ?? 1));
  const chosen = query.get('ids')?.split(',');
  const ids = chosen ?? EXERCISES.slice((page - 1) * PER_PAGE, page * PER_PAGE).map((e) => e.id);
  return (
    <main style={{ padding: 8 }}>
      {ids.map((id) => (
        <div key={id} style={{ display: 'grid', gridTemplateColumns: `130px repeat(${frames}, 1fr)`, alignItems: 'center', gap: 4, borderBottom: '1px solid var(--line)' }}>
          <p className="t-label" style={{ overflowWrap: 'anywhere' }}>
            {id}
          </p>
          {Array.from({ length: frames }, (_, i) => (
            // Half the loop covers a ping-pong move from one end to the other.
            <DemoFrame key={i} id={id} t={i / frames} size={136} />
          ))}
        </div>
      ))}
    </main>
  );
}

function Gallery() {
  return (
    <main style={{ padding: 16, display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))' }}>
      {EXERCISES.map((e) => (
        <a key={e.id} href={`?id=${e.id}`} style={{ border: '1px solid var(--line)', borderRadius: 'var(--r-md)', padding: 8, textDecoration: 'none' }}>
          <ExerciseDemo id={e.id} size={220} label={`${e.name} demonstration`} />
          <p className="t-label">{e.id}</p>
        </a>
      ))}
    </main>
  );
}

function Single({ id }: { id: string }) {
  return (
    <main style={{ padding: 16, display: 'grid', justifyItems: 'center', gap: 12 }}>
      <ExerciseDemo id={id} size={640} />
      <p className="t-label">{id}</p>
    </main>
  );
}

const single = query.get('id');
createRoot(document.getElementById('root')!).render(query.has('sheet') ? <Sheet /> : single ? <Single id={single} /> : <Gallery />);
