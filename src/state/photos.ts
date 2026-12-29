/**
 * Progress photos. They are kept apart from the rest of the data on purpose: as picture files that only this app
 * can open, never in the gallery, in an exported backup or in the cloud backup.
 */
import { create } from 'zustand';
import type { IsoDate } from '@/engine';
import { deleteNativePhoto, isNative, listNativePhotos, nativePhotoUrl, writeNativePhoto } from '../native';
import { clearValue, loadValue, saveValue } from './persist';
import { useApp } from './store';

export const POSES = ['front', 'side', 'back'] as const;
export type Pose = (typeof POSES)[number];
export interface Photo {
  id: string;
  date: IsoDate;
  pose: Pose;
  /** What the trend said that day, to show under the picture. */
  weightKg?: number;
}
interface PhotosState {
  ready: boolean;
  /** Oldest first. */
  photos: Photo[];
}

const LIST = 'photos';
const picture = (id: string): string => `photo-${id}`;
export const usePhotos = create<PhotosState>(() => ({ ready: false, photos: [] }));
/** Addresses of pictures already opened, and in a demo the only place they exist. */
const urls = new Map<string, string>();
const byDate = (a: Photo, b: Photo): number => a.date.localeCompare(b.date) || a.id.localeCompare(b.id);
/** Demo and test sessions keep nothing on the device. */
const kept = (): boolean => !useApp.getState().volatile;

let loading: Promise<void> | null = null;
export function loadPhotos(): Promise<void> {
  loading ??= (async () => {
    let photos: Photo[] = [];
    if (kept()) {
      const saved = await loadValue<Photo[]>(LIST);
      if (Array.isArray(saved)) photos = saved.filter((p) => typeof p?.id === 'string' && typeof p.date === 'string' && POSES.includes(p.pose));
      // After a move to a new phone the list can arrive without its pictures.
      const files = photos.length > 0 ? await listNativePhotos() : null;
      if (files) photos = photos.filter((p) => files.has(p.id));
    }
    usePhotos.setState({ ready: true, photos: photos.sort(byDate) });
  })();
  return loading;
}

const base64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error ?? new Error('unreadable'));
    reader.readAsDataURL(blob);
  });

/** False when the picture could not be saved, for example because the device is full. */
export async function addPhoto(blob: Blob, photo: Omit<Photo, 'id'>): Promise<boolean> {
  await loadPhotos();
  const id = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
  if (kept()) {
    const ok = isNative ? await writeNativePhoto(id, await base64(blob)) : await saveValue(picture(id), blob, true);
    if (!ok) return false;
  }
  urls.set(id, URL.createObjectURL(blob));
  const photos = [...usePhotos.getState().photos, { ...photo, id }].sort(byDate);
  usePhotos.setState({ photos });
  if (kept()) await saveValue(LIST, photos);
  return true;
}

const forget = (id: string): void => {
  const url = urls.get(id);
  if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
  urls.delete(id);
};

export async function deletePhoto(id: string): Promise<void> {
  const photos = usePhotos.getState().photos.filter((p) => p.id !== id);
  usePhotos.setState({ photos });
  forget(id);
  if (!kept()) return;
  if (isNative) await deleteNativePhoto(id);
  else await clearValue(picture(id));
  await saveValue(LIST, photos);
}

/** Part of "Erase everything". */
export async function deleteAllPhotos(): Promise<void> {
  await loadPhotos();
  for (const { id } of [...usePhotos.getState().photos]) await deletePhoto(id);
  if (kept()) await clearValue(LIST);
}

/** An address for `<img src>`, or null when the picture is gone. */
export async function photoUrl(id: string): Promise<string | null> {
  const open = urls.get(id);
  if (open) return open;
  if (isNative) {
    const url = await nativePhotoUrl(id);
    if (url) urls.set(id, url);
    return url;
  }
  const blob = await loadValue<Blob>(picture(id));
  if (!(blob instanceof Blob)) return null;
  // Asked for twice at once: keep the first address.
  const url = urls.get(id) ?? URL.createObjectURL(blob);
  urls.set(id, url);
  return url;
}
