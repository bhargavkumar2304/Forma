/** The camera inside a page, for scanning packets and taking progress photos. Pictures never leave the device. */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

/** `blocked`: the person or the phone said no. `none`: no camera, or another app is using it. */
export type CameraStatus = 'starting' | 'on' | 'blocked' | 'none';

export interface Camera {
  video: RefObject<HTMLVideoElement | null>;
  status: CameraStatus;
  /** Whether the light is on, or null when this camera has none. */
  light: boolean | null;
  setLight: (on: boolean) => void;
}

/** Runs while the component is on screen, and lets go of the camera whenever the app is in the background. */
export function useCamera(facing: 'user' | 'environment', size: { width: number; height: number }): Camera {
  const video = useRef<HTMLVideoElement>(null);
  const track = useRef<MediaStreamTrack | null>(null);
  const [status, setStatus] = useState<CameraStatus>('starting');
  const [light, setLightState] = useState<boolean | null>(null);
  const { width, height } = size;

  useEffect(() => {
    let live = true;
    let busy = false;
    const stop = (): void => {
      track.current?.stop();
      track.current = null;
    };
    const start = async (): Promise<void> => {
      if (busy || track.current) return;
      busy = true;
      setStatus('starting');
      try {
        if (!navigator.mediaDevices) throw new Error('no camera');
        const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: facing, width: { ideal: width }, height: { ideal: height } } });
        const [got] = stream.getVideoTracks();
        if (!live || !got || document.visibilityState === 'hidden') {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        track.current = got;
        got.onended = () => live && setStatus('none');
        const el = video.current;
        if (el) {
          el.srcObject = stream;
          await el.play().catch(() => undefined);
        }
        if (!live) return;
        // `torch` is missing from the DOM types.
        setLightState((got.getCapabilities?.() as { torch?: boolean } | undefined)?.torch ? false : null);
        setStatus('on');
      } catch (error) {
        if (live) setStatus((error as { name?: string }).name === 'NotAllowedError' ? 'blocked' : 'none');
      } finally {
        busy = false;
      }
    };
    const visibility = (): void => {
      if (document.visibilityState === 'hidden') stop();
      else void start();
    };
    void start();
    document.addEventListener('visibilitychange', visibility);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', visibility);
      stop();
    };
  }, [facing, width, height]);

  const setLight = useCallback((on: boolean): void => {
    track.current?.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }).then(
      () => setLightState(on),
      () => setLightState(null),
    );
  }, []);
  return { video, status, light, setLight };
}
