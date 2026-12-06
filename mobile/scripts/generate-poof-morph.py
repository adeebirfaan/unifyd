"""Traces the outlines for the welcome tour's logo-to-Poof morph (2026-12-06).

Reads the alpha edge of the Unifyd logo mark and of Poof (outer silhouette only; the artwork itself is never redrawn:
the app fades the real poof.png in over the silhouette), adds a round middle blob, and writes matching point lists to
components/welcome/poofMorphShapes.ts. Run from mobile/: python scripts/generate-poof-morph.py
"""
import math
from collections import deque

import numpy as np
from PIL import Image

N = 180            # points per outline
VIEW_W, VIEW_H = 280, 260
LOGO_BOX = (96, 92, None)      # drawn size, centred in the view
POOF_BOX = (190, 152, 70)      # drawn size, top offset (matches styles.meetPoof / meetPoofArt)


def load_mask(path):
    image = Image.open(path).convert('RGBA')
    pixels = np.array(image).astype(int)
    alpha = pixels[:, :, 3]
    # Poof's ground shadow is an opaque pale grey; leave its pale pixels out of the silhouette.
    shadow = pixels[:, :, :3].min(axis=2) > 170  # pale blue-grey (about 200, 215, 250); the body is saturated cyan
    return (alpha > 110) & ~shadow, image


def components(mask):
    h, w = mask.shape
    labels = np.zeros((h, w), dtype=np.int32)
    sizes = {}
    current = 0
    for y in range(h):
        for x in range(w):
            if mask[y, x] and not labels[y, x]:
                current += 1
                queue = deque([(y, x)]); labels[y, x] = current; count = 0
                while queue:
                    cy, cx = queue.popleft(); count += 1
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not labels[ny, nx]:
                            labels[ny, nx] = current; queue.append((ny, nx))
                sizes[current] = count
    return labels, sizes


def fill_holes(mask):
    h, w = mask.shape
    outside = np.zeros((h + 2, w + 2), dtype=bool)
    padded = np.pad(mask, 1)
    queue = deque([(0, 0)]); outside[0, 0] = True
    while queue:
        y, x = queue.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h + 2 and 0 <= nx < w + 2 and not outside[ny, nx] and not padded[ny, nx]:
                outside[ny, nx] = True; queue.append((ny, nx))
    return ~outside[1:-1, 1:-1]


def trace(mask):
    """Moore-neighbour boundary trace of a filled, single-component mask (clockwise in image coordinates)."""
    h, w = mask.shape
    ys, xs = np.nonzero(mask)
    start = (ys.min(), xs[ys == ys.min()].min())
    dirs = [(-1, 0), (-1, 1), (0, 1), (1, 1), (1, 0), (1, -1), (0, -1), (-1, -1)]
    inside = lambda p: 0 <= p[0] < h and 0 <= p[1] < w and mask[p]
    boundary = [start]
    current, back = start, 6  # came from the west
    for _ in range(200000):
        found = False
        for i in range(8):
            d = (back + 1 + i) % 8
            nxt = (current[0] + dirs[d][0], current[1] + dirs[d][1])
            if inside(nxt):
                back = (d + 4) % 8
                current = nxt; found = True
                break
        if not found or (current == start and len(boundary) > 2):
            break
        boundary.append(current)
    return np.array([(x, y) for y, x in boundary], dtype=float)


