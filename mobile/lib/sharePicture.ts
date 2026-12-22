import * as Sharing from 'expo-sharing';
import type { ComponentRef, RefObject } from 'react';
import { Platform } from 'react-native';
import type { View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

/**
 * Turns a view into a PNG and opens the phone's share menu, where the student picks the app and the chat.
 * It resolves when the menu closes; the phone does not say whether anything was sent, so callers must not claim it was.
 * The temporary PNG is left for the system to clear, because Android apps may still be reading it after the menu closes.
 */
export async function sharePicture(view: RefObject<ComponentRef<typeof View> | null>, title: string): Promise<void> {
  if (Platform.OS === 'web') { await sharePictureOnWeb(await captureRef(view, { format: 'png', result: 'data-uri' }), title); return; }
  if (!(await Sharing.isAvailableAsync())) throw new Error('unavailable');
  const uri = await captureRef(view, { format: 'png', result: 'tmpfile', fileName: 'unifyd-request' });
  await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: title });
}

/** Browsers that cannot share a file download it instead. */
async function sharePictureOnWeb(dataUrl: string, title: string) {
  const blob = await fetch(dataUrl).then((response) => response.blob());
  const file = new window.File([blob], 'unifyd-request.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title }); } catch (error) { if ((error as Error).name !== 'AbortError') throw error; }
    return;
  }
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = file.name;
  link.click();
}
