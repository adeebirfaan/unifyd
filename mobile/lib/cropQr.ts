import { scanFromURLAsync } from 'expo-camera';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';

import { largestQr, qrCropRect } from '@/lib/paymentQr';
import type { CropRect } from '@/lib/paymentQr';
import type { PickedQr } from '@/lib/paymentQrStorage';

const MAX_SIDE = 3000;
// A thin margin first, so bank text near the QR stays out. The wider one is for scanners that need more white around it.
const MARGINS = [0.06, 0.16];

/**
 * Deletes a temporary copy that the photo picker or the cropper left in the app's cache: a bank screenshot can show more
 * than the QR. A photo anywhere else is never touched.
 */
export function dropTempPicture(uri: string) {
  if (Platform.OS === 'web' || !/\/(Caches|cache)\//.test(uri)) return;
  try { const file = new File(uri); if (file.exists) file.delete(); } catch { /* The system clears the cache later. */ }
}

/** Renders to PNG, so the QR's edges are not compressed again. */
async function renderPng(uri: string, change: { crop?: CropRect; resize?: { width: number } | { height: number } }): Promise<PickedQr> {
  const context = ImageManipulator.manipulate(uri);
  if (change.crop) context.crop(change.crop);
  if (change.resize) context.resize(change.resize);
  const rendered = await context.renderAsync();
  try {
    const { uri: saved, width, height } = await rendered.saveAsync({ format: SaveFormat.PNG });
    return { uri: saved, width, height };
  } finally {
    rendered.release();
    context.release();
  }
}

/**
 * Finds the QR in a picked photo and cuts the photo down to it, on this phone (2026-12-22). Resolves null when no QR
 * could be found. The pixels are the photo's own: the QR is never redrawn. expo-camera is used only for its photo
 * scanner, so no camera permission is asked for.
 */
export async function cropToQr(picked: PickedQr): Promise<PickedQr | null> {
  let upright: PickedQr | null = null;
  try {
    // An upright copy first: the iPhone scanner ignores a photo's rotation tag.
    const resize = Math.max(picked.width, picked.height) <= MAX_SIDE ? undefined : picked.width > picked.height ? { width: MAX_SIDE } : { height: MAX_SIDE };
    upright = await renderPng(picked.uri, { resize });
    const found = largestQr(await scanFromURLAsync(upright.uri, ['qr']));
    if (!found) return null;
    // expo-camera 58 passes on iOS positions counted from the bottom. The other way round is tried too, in case an update
    // changes that, and a crop only counts when the same QR can still be read from it.
    const ios = Platform.OS === 'ios';
    for (const fromBottom of ios ? [true, false] : [false]) {
      for (const margin of MARGINS) {
        const crop = qrCropRect(found, upright, margin, fromBottom);
        if (!crop) continue;
        const cropped = await renderPng(upright.uri, { crop });
        const check = await scanFromURLAsync(cropped.uri, ['qr']).catch(() => []);
        if (check.some(({ data }) => data === found.data)) return cropped;
        dropTempPicture(cropped.uri);
      }
    }
    return null;
  } catch { return null; }
  finally { if (upright) dropTempPicture(upright.uri); }
}
