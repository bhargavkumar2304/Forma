/** Taking a progress photo: a timer, and the last photo as an outline so that every picture is taken the same way. */
import { ImagePlus, SwitchCamera, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import * as engine from '@/engine';
import type { IsoDate } from '@/engine';
import { isNative } from '@/native';
import { POSES, addPhoto, photoUrl, usePhotos, type Pose } from '@/state/photos';
import { useData } from '@/state/selectors';
import { toast } from '@/state/store';
import { useCamera } from '../camera';
import { Button, Field, Note, Segmented, Sheet, cx, kit } from '../kit/kit';
import { beep, keepAwake, primeAudio } from '../sound';
import s from './Photos.module.css';

export const POSE_NAME: Record<Pose, string> = { front: 'Front', side: 'Side', back: 'Back' };
const POSE_OPTIONS = POSES.map((value) => ({ value, label: POSE_NAME[value] }));
const SIZE = { width: 1440, height: 1080 };
/** Upright, three by four, at most this high. */
const RATIO = 3 / 4;
const MAX_HEIGHT = 1600;

/** Draws the middle of a picture upright and saves it as a new JPEG, which also drops the place and time stored in it. */
function toJpeg(source: CanvasImageSource, width: number, height: number): Promise<Blob | null> {
  const w = Math.min(width, height * RATIO);
  const h = w / RATIO;
  const canvas = document.createElement('canvas');
  canvas.height = Math.round(Math.min(MAX_HEIGHT, h));
  canvas.width = Math.round(canvas.height * RATIO);
  canvas.getContext('2d')?.drawImage(source, (width - w) / 2, (height - h) / 2, w, h, 0, 0, canvas.width, canvas.height);
  return new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.86));
}

function Viewfinder({ pose, onPicture }: { pose: Pose; onPicture: (blob: Blob) => void }) {
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const { video, status } = useCamera(facing, SIZE);
  const [timer, setTimer] = useState<0 | 3 | 10>(10);
  const [left, setLeft] = useState<number | null>(null);
  const [outline, setOutline] = useState<string | null>(null);
  const [showOutline, setShowOutline] = useState(true);
  const photos = usePhotos((x) => x.photos);
  const last = photos.filter((p) => p.pose === pose).at(-1)?.id;
  const report = useRef(onPicture);
  report.current = onPicture;

  useEffect(() => {
    let live = true;
    setOutline(null);
    if (last) void photoUrl(last).then((url) => live && setOutline(url));
    return () => {
      live = false;
    };
  }, [last]);
  useEffect(() => keepAwake(), []);
  useEffect(() => {
    if (left === null) return;
    if (status !== 'on') {
      setLeft(null);
      return;
    }
    if (left > 0) {
      beep('tick');
      const next = setTimeout(() => setLeft(left - 1), 1000);
      return () => clearTimeout(next);
    }
    setLeft(null);
    const el = video.current;
    if (!el?.videoWidth) return;
    beep('done');
    void toJpeg(el, el.videoWidth, el.videoHeight).then((blob) => (blob ? report.current(blob) : toast('The picture could not be taken')));
  }, [left, status, video]);

  if (status === 'blocked' || status === 'none')
    return (
      <Note tone="warn" icon={TriangleAlert}>
        {status === 'blocked' ? `FORMA is not allowed to use the camera. Allow it in ${isNative ? 'your phone’s Settings, under Apps, FORMA, Permissions' : 'the browser’s site settings'}, or choose a picture you already have.` : 'The camera could not be used. You can choose a picture you already have.'}
      </Note>
    );
  return (
    <>
      <div className={s.finder}>
        <div className={cx(s.picture, facing === 'user' && s.mirror)}>
          <video ref={video} muted playsInline aria-label="Camera picture" />
          {outline && showOutline && <img src={outline} alt="" className={s.outline} />}
        </div>
        {left !== null && left > 0 && (
          <div className={cx('t-num', s.count)} role="timer" aria-live="assertive">
            {left}
          </div>
        )}
      </div>
      <div className={kit.stack}>
        <Segmented<0 | 3 | 10> label="Timer" value={timer} onChange={setTimer} options={[{ value: 0, label: 'No timer' }, { value: 3, label: '3 s' }, { value: 10, label: '10 s' }]} />
        <div className={kit.grid2}>
          <Button icon={SwitchCamera} onClick={() => setFacing(facing === 'user' ? 'environment' : 'user')} disabled={left !== null}>
            {facing === 'user' ? 'Back camera' : 'Front camera'}
          </Button>
          <Button onClick={() => setShowOutline(!showOutline)} disabled={!outline} aria-pressed={showOutline}>
            {showOutline ? 'Hide last photo' : 'Show last photo'}
          </Button>
        </div>
        <Button
          variant="primary"
          size="lg"
          block
          disabled={status !== 'on'}
          onClick={() => {
            primeAudio();
            setLeft(left === null ? timer : null);
          }}
          data-testid="shutter"
        >
          {left !== null ? 'Stop' : status === 'on' ? 'Take photo' : 'Starting the camera'}
        </Button>
      </div>
    </>
  );
}