def smooth(points, window=7):
    n = len(points)
    out = np.zeros_like(points)
    for i in range(n):
        idx = [(i + k) % n for k in range(-(window // 2), window // 2 + 1)]
        out[i] = points[idx].mean(axis=0)
    return out


def resample(points, n=N):
    closed = np.vstack([points, points[:1]])
    seg = np.linalg.norm(np.diff(closed, axis=0), axis=1)
    cum = np.concatenate([[0], np.cumsum(seg)])
    targets = np.linspace(0, cum[-1], n, endpoint=False)
    out = []
    for t in targets:
        i = np.searchsorted(cum, t, side='right') - 1
        f = (t - cum[i]) / seg[i] if seg[i] else 0
        out.append(closed[i] + f * (closed[i + 1] - closed[i]))
    return np.array(out)


def signed_area(points):
    x, y = points[:, 0], points[:, 1]
    return 0.5 * np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y)


def place(points, image_size, box):
    """Maps image pixels to the scene view, as resizeMode="contain" draws the image in its box."""
    iw, ih = image_size
    bw, bh, top = box
    scale = min(bw / iw, bh / ih)
    left = (VIEW_W - bw) / 2 + (bw - iw * scale) / 2
    top = ((VIEW_H - bh) / 2 if top is None else top) + (bh - ih * scale) / 2
    return points * scale + np.array([left, top]), scale, left, top


def outline(path, box):
    mask, image = load_mask(path)
    labels, sizes = components(mask)
    biggest = max(sizes, key=sizes.get)
    body = fill_holes(labels == biggest)
    points = resample(smooth(trace(body)))
    if signed_area(points) < 0: points = points[::-1]
    placed, scale, left, top = place(points, image.size, box)
    others = [(label, size) for label, size in sizes.items() if label != biggest and size > 40]
    return placed, labels, others, scale, left, top, image


logo, logo_labels, logo_parts, lscale, lleft, ltop, _ = outline('assets/brand/unifyd-logo-mark.png', LOGO_BOX)
poof, poof_labels, poof_parts, pscale, pleft, ptop, poof_image = outline('assets/mascots/poof/poof.png', POOF_BOX)


def part_circle(labels, label, scale, left, top):
    ys, xs = np.nonzero(labels == label)
    return xs.mean() * scale + left, ys.mean() * scale + top, math.sqrt(len(xs) / math.pi) * scale


# Poof's own floating dot: the largest clearly blue loose part (the black spark lines are not blue).
poof_rgb = np.array(poof_image).astype(int)


def blueness(label):
    ys, xs = np.nonzero(poof_labels == label)
    colour = poof_rgb[ys, xs, :3].mean(axis=0)
    return colour[2] - colour[0]


blue_parts = [part for part in poof_parts if blueness(part[0]) > 80]
poof_dot = part_circle(poof_labels, max(blue_parts, key=lambda part: part[1])[0], pscale, pleft, ptop) if blue_parts else None

# The logo's dot (its second-largest part) becomes a separate circle that floats off.
dot = None
if logo_parts:
    label = max(logo_parts, key=lambda part: part[1])[0]
    ys, xs = np.nonzero(logo_labels == label)
    cx, cy = xs.mean() * lscale + lleft, ys.mean() * lscale + ltop
    r = math.sqrt(len(xs) / math.pi) * lscale
    dot = (cx, cy, r)

# Middle blob: a soft, slightly bumpy round shape, built point-for-point along Poof's outline directions.
poof_c = poof.mean(axis=0)
logo_c = logo.mean(axis=0)
blob_c = (poof_c + logo_c) / 2 + np.array([0, 6])
blob = []
for p in poof:
    angle = math.atan2(p[1] - poof_c[1], p[0] - poof_c[0])
    radius = 64 * (1 + 0.07 * math.sin(5 * angle + 0.6))
    blob.append(blob_c + radius * np.array([math.cos(angle), math.sin(angle) * 0.86]))
blob = np.array(blob)

# Start the logo outline at the point that best matches the blob's first point (smallest total travel).
best = min(range(N), key=lambda shift: float(np.sum(np.linalg.norm(np.roll(logo, -shift, axis=0) - blob, axis=1))))
logo = np.roll(logo, -best, axis=0)

# Poof's main body colour (the most common opaque colour), for the silhouette's fill.
pixels = np.array(poof_image)[:, :, :4].reshape(-1, 4)
opaque = pixels[pixels[:, 3] > 250][:, :3] // 8 * 8
values, counts = np.unique(opaque, axis=0, return_counts=True)
body = values[counts.argmax()] + 4
fill = '#%02X%02X%02X' % tuple(int(v) for v in body)

fmt = lambda points: '[' + ', '.join(f'{x:.1f}, {y:.1f}' for x, y in points) + ']'
with open('components/welcome/poofMorphShapes.ts', 'w', encoding='utf-8', newline='\n') as out:
    out.write('// Generated by scripts/generate-poof-morph.py (traced outlines; do not edit by hand).\n')
    out.write('// Flat [x0, y0, x1, y1, ...] lists of the same length, in a ' + f'{VIEW_W}x{VIEW_H}' + ' view.\n')
    out.write(f'export const MORPH_VIEW = {{ width: {VIEW_W}, height: {VIEW_H} }} as const;\n')
    out.write(f'export const LOGO_OUTLINE = {fmt(logo)};\n')
    out.write(f'export const BLOB_OUTLINE = {fmt(blob)};\n')
    out.write(f'export const POOF_OUTLINE = {fmt(poof)};\n')
    out.write(f"export const POOF_FILL = '{fill}';\n")
    circle = lambda c: f'{{ cx: {c[0]:.1f}, cy: {c[1]:.1f}, r: {c[2]:.1f} }}'
    # Both dots are always written (a missing one falls back to the other), so the app never needs to guess.
    out.write(f'export const LOGO_DOT = {circle(dot or poof_dot)};\n')
    out.write(f'export const POOF_DOT = {circle(poof_dot or dot)};\n')
print('logo dot', dot, 'poof dot', poof_dot, 'poof parts', poof_parts, 'fill', fill)
