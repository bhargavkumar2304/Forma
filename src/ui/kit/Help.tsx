/** A small "?" next to a term that opens a plain explanation of it. Do not place one inside a clickable Panel. */
import { CircleHelp } from 'lucide-react';
import { useState } from 'react';
import { GLOSSARY, type Term } from '../glossary';
import { Button, IconButton, Sheet } from './kit';

export function Help({ term }: { term: Term }) {
  const [open, setOpen] = useState(false);
  const { title, body } = GLOSSARY[term];
  return (
    <>
      <IconButton icon={CircleHelp} size={18} label={`What does this mean: ${title}`} onClick={() => setOpen(true)} style={{ margin: '-12px 0' }} data-testid={`help-${term}`} />
      <Sheet open={open} onClose={() => setOpen(false)} eyebrow="In plain words" title={title} testId="sheet-help">
        {body.map((p) => (
          <p key={p} className="t-body">
            {p}
          </p>
        ))}
        <Button block size="lg" onClick={() => setOpen(false)}>
          Got it
        </Button>
      </Sheet>
    </>
  );
}