export function AddPhotoSheet({ pose: firstPose, today, onClose }: { pose: Pose; today: IsoDate; onClose: () => void }) {
  const { body } = useData();
  const [pose, setPose] = useState(firstPose);
  const [date, setDate] = useState(today);
  const [taken, setTaken] = useState<{ blob: Blob; url: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => () => void (taken && URL.revokeObjectURL(taken.url)), [taken]);
  const use = (blob: Blob): void => setTaken({ blob, url: URL.createObjectURL(blob) });

  const choose = async (e: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const input = e.target;
    const chosen = input.files?.[0];
    input.value = '';
    if (!chosen) return;
    try {
      const picture = await createImageBitmap(chosen, { imageOrientation: 'from-image' });
      const blob = await toJpeg(picture, picture.width, picture.height);
      picture.close();
      if (!blob) throw new Error('empty');
      use(blob);
    } catch {
      toast('This file could not be read as a picture');
    }
  };
  const save = async (): Promise<void> => {
    if (!taken || saving) return;
    setSaving(true);
    const near = engine.weightTrend(body).filter((p) => p.date <= date && p.date >= engine.addDays(date, -10)).at(-1);
    const ok = await addPhoto(taken.blob, { date, pose, ...(near ? { weightKg: engine.round(near.trendKg, 1) } : {}) });
    setSaving(false);
    toast(ok ? 'Photo saved on this device only' : 'The photo could not be saved. Is the device full?');
    if (ok) onClose();
  };

  return (
    <Sheet open onClose={onClose} eyebrow="Progress photos" title={taken ? 'Keep this one?' : 'New photo'} testId="sheet-photo">
      <Segmented<Pose> label="Pose" value={pose} onChange={setPose} options={POSE_OPTIONS} />
      {taken ? (
        <>
          <div className={s.finder}>
            <img src={taken.url} alt="The new photo" className={s.fill} />
          </div>
          <Field label="Taken on">
            <input className={kit.input} type="date" value={date} max={today} required onChange={(e) => engine.isIsoDate(e.target.value) && e.target.value <= today && setDate(e.target.value)} data-testid="photo-date" />
          </Field>
          <Button variant="primary" size="lg" block onClick={() => void save()} disabled={saving} data-testid="save-photo">
            Save photo
          </Button>
          <Button block variant="quiet" onClick={() => setTaken(null)}>
            Take another
          </Button>
        </>
      ) : (
        <>
          <Viewfinder pose={pose} onPicture={use} />
          <Button block icon={ImagePlus} onClick={() => file.current?.click()}>
            Choose a picture instead
          </Button>
          <input ref={file} type="file" accept="image/*" hidden aria-label="Picture file" onChange={(e) => void choose(e)} data-testid="photo-file" />
        </>
      )}
    </Sheet>
  );
}
