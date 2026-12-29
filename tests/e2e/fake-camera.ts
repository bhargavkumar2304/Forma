import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
const flip = (bits: string): string => [...bits].map((b) => (b === '1' ? '0' : '1')).join('');

/** The 95 dark and light modules of an EAN-13 barcode. */
export function ean13(code: string): string {
  const d = [...code].map(Number);
  const left = d.slice(1, 7).map((n, i) => (PARITY[d[0]!]![i] === 'L' ? L[n]! : [...flip(L[n]!)].reverse().join('')));
  return `101${left.join('')}01010${d.slice(7).map((n) => flip(L[n]!)).join('')}101`;
}

/** Chrome options for a camera that films this barcode, a little noisy and on a grey background. */
export function filming(code: string): string[] {
  const [w, h] = [640, 480];
  const bars = ean13(code);
  const left = Math.round((w - bars.length * 4) / 2);
  const light = Buffer.alloc(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const inPaper = y > 130 && y < 350 && x > left - 45 && x < left + 95 * 4 + 45;
      const dark = y > 150 && y < 330 && bars[Math.floor((x - left) / 4)] === '1' && x >= left;
      light[y * w + x] = (dark ? 45 : inPaper ? 205 : 120) + ((x * 7 + y * 13) % 11);
    }
  }
  const frame = Buffer.concat([Buffer.from('FRAME\n'), light, Buffer.alloc((w * h) / 2, 128)]);
  const file = join(mkdtempSync(join(tmpdir(), 'forma-camera-')), 'camera.y4m');
  writeFileSync(file, Buffer.concat([Buffer.from(`YUV4MPEG2 W${w} H${h} F10:1 Ip A1:1 C420\n`), frame, frame]));
  return ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${file}`];
}
