"""Draw the five mood faces on the official Poof (owner request 2026-12-23). The eyes and mouth change, and
the waving arm rests in the three lower moods.

Reads poof-mascot.png and writes mood-1.png (Very low) to mood-5.png (Very good): the full figure with a white sticker
outline, so it stands out on blue. Level 4 (Good) keeps Poof's own face and wave. Run: python scripts/prepare-poof-moods.py
"""
from math import atan2, cos, sin
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_dilation, distance_transform_edt

folder = Path(__file__).resolve().parents[1] / "assets/mascots/poof"
original = np.array(Image.open(folder / "poof-mascot.png").convert("RGBA"))
original[original[:, :, 3] < 24] = 0
y, x = np.indices(original.shape[:2])
red, green, blue = (original[:, :, i].astype(int) for i in range(3))
# No floor shadow on the card (the same test as prepare-poof-greeting.py).
original[(y > 950) & (red > 65) & (green - red < 120) & (blue > 120)] = 0

EDGE = 20  # the white outline, about 2 pt on the card
LEFT, TOP, WIDTH, HEIGHT = 112, -24, 1200, 1120  # the whole figure with room for the outline
OUT, SS = (600, 560), 3  # about 4x the size on the card; ink drawn at 3x and scaled down
INK, TEAR, TONGUE, BLUSH = (0, 0, 0, 255), (224, 246, 255, 255), (255, 107, 107, 255), (255, 158, 178, 255)

# Poof's own eyes set the face's centre, width and tilt.
EYE_L, EYE_R = (596.5, 592), (833, 564)
CENTRE = ((EYE_L[0] + EYE_R[0]) / 2, (EYE_L[1] + EYE_R[1]) / 2)
TILT = atan2(EYE_R[1] - EYE_L[1], EYE_R[0] - EYE_L[0])
HALF, EYE, LINE = 119, 28, 26  # half the eye gap, eye radius, line thickness


def clean_face():
    skin = original.copy()
    box = (slice(500, 709), slice(530, 900))
    patch = skin[box]
    ink = binary_dilation(patch[:, :, 1] < 178, iterations=6)
    for row, mask in zip(patch, ink):
        for channel in range(4):
            row[mask, channel] = np.interp(np.flatnonzero(mask), np.flatnonzero(~mask), row[~mask, channel])
    return Image.fromarray(skin)


class Face:
    """Draws in face units: u to the right along the eyes, v down, from the point between them."""

    def __init__(self):
        self.layer = Image.new("RGBA", (WIDTH * SS, HEIGHT * SS))
        self.draw = ImageDraw.Draw(self.layer)

    def at(self, u, v):
        return ((CENTRE[0] + u * cos(TILT) - v * sin(TILT) - LEFT) * SS, (CENTRE[1] + u * sin(TILT) + v * cos(TILT) - TOP) * SS)

    def dot(self, u, v, radius, fill=INK):
        px, py = self.at(u, v)
        r = radius * SS
        self.draw.ellipse((px - r, py - r, px + r, py + r), fill=fill)

    def curve(self, start, bend, end, width=LINE):
        for t in np.linspace(0, 1, 240):
            a, b, c = (1 - t) ** 2, 2 * t * (1 - t), t * t
            self.dot(a * start[0] + b * bend[0] + c * end[0], a * start[1] + b * bend[1] + c * end[1], width / 2)

    def shape(self, points, fill=INK):
        self.draw.polygon([self.at(*p) for p in points], fill=fill)

    def eyes(self, v=0):
        for side in (-1, 1):
            self.dot(side * HALF, v, EYE)

    def brows(self, inner, outer):
        for side in (-1, 1):
            self.curve((side * 84, inner), (side * 112, (inner + outer) / 2 - 6), (side * 152, outer), 20)

    def tear(self, u, v, r):
        for t in np.linspace(0, 1, 80):  # a round drop that narrows to a soft tip
            self.dot(u, v - 1.7 * r * t, r * (1 - 0.8 * t), TEAR)


def very_low(f):  # closed, teary eyes: sad but quiet, never distressed
    for side in (-1, 1):
        f.curve((side * HALF - 36, 0), (side * HALF, 34), (side * HALF + 36, 0))
    f.brows(-66, -44)
    f.curve((-46, 100), (0, 48), (46, 100))
    f.tear(-HALF - 6, 86, 23)


def low(f):
    f.eyes(4)
    f.brows(-66, -44)
    f.curve((-48, 92), (0, 48), (48, 92))


def neutral(f):
    f.eyes()
    f.curve((-50, 72), (0, 72), (50, 72))


def very_good(f):  # smiling eyes and an open mouth
    for side in (-1, 1):
        f.curve((side * HALF - 36, 14), (side * HALF, -46), (side * HALF + 36, 14))
        f.dot(side * 168, 62, 26, BLUSH)
    arc = np.linspace(0, np.pi, 80)
    f.shape([(66 * cos(a), 46 + 82 * sin(a)) for a in arc])
    f.curve((-62, 46), (0, 46), (62, 46), 18)
    f.shape([(38 * cos(a), 104 + 20 * sin(a)) for a in np.linspace(0, 2 * np.pi, 80)], TONGUE)


def rest_arm(image):
    """Take the raised arm and its wave marks away and round the body off with one more cloud puff."""
    pixels = np.array(image)
    pixels[(x > 1036) & (y < 787)] = 0
    puff = Image.new("L", (image.width * 2, image.height * 2))
    ImageDraw.Draw(puff).ellipse((760 * 2, 500 * 2, 1112 * 2, 850 * 2), fill=255)
    under = Image.new("RGBA", image.size, (1, 187, 251, 255))
    under.putalpha(puff.resize(image.size, Image.Resampling.LANCZOS))
    under.alpha_composite(Image.fromarray(pixels))
    return under


def sticker(figure):
    far = distance_transform_edt(np.array(figure)[:, :, 3] < 128)
    outline = Image.new("RGBA", figure.size, (255, 255, 255, 255))
    outline.putalpha(Image.fromarray((np.clip(EDGE + 0.5 - far, 0, 1) * 255).astype("uint8")))
    outline.alpha_composite(figure)
    return outline


bare = clean_face()
for level, face in enumerate((very_low, low, neutral, None, very_good), start=1):
    base = bare if face else Image.fromarray(original)
    if level <= 3:
        base = rest_arm(base)
    figure = Image.new("RGBA", (WIDTH, HEIGHT))
    figure.paste(base, (-LEFT, -TOP))
    if face:
        ink = Face()
        face(ink)
        figure.alpha_composite(ink.layer.resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS))
    sticker(figure).resize(OUT, Image.Resampling.LANCZOS).save(folder / f"mood-{level}.png", optimize=True)
