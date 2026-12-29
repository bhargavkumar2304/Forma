/** Finding a packaged food by its barcode, and typing in a packet that the food list does not know. */
import { Flashlight, FlashlightOff, Info, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as engine from '@/engine';
import type { MyProduct } from '@/engine';
import { isNative } from '@/native';
import { watchForBarcode } from '../barcode';
import { useCamera } from '../camera';
import { Button, Field, Note, NumberInput, TextInput, kit } from '../kit/kit';
import { buzz } from '../sound';
import s from './Scan.module.css';

const SIZE = { width: 1280, height: 720 };

export function Scanner({ onCode }: { onCode: (code: string) => void }) {
  const { video, status, light, setLight } = useCamera('environment', SIZE);
  const [typed, setTyped] = useState('');
  const [failed, setFailed] = useState(false);
  const report = useRef(onCode);
  report.current = onCode;
  useEffect(() => {
    if (status !== 'on' || !video.current) return;
    return watchForBarcode(
      video.current,
      (code) => {
        buzz();
        report.current(code);
      },
      () => setFailed(true),
    );
  }, [status, video]);

  const digits = typed.replace(/[\s-]/g, '');
  const cannot = status === 'blocked' || status === 'none' || failed;
  return (
    <>
      {cannot ? (
        <Note tone="warn" icon={TriangleAlert}>
          {status === 'blocked' ? `FORMA is not allowed to use the camera. Allow it in ${isNative ? 'your phone’s Settings, under Apps, FORMA, Permissions' : 'the browser’s site settings'}, or type the number below.` : 'The camera could not be used. Type the number below instead.'}
        </Note>
      ) : (
        <>
          <div className={s.view} data-testid="scanner">
            <video ref={video} muted playsInline aria-label="Camera picture" />
            {status === 'on' ? <div className={s.frame} /> : <div className={`t-small ${s.wait}`}>Starting the camera</div>}
          </div>
          <p className="t-small">Hold the bars inside the frame, about a hand’s width away. It reads by itself.</p>
          {light !== null && (
            <Button block icon={light ? FlashlightOff : Flashlight} onClick={() => setLight(!light)}>
              {light ? 'Light off' : 'Light on'}
            </Button>
          )}
        </>
      )}
      <Field label="Or type the number under the bars">
        <div className={s.typed}>
          <input className={kit.input} inputMode="numeric" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="8901058850680" aria-label="Barcode number" data-testid="barcode-input" />
          <Button onClick={() => report.current(digits)} disabled={!engine.isBarcode(digits)} data-testid="barcode-find">
            Find
          </Button>
        </div>
      </Field>
      {digits.length >= 8 && !engine.isBarcode(digits) && <p className="t-small">This number is not complete yet, or has a typing mistake.</p>}
    </>
  );
}

type Label = Record<'kcal' | 'proteinG' | 'carbsG' | 'fatG' | 'servingG', number | null>;
const ROWS = [
  ['kcal', 'Calories', 'kcal'],
  ['proteinG', 'Protein', 'g'],
  ['carbsG', 'Carbs', 'g'],
  ['fatG', 'Fat', 'g'],
] as const;

/** The label of a packet, per 100 g. `known` holds the numbers to correct, if there are any. */
export function PacketForm({ known, onSave }: { known: MyProduct | null; onSave: (product: MyProduct) => void }) {
  const [name, setName] = useState(known?.name ?? '');
  const [label, setLabel] = useState<Label>({ kcal: known?.kcal ?? null, proteinG: known?.proteinG ?? null, carbsG: known?.carbsG ?? null, fatG: known?.fatG ?? null, servingG: known?.servingG ?? null });
  const numbers = { kcal: label.kcal ?? 0, proteinG: label.proteinG ?? 0, carbsG: label.carbsG ?? 0, fatG: label.fatG ?? 0 };
  const { error, hint } = label.kcal === null ? {} : engine.checkLabel(numbers);
  return (
    <>
      <Note icon={Info}>{known ? 'Correct what differs from the packet. Your numbers are used from now on.' : 'This packet is not in the food list. Copy its label once, and FORMA will know it next time.'}</Note>
      <Field label="Name">
        <TextInput value={name} onChange={setName} placeholder="e.g. Milk biscuits" testId="packet-name" />
      </Field>
      <h3 className="t-label">Per 100 g, from the label</h3>
      <div className={kit.grid2}>
        {ROWS.map(([key, title, unit]) => (
          <Field key={key} label={title}>
            <NumberInput value={label[key]} onChange={(v) => setLabel({ ...label, [key]: v })} unit={unit} min={0} step={0.1} max={key === 'kcal' ? 5000 : 100} testId={`packet-${key}`} />
          </Field>
        ))}
      </div>
      <Field label="How much you usually eat">
        <NumberInput value={label.servingG} onChange={(v) => setLabel({ ...label, servingG: v })} unit="g" min={1} max={2000} placeholder="100" testId="packet-servingG" />
      </Field>
      {(error ?? hint) && (
        <Note tone={error ? 'danger' : 'warn'} icon={TriangleAlert}>
          {error ?? hint}
        </Note>
      )}
      <Button variant="primary" size="lg" block disabled={!name.trim() || label.kcal === null || error !== undefined} onClick={() => onSave({ name: name.trim(), ...numbers, servingG: label.servingG || 100 })} data-testid="save-packet">
        Save this packet
      </Button>
      <p className="t-small">Name and calories are needed. Anything left blank counts as zero.</p>
    </>
  );
}
