/** Reads product barcodes from camera pictures. The decoder ships with the app and loads the first time it is needed. */
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';
import { isBarcode } from '@/engine';

type Reader = (picture: ImageData) => Promise<string | null>;
let loading: Promise<Reader> | null = null;

async function load(): Promise<Reader> {
  const { prepareZXingModule, readBarcodes } = await import('zxing-wasm/reader');
  // Without this the library would fetch its decoder from the internet.
  await prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) }, fireImmediately: true });
  return async (picture) => {
    const found = await readBarcodes(picture, { formats: ['EAN13', 'EAN8', 'UPCA'], tryHarder: true, tryInvert: false, maxNumberOfSymbols: 1 });
    return found.map((r) => r.text).find(isBarcode) ?? null;
  };
}

export function barcodeReader(): Promise<Reader> {
  loading ??= load();
  loading.catch(() => (loading = null));
  return loading;
}

/** Wide enough for the thin bars, small enough to read several times a second. */
const MAX_WIDTH = 1280;

/** Watches a playing video until the same code is read twice, which rules out a misread. Returns a stop function. */
export function watchForBarcode(video: HTMLVideoElement, onCode: (code: string) => void, onFail: () => void): () => void {
  let live = true;
  let last = '';
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const run = async (): Promise<void> => {
    const read = await barcodeReader();
    while (live) {
      if (ctx && video.readyState >= 2 && video.videoWidth > 0) {
        // The band across the middle that the frame on screen shows.
        const height = Math.round(video.videoHeight * 0.6);
        const scale = Math.min(1, MAX_WIDTH / video.videoWidth);
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(height * scale);
        ctx.drawImage(video, 0, (video.videoHeight - height) / 2, video.videoWidth, height, 0, 0, canvas.width, canvas.height);
        const code = await read(ctx.getImageData(0, 0, canvas.width, canvas.height));
        if (!live) return;
        if (code && code === last) {
          onCode(code);
          return;
        }
        if (code) last = code;
      }
      await new Promise((next) => setTimeout(next, 100));
    }
  };
  run().catch(() => live && onFail());
  return () => {
    live = false;
  };
}
