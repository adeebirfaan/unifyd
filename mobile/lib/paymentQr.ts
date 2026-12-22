// "My payment QR" (Split bills, 2026-12-22): one bank or DuitNow QR picture and a display name, kept on this phone only.
// Pure helpers (no React Native imports) so the unit tests can load them directly; storage is in paymentQrStorage.ts.
// The QR is shown exactly as the student's bank made it: the amount is never written into it, so the payer types it.

export const QR_NAME_MAX = 40;
/** Below this many pixels on the short side a QR is too coarse to scan reliably once it is shared again. */
export const QR_MIN_SIDE = 200;

/** `image`: a file name in the app's own folder on phones (the folder's path can change after an app update), or a data URL on the web. */
export type PaymentQrRecord = { name: string; image: string; width: number; height: number };
export type QrNameError = 'required' | 'tooLong';

export function validateQrName(name: string): QrNameError | null {
  const trimmed = name.trim();
  if (!trimmed) return 'required';
  return trimmed.length > QR_NAME_MAX ? 'tooLong' : null;
}

export const isQrLargeEnough = (size: { width: number; height: number }) => Math.min(size.width, size.height) >= QR_MIN_SIDE;

/** Below this many pixels a cropped QR still scans, but looks blurry in the request picture. */
export const QR_SHARP_SIDE = 360;

type Point = { x: number; y: number };
type Size = { width: number; height: number };
export type CropRect = { originX: number; originY: number; width: number; height: number };
/** Where a scanner says a QR is, in picture pixels. Corners can be missing, then the bounds are used. */
export type FoundQr = { data: string; cornerPoints?: Point[]; bounds?: { origin: Point; size: Size } };

function qrBox(found: FoundQr): { left: number; top: number; right: number; bottom: number } | null {
  const { cornerPoints: corners, bounds } = found;
  const points = corners && corners.length >= 4 ? corners
    : bounds ? [bounds.origin, { x: bounds.origin.x + bounds.size.width, y: bounds.origin.y + bounds.size.height }] : [];
  if (!points.length || points.some(({ x, y }) => !Number.isFinite(x) || !Number.isFinite(y))) return null;
  const xs = points.map(({ x }) => x); const ys = points.map(({ y }) => y);
  const box = { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
  return box.right > box.left && box.bottom > box.top ? box : null;
}

/** The biggest QR in the picture: a bank screenshot can also hold a small one for its app or website. */
export function largestQr(found: FoundQr[]): FoundQr | null {
  const area = (qr: FoundQr) => { const box = qrBox(qr); return box ? (box.right - box.left) * (box.bottom - box.top) : 0; };
  return found.filter((qr) => qr.data && area(qr) > 0).sort((a, b) => area(b) - area(a))[0] ?? null;
}

/**
 * A square around the QR with an even margin (a share of its side), cut off at the picture's edges.
 * `fromBottom`: the scanner counted y up from the bottom of the picture, as the iPhone's does.
 */
export function qrCropRect(found: FoundQr, picture: Size, margin: number, fromBottom: boolean): CropRect | null {
  const box = qrBox(found);
  if (!box) return null;
  const half = Math.max(box.right - box.left, box.bottom - box.top) * (0.5 + margin);
  const x = (box.left + box.right) / 2;
  const y = fromBottom ? picture.height - (box.top + box.bottom) / 2 : (box.top + box.bottom) / 2;
  const originX = Math.max(0, Math.round(x - half)); const originY = Math.max(0, Math.round(y - half));
  const side = Math.round(half * 2);
  const width = Math.min(side, picture.width - originX); const height = Math.min(side, picture.height - originY);
  return width > 0 && height > 0 ? { originX, originY, width, height } : null;
}

const isSide = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;

/** The saved QR, or null when nothing usable is saved. */
export function parsePaymentQr(raw: string | null): PaymentQrRecord | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object') return null;
    const { name, image, width, height } = value as Record<string, unknown>;
    if (typeof name !== 'string' || validateQrName(name) || typeof image !== 'string' || !image || !isSide(width) || !isSide(height)) return null;
    return { name: name.trim(), image, width, height };
  } catch { return null; }
}

/** The largest size with the picture's own proportions inside the box, so a QR is never stretched or cropped. */
export function fitInside(size: { width: number; height: number }, box: { width: number; height: number }) {
  const scale = Math.min(box.width / size.width, box.height / size.height);
  return { width: Math.round(size.width * scale), height: Math.round(size.height * scale) };
}

export function qrFileName(userId: string, stamp: number, uri: string): string {
  const extension = /\.(png|jpe?g|webp)$/i.exec(uri)?.[1].toLowerCase() ?? 'jpg';
  return `${userId}-${stamp}.${extension}`;
}
