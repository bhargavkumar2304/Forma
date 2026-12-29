/** Progress photos: compare two of them, look back, and delete. */
import { Camera, Info, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import * as engine from '@/engine';
import { deletePhoto, loadPhotos, photoUrl, usePhotos, type Photo, type Pose } from '@/state/photos';
import { useToday, useUnits } from '@/state/selectors';
import { toast } from '@/state/store';
import { Button, Empty, Note, Panel, Screen, SectionTitle, Segmented, Sheet } from '../kit/kit';
import { AddPhotoSheet, POSE_NAME } from './PhotoCamera';
import s from './Photos.module.css';

function Picture({ photo, alt }: { photo: Photo; alt: string }) {
  const [url, setUrl] = useState<string | null | undefined>();
  useEffect(() => {
    let live = true;
    setUrl(undefined);
    void photoUrl(photo.id).then((u) => live && setUrl(u));
    return () => {
      live = false;
    };
  }, [photo.id]);
  if (url === undefined) return null;
  return url ? <img src={url} alt={alt} className={s.fill} draggable={false} /> : <span className={`t-small ${s.missing}`}>Not found</span>;
}

function Compare({ before, after }: { before: Photo; after: Photo }) {
  const units = useUnits();
  const [cut, setCut] = useState(50);
  const days = engine.diffDays(before.date, after.date);
  const change = before.weightKg !== undefined && after.weightKg !== undefined ? engine.round(engine.weightValue(after.weightKg, units, 2) - engine.weightValue(before.weightKg, units, 2), 1) : null;
  const side = (title: string, p: Photo) => (
    <div>
      <span className="t-label">{title}</span>
      <p className="t-body">{engine.formatDay(p.date)}</p>
      {p.weightKg !== undefined && <p className="t-small">{engine.formatWeight(p.weightKg, units)}</p>}
    </div>
  );
  return (
    <Panel testId="compare">
      <div className={s.compare}>
        <div className={s.half}>
          <Picture photo={before} alt={`Before, ${engine.formatDayLong(before.date)}`} />
        </div>
        <div className={s.half} style={{ clipPath: `inset(0 0 0 ${cut}%)` }}>
          <Picture photo={after} alt={`After, ${engine.formatDayLong(after.date)}`} />
        </div>
        <div className={s.line} style={{ left: `${cut}%` }} />
      </div>
      <input className={s.slider} type="range" min={0} max={100} value={cut} onChange={(e) => setCut(Number(e.target.value))} aria-label="Slide between before and after" data-testid="compare-slider" />
      <div className={s.sides}>
        {side('Before', before)}
        {side('After', after)}
      </div>
      <p className={`t-small ${s.apart}`}>
        {days === 0 ? 'Taken on the same day' : `${days} day${days === 1 ? '' : 's'} apart`}
        {change !== null && `, ${change > 0 ? '+' : ''}${change} ${engine.weightUnit(units)}`}. Light and time of day change a picture more than a week of training does.
      </p>
    </Panel>
  );
}

export function Photos() {
  const today = useToday();
  const units = useUnits();
  const { photos, ready } = usePhotos();
  const [pose, setPose] = useState<Pose>('front');
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<Photo | null>(null);
  const [sure, setSure] = useState(false);
  const [picked, setPicked] = useState<{ before?: string; after?: string }>({});
  useEffect(() => {
    window.scrollTo(0, 0);
    void loadPhotos();
  }, []);
  const closeAdd = useCallback(() => setAdding(false), []);
  const close = useCallback(() => {
    setOpen(null);
    setSure(false);
  }, []);

  const shown = photos.filter((p) => p.pose === pose);
  const before = shown.find((p) => p.id === picked.before) ?? shown[0];
  const after = shown.find((p) => p.id === picked.after) ?? shown.at(-1);
  const place = (slot: 'before' | 'after'): void => {
    if (open) setPicked({ ...picked, [slot]: open.id });
    close();
    window.scrollTo(0, 0);
  };

  return (
    <Screen testId="screen-photos" eyebrow="Progress" title="Photos" onBack>
      <Segmented<Pose> label="Pose" value={pose} onChange={setPose} options={(['front', 'side', 'back'] as const).map((value) => ({ value, label: POSE_NAME[value] }))} />
      {ready && before && after && before.id !== after.id && <Compare key={`${before.id}-${after.id}`} before={before} after={after} />}
      {ready && shown.length < 2 && (
        <Panel>
          <Empty title={shown.length === 0 ? 'No photos yet' : 'One more to compare'}>{shown.length === 0 ? 'Take one today and one every two to four weeks. Same place, same light, same time of day.' : 'Take the next one in two to four weeks. FORMA shows this one as an outline, so you can stand the same way.'}</Empty>
        </Panel>
      )}
      <Button variant="primary" size="lg" block icon={Camera} onClick={() => setAdding(true)} disabled={!ready} data-testid="add-photo">
        Add a photo
      </Button>
      {shown.length > 0 && (
        <>
          <SectionTitle>All {POSE_NAME[pose].toLowerCase()} photos</SectionTitle>
          <div className={s.grid}>
            {[...shown].reverse().map((p) => (
              <button key={p.id} type="button" className={s.thumb} onClick={() => setOpen(p)} data-testid="photo-thumb">
                <span className={s.thumbPicture}>
                  <Picture photo={p} alt={`${POSE_NAME[p.pose]}, ${engine.formatDayLong(p.date)}`} />
                </span>
                <span className="t-small">{engine.formatDay(p.date)}</span>
              </button>
            ))}
          </div>
        </>
      )}
      <Note icon={Info}>Photos stay on this device. They are not in your gallery, not in an exported backup and not in the phone’s cloud backup, so they are gone if you remove the app.</Note>

      {adding && <AddPhotoSheet pose={pose} today={today} onClose={closeAdd} />}
      <Sheet open={open !== null} onClose={close} eyebrow={open ? POSE_NAME[open.pose] : ''} title={open ? engine.formatDayLong(open.date) : ''} testId="sheet-photo-view">
        {open && (
          <>
            <div className={s.finder}>
              <Picture photo={open} alt={`${POSE_NAME[open.pose]}, ${engine.formatDayLong(open.date)}`} />
            </div>
            {open.weightKg !== undefined && <p className="t-small">Weight then: about {engine.formatWeight(open.weightKg, units)}</p>}
            {shown.length > 1 && (
              <div className={s.sides}>
                <Button onClick={() => place('before')}>Use as before</Button>
                <Button onClick={() => place('after')}>Use as after</Button>
              </div>
            )}
            <Button
              block
              variant="danger"
              icon={Trash2}
              onClick={() => {
                if (!sure) return setSure(true);
                void deletePhoto(open.id).then(() => toast('Photo deleted'));
                close();
              }}
              data-testid="delete-photo"
            >
              {sure ? 'Tap again to delete for good' : 'Delete photo'}
            </Button>
          </>
        )}
      </Sheet>
    </Screen>
  );
}
