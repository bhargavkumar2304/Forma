import { beforeEach, describe, expect, it, vi } from 'vitest';

const disk = vi.hoisted(() => ({ files: new Map<string, string>(), full: false }));
vi.mock('@capacitor/core', async (original) => {
  const core = await original<typeof import('@capacitor/core')>();
  return { ...core, Capacitor: { ...core.Capacitor, isNativePlatform: () => true, getPlatform: () => 'android', convertFileSrc: (uri: string) => uri.replace('file://', 'https://localhost/_capacitor_file_') } };
});
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Data: 'DATA', Cache: 'CACHE', LibraryNoCloud: 'LIBRARY_NO_CLOUD' },
  Encoding: { UTF8: 'utf8' },
  Filesystem: {
    writeFile: async ({ path, data }: { path: string; data: string }) => {
      if (disk.full) throw new Error('full');
      disk.files.set(path, data);
    },
    rename: async ({ from, to }: { from: string; to: string }) => void (disk.files.set(to, disk.files.get(from)!), disk.files.delete(from)),
    readFile: async ({ path }: { path: string }) => {
      if (!disk.files.has(path)) throw new Error('missing');
      return { data: disk.files.get(path) };
    },
    deleteFile: async ({ path }: { path: string }) => void disk.files.delete(path),
    readdir: async () => ({ files: [...disk.files.keys()].filter((f) => f.startsWith('photos/')).map((f) => ({ name: f.slice(7) })) }),
    getUri: async ({ path }: { path: string }) => ({ uri: `file:///data/${path}` }),
  },
}));
vi.stubGlobal(
  'FileReader',
  class {
    result = '';
    onload = (): void => undefined;
    readAsDataURL(blob: Blob): void {
      void blob.arrayBuffer().then((b) => {
        this.result = `data:image/jpeg;base64,${Buffer.from(b).toString('base64')}`;
        this.onload();
      });
    }
  },
);
const fresh = async () => {
  vi.resetModules();
  return import('./photos');
};
const jpeg = new Blob(['picture'], { type: 'image/jpeg' });
const pictures = (): string[] => [...disk.files.keys()].filter((f) => f.startsWith('photos/'));

describe('progress photos on the phone', () => {
  beforeEach(() => (disk.files.clear(), (disk.full = false)));
  it('are files of their own, and are there after a restart, oldest first', async () => {
    let m = await fresh();
    expect(await m.addPhoto(jpeg, { date: '2026-11-23', pose: 'front', weightKg: 60 })).toBe(true);
    expect(await m.addPhoto(jpeg, { date: '2026-11-02', pose: 'side' })).toBe(true);
    expect(Buffer.from(disk.files.get(pictures()[0]!)!, 'base64').toString()).toBe('picture');
    m = await fresh();
    await m.loadPhotos();
    const { photos } = m.usePhotos.getState();
    expect(photos.map((p) => p.date)).toEqual(['2026-11-02', '2026-11-23']);
    expect(await m.photoUrl(photos[1]!.id)).toBe(`https://localhost/_capacitor_file_/data/photos/${photos[1]!.id}.jpg`);
  });
  it('are not listed when the picture could not be saved, or is gone', async () => {
    let m = await fresh();
    disk.full = true;
    expect(await m.addPhoto(jpeg, { date: '2026-11-23', pose: 'front' })).toBe(false);
    disk.full = false;
    expect(m.usePhotos.getState().photos).toEqual([]);
    await m.addPhoto(jpeg, { date: '2026-11-23', pose: 'front' });
    disk.files.delete(pictures()[0]!);
    m = await fresh();
    await m.loadPhotos();
    expect(m.usePhotos.getState().photos).toEqual([]);
  });
  it('leave nothing behind when deleted', async () => {
    const m = await fresh();
    await m.addPhoto(jpeg, { date: '2026-11-22', pose: 'front' });
    await m.addPhoto(jpeg, { date: '2026-11-23', pose: 'front' });
    await m.deletePhoto(m.usePhotos.getState().photos[0]!.id);
    expect(pictures()).toHaveLength(1);
    await m.deleteAllPhotos();
    expect([...disk.files.keys()]).toEqual([]);
  });
});
