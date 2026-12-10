"""Rebuild Fieldwork's original pixel sprites with Python and Pillow.

All coordinates are native pixels. Architecture uses two ground axes with a
2:1 isometric pitch. The scene renderer enlarges these lossless sprites without
filtering, so the silhouettes and painted clusters stay on the pixel grid.
"""

from math import cos, pi, sin
from pathlib import Path
from random import Random

from PIL import Image, ImageDraw

ASSETS = Path(__file__).resolve().parents[2] / "dist" / "assets"
INK, TIMBER, BEAM, WOOD, OAKWOOD, HONEY = (
    "#383c3c",
    "#574735",
    "#70533d",
    "#956d47",
    "#b38a59",
    "#ddb778",
)
STONE, STONE_L, STONE_D = "#9c9a84", "#c6bfa0", "#686f69"
CREAM, LINEN, WHITE = "#d9ceaa", "#eee1bc", "#fff2cf"
PANE, SKY, GLAZE = "#304b52", "#5a8c93", "#a4c6bb"
RED, BRICK, PEACH = "#a14d3d", "#bc6249", "#da8658"
LEAF, SHADE, MOSS, FROND = "#63974c", "#345e4c", "#80aa50", "#adbd64"
GOLD, CORN, LIGHT = "#dba342", "#ebbe5b", "#ffdc84"
SLATE = ["#475458", "#5f7777", "#76908a", "#97a79b"]
TILE = ["#753e39", "#9e5040", "#ba6447", "#d78753"]
TEAL = ["#344f51", "#476b6a", "#5e8680", "#86a69b"]
INDIGO = ["#414954", "#54647a", "#687f8b", "#8d9ca2"]


def points(seq):
    return [(round(x), round(y)) for x, y in seq]


def poly(d, seq, color, edge=None):
    pts = points(seq)
    d.polygon(pts, fill=color)
    if edge:
        d.line(pts + [pts[0]], fill=edge)


def line(d, seq, color, width=1):
    d.line(points(seq), fill=color, width=width)


def dot(d, x, y, color):
    d.point((round(x), round(y)), fill=color)


def ellipse(d, x, y, rx, ry, color, edge=None):
    d.ellipse((round(x - rx), round(y - ry), round(x + rx), round(y + ry)), fill=color, outline=edge)


def new(size):
    return Image.new("RGBA", size)


def save(im, key):
    im.save(ASSETS / f"pixel-{key}.png", optimize=True)


class Building:
    """A small diagram drawn from local ground coordinates."""

    def __init__(self, size, cx, cy):
        self.im = new((size[0] + 32, size[1] + 32))
        self.d = ImageDraw.Draw(self.im)
        self.cx, self.cy = cx + 16, cy + 16

    def p(self, x, y, z=0):
        return (self.cx + x - y, self.cy + (x + y) / 2 - z)

    def face(self, pts, col, edge=INK):
        poly(self.d, [self.p(*p) for p in pts], col, edge)

    def stroke(self, pts, col, width=1):
        line(self.d, [self.p(*p) for p in pts], col, width)

    def box(self, x, y, w, dep, z, h, front, side, top, trim=INK):
        end, near, high = x + w, y + dep, z + h
        self.face([(x, near, z), (end, near, z), (end, near, high), (x, near, high)], front, trim)
        self.face([(end, near, z), (end, y, z), (end, y, high), (end, near, high)], side, trim)
        self.face([(x, y, high), (end, y, high), (end, near, high), (x, near, high)], top, trim)

    def wall(self, plane, pos, u, z, w, h, col, edge=INK):
        def pt(v, level):
            return (v, pos, level) if plane == "front" else (pos, v, level)

        self.face([pt(u, z), pt(u + w, z), pt(u + w, z + h), pt(u, z + h)], col, edge)

    def timber(self, plane, pos, u, z, v, level, color, width=1):
        pair = [(u, pos, z), (v, pos, level)] if plane == "front" else [(pos, u, z), (pos, v, level)]
        self.stroke(pair, color, width)

    def sash(self, plane, pos, u, z, w=6, h=8, shutters=None):
        if shutters:
            for x in (u - 2, u + w + 1):
                self.wall(plane, pos, x, z, 2, h, shutters, None)
        self.wall(plane, pos, u, z, w, h, WHITE)
        self.wall(plane, pos, u + 1, z + 1, w - 2, h - 2, SKY, PANE)
        self.timber(plane, pos, u + 1, z + h - 2, u + w - 2, z + h - 2, GLAZE)
        self.timber(plane, pos, u + w // 2, z + 1, u + w // 2, z + h - 1, CREAM)
        self.timber(plane, pos, u + 1, z + h // 2, u + w - 1, z + h // 2, CREAM)
        self.timber(plane, pos, u - 1, z, u + w + 1, z, WHITE)

    def door(self, plane, pos, u, z, w, h, color, braced=False):
        self.wall(plane, pos, u, z, w, h, color)
        self.timber(plane, pos, u + 1, z + h - 1, u + w - 1, z + h - 1, HONEY)
        for a in range(3, w, 3):
            self.timber(plane, pos, u + a, z + 1, u + a, z + h - 2, BEAM)
        if braced:
            self.timber(plane, pos, u + 1, z + 2, u + w - 1, z + h - 2, CREAM, 2)
            self.timber(plane, pos, u + 1, z + h - 2, u + w - 1, z + 2, CREAM, 2)

    def house(self, w, dep, h, rise, front, side, roof, kind="shingles", base=3, gambrel=False):
        self.box(0, 0, w, dep, 0, base, STONE_L, STONE_D, STONE)
        self.box(0, 0, w, dep, base, h - base, front, side, front)
        for z in range(base + 3, h, 4):
            self.timber("front", dep, 1, z, w - 1, z, front_line(front))
            self.timber("side", w, 1, z, dep - 1, z, front_line(side))
        e = 2
        f = dep + e
        back = -e
        ridge = w / 2
        shape = (
            [
                (-e, h),
                (w * 0.13, h + rise * 0.67),
                (ridge, h + rise),
                (w * 0.87, h + rise * 0.67),
                (w + e, h),
            ]
            if gambrel
            else [(-e, h), (ridge, h + rise), (w + e, h)]
        )
        self.face([(x, dep, z) for x, z in shape] + [(w, dep, h - 2), (0, dep, h - 2)], front)
        for j, ((u, z), (v, t)) in enumerate(zip(shape, shape[1:])):
            palette = roof if j >= len(shape) // 2 else [roof[0], roof[2], roof[3], roof[3]]
            self.face([(u, back, z), (v, back, t), (v, f, t), (u, f, z)], palette[1])
            rows = max(2, round((abs(t - z) + abs(v - u)) / 5))
            for row in range(1, rows):
                mix = row / rows
                xx = u + (v - u) * mix
                zz = z + (t - z) * mix
                self.stroke(
                    [(xx, back + 1, zz), (xx, f - 1, zz)],
                    palette[0] if kind == "shingles" else palette[2],
                )
                if kind == "shingles":
                    endmix = (row + 0.75) / rows
                    for yy in range(back + 3 + (row % 2) * 3, f, 8):
                        self.stroke(
                            [(xx, yy, zz), (u + (v - u) * endmix, yy, z + (t - z) * endmix)], palette[0]
                        )
            if kind == "metal":
                for yy in range(1, dep, 6):
                    self.stroke([(u, yy, z), (v, yy, t)], palette[0])
                    self.stroke([(u, yy + 1, z), (v, yy + 1, t)], palette[2])
            self.stroke([(u, f, z), (v, f, t)], CREAM, 2)
            self.stroke([(u, back, z), (u, f, z)], palette[3])

    def chimney(self, x, y, z, h=9):
        self.box(x, y, 4, 4, z, h, BRICK, RED, PEACH)
        self.box(x - 0.5, y - 0.5, 5, 5, z + h - 1, 2, BRICK, RED, PEACH)
        for level in range(z + 2, z + h - 1, 3):
            self.stroke([(x, y + 4, level), (x + 4, y + 4, level)], "#d29871")

    def barrel(self, x, y, z=0):
        cx, cy = self.p(x, y, z)
        d = self.d
        d.rectangle((round(cx - 2), round(cy - 4), round(cx + 2), round(cy)), fill=WOOD, outline=TIMBER)
        line(d, [(cx - 2, cy - 2), (cx + 2, cy - 2)], STONE_D)
        ellipse(d, cx, cy - 4, 2, 1, HONEY, TIMBER)


def front_line(col):
    return {
        "#d9ceaa": "#afaa8a",
        "#eee1bc": "#d2c69f",
        "#a9ad99": "#899786",
        RED: "#843f37",
        BRICK: "#a64f3d",
        WOOD: "#7b5c42",
        OAKWOOD: "#936d49",
        "#80a78e": "#6c917d",
        "#b9c6a5": "#a1ae94",
        "#9cabbb": "#8397a6",
    }.get(col, STONE_D)


def flowers(a, x, y, z, colors):
    px, py = a.p(x, y, z)
    for i, cl in enumerate(colors):
        xx = px + i * 2
        yy = py + i
        line(a.d, [(xx, yy), (xx, yy - 3 - i % 2)], SHADE)
        dot(a.d, xx, yy - 2, LEAF)
        dot(a.d, xx, yy - 4 - i % 2, cl)


def fence(a, x, y, z=0):
    for dx, dy in [(0, 0), (8, 0), (16, 0)]:
        a.box(x + dx, y + dy, 1.6, 1.6, z, 5, OAKWOOD, WOOD, HONEY)
    for h in [2, 4]:
        a.stroke([(x, y + 1, z + h), (x + 16, y + 1, z + h)], HONEY)


def headquarters():
    a = Building((124, 110), 59, 51)
    w, d, h = 39, 36, 35
    a.house(w, d, h, 18, LINEN, "#a9ad99", TEAL)
    # A projecting dormer breaks the long roof plane. Its side faces the sun;
    # the lower sill and dark four-pane sash read on the small map as well.
    a.face([(29, 18, 44), (29, 29, 44), (29, 29, 52), (29, 23, 57), (29, 18, 52)], LINEN)
    a.face([(22, 23, 56), (29, 23, 57), (29, 29, 52), (22, 29, 51)], TEAL[1])
    a.face([(22, 23, 56), (29, 23, 57), (29, 18, 52), (22, 18, 51)], TEAL[2])
    a.stroke([(29, 18, 52), (29, 23, 57), (29, 29, 52)], CREAM)
    a.sash("side", 29, 20, 45, 6, 6)
    a.chimney(22, 6, 48, 9)
    a.sash("front", d, 15, 36, 8, 8)
    for u in (5, 26):
        a.sash("front", d, u, 21, 7, 10, "#55766a")
    for u in (5, 21):
        a.sash("side", w, u, 19, 6, 9, "#506f65")
        a.sash("side", w, u, 6, 6, 9)
    a.door("front", d, 13, 3, 8, 14, "#476f66")
    a.sash("front", d, 26, 6, 7, 10, "#537467")
    # Deep entry porch, painted balusters, and steps lead toward the working yard.
    a.box(-2, d, 40, 9, 1, 3, STONE_L, STONE_D, CREAM)
    for i in range(3):
        a.box(9, d + 9 + i * 1.6, 12, 2, 0, 3 - i, OAKWOOD, WOOD, CREAM)
    for u in (0, 12, 25, 36):
        a.box(u, d + 7, 1.4, 1.4, 4, 13, WHITE, CREAM, LINEN)
    for u in (1, 3, 5, 7, 9, 25, 27, 29, 31, 33, 35):
        a.timber("front", d + 8, u, 5, u, 9, WHITE)
    a.timber("front", d + 8, 0, 10, 10, 10, LINEN, 2)
    a.timber("front", d + 8, 25, 10, 37, 10, LINEN, 2)
    a.face([(-3, d - 1, 23), (w + 1, d - 1, 23), (w + 1, d + 11, 17), (-3, d + 11, 17)], TEAL[2])
    for x in range(-2, w, 6):
        a.stroke([(x, d, 22), (x, d + 10, 17)], TEAL[0])
    a.stroke([(-3, d + 11, 17), (w + 1, d + 11, 17)], LINEN, 2)
    # Window box and terracotta pots draw attention to the door.
    a.box(23, d + 10, 10, 2, 1, 3, BRICK, RED, PEACH)
    flowers(a, 24, d + 10, 4, ["#d98a7c", LIGHT, "#ce7167", WHITE])
    a.barrel(w + 3, 10)
    # Three stepping stones, a small verge and red geraniums frame the porch.
    for x, y in [(0, d + 11), (-2, d + 10), (2, d + 10)]:
        xx, yy = a.p(x, y)
        ellipse(a.d, xx, yy - 1, 3, 2, LEAF, SHADE)
        dot(a.d, xx - 1, yy - 3, PEACH)
    return a.im


def barn():
    a = Building((110, 77), 50, 30)
    w, d, h = 40, 42, 22
    a.house(w, d, h, 22, BRICK, RED, INDIGO, "metal", gambrel=True)
    for x in (1, 20, 38):
        a.timber("front", d, x, 3, x, 22, CREAM, 2)
    a.door("front", d, 6, 3, 13, 18, "#8c4a3f", True)
    a.door("front", d, 20, 3, 13, 18, "#8c4a3f", True)
    a.wall("front", d, 14, 25, 12, 7, LINEN)
    a.wall("front", d, 15, 26, 10, 5, INK)
    a.timber("front", d, 15, 26, 25, 31, OAKWOOD)
    for y in (5, 19, 32):
        a.sash("side", w, y, 10, 5, 6)
    a.barrel(w + 3, 9)
    a.barrel(w + 6, 13)
    return a.im


def dairy():
    a = Building((108, 70), 47, 29)
    w, d, h = 40, 34, 21
    a.house(w, d, h, 13, "#b9c6a5", "#80a78e", TEAL, "metal")
    for i in [4, 17]:
        a.wall("front", d, i, 3, 11, 13, PANE)
        a.wall("front", d, i, 3, 11, 6, WOOD)
        a.timber("front", d, i, 9, i + 11, 9, HONEY)
    a.sash("front", d, 30, 8, 6, 8)
    for y in (5, 15, 25):
        a.wall("side", w, y, 11, 6, 5, PANE, CREAM)
    # Paired stainless churns and a blue milk-drop board mark the dairy.
    bx, by = a.p(20, d, 27)
    poly(
        a.d,
        [
            (bx - 4, by - 2),
            (bx, by - 4),
            (bx + 4, by - 2),
            (bx + 4, by + 3),
            (bx, by + 5),
            (bx - 4, by + 2),
        ],
        "#598382",
        CREAM,
    )
    poly(
        a.d,
        [(bx, by - 2), (bx - 2, by + 1), (bx - 1, by + 3), (bx + 1, by + 3), (bx + 2, by + 1)],
        WHITE,
    )
    for x, y in ((w + 5, 16), (w + 9, 13)):
        cx, cy = a.p(x, y)
        a.d.rectangle((round(cx - 2), round(cy - 7), round(cx + 2), round(cy)), fill=GLAZE, outline=PANE)
        ellipse(a.d, cx, cy - 7, 2, 1, CREAM, PANE)
    fence(a, -5, d + 5)
    return a.im


def coop():
    a = Building((88, 71), 41, 33)
    w, d, h = 25, 26, 23
    for x, y in [(2, d - 1), (w - 1, d - 1), (w - 1, 1)]:
        a.box(x, y, 2, 2, 0, 8, WOOD, TIMBER, OAKWOOD)
    a.house(w, d, h, 14, OAKWOOD, WOOD, TILE, base=6)
    a.wall("front", d, 7, 7, 8, 9, INK)
    a.sash("front", d, 17, 13, 5, 6)
    a.wall("front", d, 10, 26, 4, 3, PANE)
    a.sash("side", w, 8, 12, 7, 7)
    a.face([(7, d + 1, 7), (15, d + 1, 7), (15, d + 12, 0), (7, d + 12, 0)], HONEY)
    for i in range(1, 11, 2):
        a.stroke([(7, d + i, 7 - i * 0.58), (15, d + i, 7 - i * 0.58)], TIMBER)
    # Side nesting box projects from the roost.
    a.box(w, 7, 5, 11, 4, 6, OAKWOOD, WOOD, HONEY)
    a.face([(w, 6, 12), (w + 6, 6, 10), (w + 6, 19, 10), (w, 19, 12)], TEAL[1])
    return a.im


def quarters():
    a = Building((100, 87), 48, 32)
    w, d, h = 33, 33, 27
    a.house(w, d, h, 16, "#9cabbb", "#8596a0", TILE)
    a.chimney(17, 6, 37, 8)
    for x in (3, 22):
        a.sash("front", d, x, 11, 7, 10, "#556e79")
    a.sash("front", d, 14, 28, 5, 7)
    a.door("front", d, 13, 3, 6, 12, "#7b5e43")
    for yy in (5, 20):
        a.sash("side", w, yy, 11, 7, 8)
    for i in range(2):
        a.box(11, d + i * 2, 11, 2, 0, 2 - i, STONE_L, STONE_D, LINEN)
    flowers(a, 22, d + 2, 3, ["#c87669", LIGHT, WHITE])
    return a.im


def market():
    a = Building((100, 83), 52, 29)
    w, d, h = 35, 24, 26
    a.house(w, d, h, 13, OAKWOOD, WOOD, SLATE)
    a.wall("front", d, 2, 6, 30, 15, INK)
    for x in (1, 33):
        a.box(x, d + 13, 2, 2, 1, 19, OAKWOOD, WOOD, HONEY)
    stripes = ["#a04f3c", "#dfcb9e"]
    for x in range(-3, 38, 5):
        l = min(x + 5, 38)
        col = stripes[((x + 3) // 5) % 2]
        a.face([(x, d - 1, 25), (l, d - 1, 25), (l, d + 15, 19), (x, d + 15, 19)], col, None)
        a.face([(x, d + 15, 19), (l, d + 15, 19), (l, d + 15, 16), (x, d + 15, 16)], col, None)
    a.stroke([(-3, d + 15, 16), (38, d + 15, 16)], TIMBER)
    for i, base in enumerate([("#b9503c", "#e17642"), ("#55904c", "#a9bc55"), (GOLD, LIGHT)]):
        x = 2 + i * 10
        a.box(x, d + 3, 9, 7, 1, 5, WOOD, TIMBER, HONEY)
        for u, v in [(2, 2), (5, 2), (6, 4), (3, 5)]:
            cx, cy = a.p(x + u, d + 3 + v, 7)
            ellipse(a.d, cx, cy, 1.8, 1.3, base[0])
            dot(a.d, cx - 1, cy - 1, base[1])
        a.timber("front", d + 10, x, 5, x + 9, 5, HONEY)
    a.barrel(w + 5, 8)
    # Hanging sign uses an apple silhouette; no simulated text.
    px, py = a.p(w + 5, d + 1, 22)
    line(a.d, [(px - 8, py - 10), (px, py - 10), (px, py - 6)], TIMBER, 2)
    poly(
        a.d,
        [
            (px - 3, py - 6),
            (px - 1, py - 7),
            (px + 3, py - 6),
            (px + 4, py - 3),
            (px + 2, py),
            (px - 2, py),
            (px - 4, py - 3),
        ],
        BRICK,
        INK,
    )
    dot(a.d, px + 1, py - 8, LEAF)
    return a.im


def silo():
    im = new((51, 82))
    d = ImageDraw.Draw(im)
    x = 25
    w = 19
    # Horizontal hoops and vertical steel panels follow the cylinder.
    ellipse(d, x, 73, w, 5, STONE_D, INK)
    d.rectangle((x - w, 23, x + w, 73), fill="#879e9b", outline=INK)
    for a, b, col in [
        (-18, -15, "#849894"),
        (-14, -8, "#afbeb2"),
        (-7, -4, "#d0d3bc"),
        (-3, 3, "#acb9a8"),
        (9, 14, "#728887"),
        (15, 18, "#607674"),
    ]:
        d.rectangle((x + a, 23, x + b, 72), fill=col)
    for y in [29, 40, 51, 62, 71]:
        steps = [
            (x - w, y),
            (x - w + 4, y + 2),
            (x - 8, y + 4),
            (x + 7, y + 4),
            (x + w - 4, y + 2),
            (x + w, y),
        ]
        line(d, steps, STONE_D)
        line(d, [(u, v + 1) for u, v in steps], "#afb9a6")
    poly(
        d,
        [
            (x - w - 2, 23),
            (x - 10, 14),
            (x - 1, 10),
            (x + 3, 10),
            (x + w + 2, 22),
            (x + 14, 25),
            (x - 8, 27),
        ],
        SLATE[2],
        INK,
    )
    for u in [-15, -6, 8, 16]:
        line(d, [(x, 11), (x + u, 24)], SLATE[0])
    poly(d, [(x - 4, 10), (x - 4, 5), (x + 3, 4), (x + 4, 10)], STONE_D, INK)
    line(d, [(x - 5, 5), (x + 4, 4)], CREAM)
    line(d, [(x + 11, 27), (x + 11, 73)], INK)
    line(d, [(x + 15, 26), (x + 15, 72)], INK)
    for y in range(30, 73, 5):
        line(d, [(x + 11, y), (x + 15, y - 1)], CREAM)
    return im


def mill():
    im = new((70, 93))
    d = ImageDraw.Draw(im)
    # Brick-and-stone taper. A slatted service gallery wraps the middle storey.
    poly(d, [(11, 77), (18, 33), (28, 24), (44, 24), (53, 34), (58, 77), (44, 85), (25, 86)], STONE, INK)
    poly(d, [(12, 76), (18, 35), (28, 31), (25, 84)], "#b9b299", None)
    poly(d, [(43, 32), (52, 34), (57, 77), (43, 84)], "#7a8078", None)
    rng = Random(124)
    for row in range(7):
        y = 39 + row * 6
        left = 18 - (y - 35) // 8
        right = 51 + (y - 35) // 10
        for x in range(left + 2 + (row % 2) * 3, right - 3, 7):
            yy = y + int(2 * sin((x - left) * pi / (right - left)))
            if rng.random() > 0.14:
                line(
                    d,
                    [(x, yy), (x + 3 + rng.randrange(3), yy)],
                    rng.choice(["#bcb69e", "#939483", "#cbc3a6"]),
                )
                dot(d, x, yy - 1, STONE_D)
    poly(
        d,
        [
            (10, 36),
            (16, 25),
            (24, 16),
            (32, 12),
            (39, 12),
            (49, 18),
            (56, 27),
            (59, 34),
            (45, 39),
            (24, 40),
        ],
        TEAL[1],
        INK,
    )
    poly(d, [(15, 33), (22, 22), (33, 14), (38, 14), (30, 22), (26, 36)], TEAL[2], None)
    for x in [18, 28, 42, 51]:
        line(d, [(34, 15), (x, 32), (x - 1, 36)], TEAL[0])
    line(d, [(10, 36), (24, 40), (45, 39), (59, 34)], TIMBER, 2)
    line(d, [(34, 12), (34, 6)], TIMBER)
    poly(d, [(34, 5), (44, 6), (37, 9), (34, 9)], BRICK)
    for x, y in [(19, 48), (42, 47)]:
        d.rectangle((x, y, x + 5, y + 7), fill=PANE, outline=TIMBER)
        line(d, [(x + 1, y + 2), (x + 4, y + 2)], GLAZE)
    poly(d, [(8, 59), (21, 64), (45, 63), (60, 56), (61, 59), (46, 67), (21, 68), (8, 63)], WOOD, INK)
    for x, y in [(9, 59), (21, 64), (33, 63), (45, 63), (59, 57)]:
        line(d, [(x, y), (x, y - 5)], TIMBER)
        dot(d, x, y - 5, HONEY)
    line(d, [(8, 53), (21, 58), (45, 57), (60, 51)], HONEY)
    poly(d, [(21, 83), (22, 71), (26, 69), (29, 72), (29, 85)], TIMBER, INK)
    line(d, [(25, 73), (25, 81)], WOOD)
    ellipse(d, 25, 34, 4, 4, WOOD, INK)
    ellipse(d, 24, 33, 2, 2, HONEY)
    for x, y in [(48, 85), (55, 82)]:
        poly(
            d,
            [(x - 3, y), (x - 2, y - 5), (x - 1, y - 6), (x + 2, y - 6), (x + 4, y - 1), (x + 2, y + 1)],
            HONEY,
            TIMBER,
        )
        line(d, [(x - 1, y - 5), (x + 2, y - 5)], BEAM)
    return im


LEAVES = ["#2e5047", "#3b6248", "#50774b", "#628a4b", "#78a055", "#95b35a", "#b2c368"]
# The angular outer profile and nested, stair-stepped leaf masses stay distinct
# at the smallest estate zoom. Do not scatter isolated pixel noise on the crown.
CROWN = [
    (-1, -8),
    (3, -8),
    (3, -7),
    (6, -7),
    (6, -5),
    (8, -5),
    (8, -2),
    (10, -2),
    (10, 2),
    (8, 3),
    (8, 5),
    (5, 5),
    (4, 7),
    (0, 7),
    (-1, 8),
    (-4, 7),
    (-7, 7),
    (-7, 5),
    (-9, 4),
    (-8, 2),
    (-10, 1),
    (-10, -2),
    (-8, -3),
    (-8, -5),
    (-5, -5),
    (-4, -7),
    (-1, -7),
]


def mass(d, x, y, w, h, col):
    poly(d, [(x + a * w / 20, y + b * h / 16) for a, b in CROWN], col)


def oak(seed=17, autumn=False):
    im = new((92, 82))
    d = ImageDraw.Draw(im)
    rng = Random(seed)
    shades = (
        LEAVES
        if not autumn
        else ["#4c493b", "#66583d", "#836642", "#a57c49", "#bf9653", "#cda95a", "#dec575"]
    )
    # Exposed knotted trunk, with the main fork visible below the canopy.
    poly(
        d,
        [
            (39, 76),
            (43, 70),
            (44, 55),
            (32, 45),
            (30, 40),
            (45, 48),
            (47, 36),
            (53, 35),
            (52, 50),
            (66, 41),
            (68, 42),
            (55, 55),
            (53, 69),
            (57, 73),
            (60, 74),
            (52, 74),
            (49, 77),
            (45, 75),
            (39, 78),
        ],
        TIMBER,
        INK,
    )
    poly(
        d,
        [(42, 74), (46, 68), (47, 53), (48, 49), (47, 44), (50, 39), (49, 53), (49, 68), (47, 74)],
        WOOD,
    )
    line(d, [(49, 74), (51, 68), (50, 62)], OAKWOOD)
    lobes = [
        (18, 39, 30, 24),
        (34, 44, 30, 26),
        (54, 44, 32, 22),
        (75, 38, 27, 22),
        (14, 29, 26, 22),
        (65, 29, 36, 25),
        (31, 26, 39, 27),
        (50, 20, 42, 31),
        (41, 12, 25, 20),
    ]
    for i, (x, y, w, h) in enumerate(lobes):
        x += rng.randrange(-2, 3)
        y += rng.randrange(-2, 3)
        mass(d, x, y + 1, w + 2, h + 3, shades[0])
        mass(d, x, y, w, h, shades[1 + i % 2])
        mass(d, x - 2, y - 2, w * 0.88, h * 0.79, shades[2 + (i % 3 == 0)])
        mass(d, x - 4, y - 4, w * 0.57, h * 0.53, shades[4 if i > 2 else 3])
        if i > 2:
            mass(d, x - 4, y - 6, w * 0.39, h * 0.34, shades[5])
        for j in range(9):
            xx = x + rng.randrange(-w // 3, w // 3)
            yy = y + rng.randrange(-h // 3, h // 3)
            col = rng.choice(shades[3:6] if yy < y else shades[1:4])
            line(d, [(xx - 2, yy), (xx, yy), (xx + 1, yy - 1), (xx + 3, yy - 1)], col)
    for x, y in [(22, 30), (32, 19), (42, 8), (52, 15), (60, 24), (14, 26), (70, 30)]:
        line(d, [(x - 2, y), (x, y), (x + 1, y - 1), (x + 2, y - 1)], shades[6])
    return im


def pine(seed):
    im = new((44, 68))
    d = ImageDraw.Draw(im)
    rng = Random(seed)
    poly(d, [(19, 66), (22, 54), (24, 54), (25, 64)], TIMBER)
    for tip, base, r in [(24, 58, 21), (16, 48, 17), (10, 36, 13), (5, 27, 10), (1, 19, 6)]:
        mid = 22 + rng.randrange(-1, 2)
        poly(
            d,
            [
                (mid, tip),
                (mid + 3, tip + 8),
                (mid + r - 4, base - 9),
                (mid + r - 6, base - 9),
                (mid + r, base - 3),
                (mid + 8, base - 4),
                (mid + 4, base),
                (mid, base - 2),
                (mid - 4, base + 1),
                (mid - 7, base - 2),
                (mid - r, base),
                (mid - r + 4, base - 5),
            ],
            "#36564a",
        )
        poly(
            d,
            [
                (mid, tip),
                (mid - 2, tip + 9),
                (mid - r, base),
                (mid - r // 2, base - 2),
                (mid - r // 3, base - 7),
                (mid + 1, base - 5),
                (mid, base - 9),
                (mid + 3, base - 7),
            ],
            "#54794f",
        )
        line(d, [(mid - 1, tip + 6), (mid - 3, tip + 11), (mid - 3, tip + 13)], "#90a561")
    return im


def crop_icon(key):
    im = new((48, 48))
    d = ImageDraw.Draw(im)

    def stem(pts, tone="#637144", shine=None):
        line(d, pts, "#405a43", 3)
        line(d, [(x - 1, y) for x, y in pts], tone, 1)
        if shine:
            line(d, pts[:2], shine)

    def leaf(x, y, tx, ty, w, tone=LEAF, glint=FROND):
        dx, dy = tx - x, ty - y
        n = max(1, (dx * dx + dy * dy) ** 0.5)
        px = -dy / n * w
        py = dx / n * w
        mx, my = x + dx * 0.55, y + dy * 0.55
        poly(d, [(x, y), (mx + px, my + py), (tx, ty), (mx - px * 0.68, my - py * 0.68)], tone, SHADE)
        line(d, [(x, y), (mx, my), (tx, ty)], glint)

    if key == "wheat":
        # Thick paired grains with a few short awns, bundled at the stems.
        for x, y, lean in [(9, 10, -0.42), (18, 5, -0.26), (28, 4, 0.12), (38, 12, 0.55)]:
            stem([(22 + lean * 6, 44), (x - lean * 6, 26), (x, y + 6)], "#a7833c")
            for j in range(5):
                xx, yy = x - lean * j, y + j * 2.6
                for side in (-1, 1):
                    tip = xx + side * 3.7
                    poly(
                        d,
                        [
                            (xx, yy + 5),
                            (xx + side, yy + 1),
                            (tip, yy - 2),
                            (tip, yy + 2),
                            (xx + side, yy + 5),
                        ],
                        CORN if side < 0 else GOLD,
                        "#a17635",
                    )
                    dot(d, tip, yy, LIGHT)
            line(d, [(x, y + 2), (x + lean * 3, y - 3)], "#e5b858")
        leaf(23, 36, 6, 21, 1.7, "#8b9651", "#c0b667")
        leaf(25, 35, 42, 23, 1.5, "#86914b", FROND)
        line(d, [(19, 37), (27, 39)], WOOD, 2)
        line(d, [(20, 38), (26, 39)], HONEY)
    elif key == "barley":
        # Two long, nodding heads. Parallel awns make barley distinct at 24px.
        for sx, sy, length, rise in [(5, 39, 20, 19), (14, 42, 22, 18)]:
            stem([(sx, sy), (sx + 7, sy - 11), (sx + 14, sy - 17), (sx + length, sy - rise)], "#b49a45")
            for j in range(5):
                x = sx + 12 + j * 2.2
                y = sy - 17 - j * 0.8
                poly(
                    d,
                    [(x - 2, y + 1), (x - 1, y - 2), (x + 1, y - 5), (x + 3, y - 5), (x + 2, y - 1)],
                    "#dbc068",
                    "#9d823b",
                )
                poly(
                    d,
                    [(x - 1, y + 1), (x + 3, y), (x + 5, y - 1), (x + 4, y + 2), (x + 1, y + 3)],
                    CORN,
                    "#a3833c",
                )
                line(d, [(x + 1, y - 4), (x + 6, y - 13 + j * 0.4)], "#dbbc61")
                line(d, [(x + 4, y), (x + 11, y - 5 - j * 0.3)], "#c6a451")
            leaf(sx + 2, sy - 3, sx - 1, sy - 20, 1.2, "#92a252", "#bcbe65")
    elif key == "oats":
        for sx, sy, lean in [(7, 8, -0.15), (24, 4, 0.12), (34, 13, 0.35)]:
            stem([(24 + lean * 15, 43), (sx + 1, 28), (sx, sy)], "#8d934f")
            for j in range(2):
                for side in [-1, 1]:
                    x, y = sx + side * (6 - j), sy + 4 + j * 6
                    line(d, [(sx, sy + 1 + j * 5), (sx + side * 2, sy + j * 5), (x, y)], "#80914d")
                    poly(
                        d,
                        [
                            (x, y),
                            (x + 2, y + 1),
                            (x + 3, y + 5),
                            (x + 1, y + 8),
                            (x - 2, y + 4),
                            (x - 2, y + 2),
                        ],
                        CORN,
                        "#a88545",
                    )
                    line(d, [(x, y + 2), (x + 1, y + 5)], LIGHT)
        leaf(22, 34, 8, 24, 1.4, "#82a25c", FROND)
    elif key == "corn":
        # An oblique ear with staggered rows of kernels and peeled green husks.
        stem([(16, 44), (19, 32), (23, 26)], LEAF)
        poly(
            d,
            [
                (13, 35),
                (14, 26),
                (18, 18),
                (26, 10),
                (32, 7),
                (36, 7),
                (39, 11),
                (38, 16),
                (32, 25),
                (23, 33),
                (17, 37),
            ],
            "#d49c3d",
            "#88663b",
        )
        for row in range(8):
            cx, cy = 33 - row * 2.3, 10 + row * 2.9
            for col in range(-1, 2):
                x = cx + col * 2.9 + (row % 2) * 0.6
                y = cy + col * 1.8
                if row in (0, 7) and col == 1:
                    continue
                poly(
                    d,
                    [(x - 1, y - 1), (x + 1, y - 1), (x + 2, y), (x + 1, y + 2), (x - 1, y + 2)],
                    [LIGHT, CORN, GOLD][col + 1],
                    "#bc8a3c",
                )
                dot(d, x, y, WHITE if col == -1 else LIGHT)
        line(d, [(32, 7), (35, 4), (39, 4), (40, 6)], "#b29459")
        line(d, [(36, 8), (39, 6), (42, 7)], "#cbb06e")
        leaf(15, 39, 11, 18, 3.2, "#64904b", FROND)
        leaf(15, 40, 39, 20, 4.3, "#60964b", FROND)
        leaf(16, 40, 29, 30, 2, "#50834d", MOSS)
    elif key == "peas":
        stem([(9, 41), (16, 32), (23, 26), (29, 14), (34, 7)], LEAF)
        for x, y, xx, yy in [(15, 34, 4, 28), (20, 28, 10, 16), (29, 15, 21, 5)]:
            leaf(x, y, xx, yy, 3.5, LEAF, FROND)
        # Split pod: the rolled lip and the row of round peas face the player.
        poly(
            d,
            [(23, 18), (28, 18), (37, 24), (42, 30), (43, 38), (38, 36), (32, 33), (26, 28), (22, 22)],
            "#6b9f50",
            SHADE,
        )
        poly(d, [(24, 21), (28, 21), (35, 25), (40, 31), (41, 35), (37, 33), (29, 27)], "#cfce78", SHADE)
        for x, y in [(27, 22), (31, 25), (35, 28), (39, 32)]:
            ellipse(d, x, y, 2.1, 2.15, "#81ad52", SHADE)
            dot(d, x - 1, y - 1, "#cbd878")
        leaf(18, 32, 33, 42, 2.6, LEAF, FROND)
        line(d, [(33, 9), (37, 6), (41, 6), (42, 9), (40, 11), (38, 9)], MOSS)
        for x, y in [(18, 14), (16, 12), (20, 11)]:
            ellipse(d, x, y, 2, 2, LINEN)
            dot(d, x, y, LIGHT)
    elif key == "clover":
        for cx, cy, k in [(15, 25, 0.8), (34, 25, 0.85), (24, 12, 1.0)]:
            stem([(21, 44), (24, 33), (cx, cy + 2)], LEAF)
            for dx, dy in [(-5, -2), (1, -7), (6, 0)]:
                x, y = cx + dx * k, cy + dy * k
                poly(
                    d,
                    [
                        (cx, cy + 3),
                        (x - 4, y + 3),
                        (x - 5, y),
                        (x - 3, y - 4),
                        (x - 1, y - 3),
                        (x + 1, y - 5),
                        (x + 4, y - 3),
                        (x + 4, y + 1),
                    ],
                    LEAF,
                    SHADE,
                )
                line(d, [(x - 3, y), (x, y + 1), (x + 2, y - 1)], FROND)
        stem([(22, 39), (11, 31), (9, 25)], LEAF)
        for x, y in [(8, 22), (6, 24), (10, 24), (7, 26), (11, 22)]:
            ellipse(d, x, y, 2, 2, "#ad7390")
            dot(d, x, y - 1, "#edbdc1")
    elif key == "potatoes":
        leaf(24, 27, 12, 13, 3, "#688747", FROND)
        leaf(23, 28, 33, 13, 4, LEAF, FROND)
        stem([(22, 35), (24, 25), (21, 14)], MOSS)
        for x, y, rx, ry, col in [
            (29, 29, 11, 7, "#ae824b"),
            (13, 33, 10, 7, "#c29b5c"),
            (27, 38, 11, 6, "#cda969"),
        ]:
            poly(
                d,
                [
                    (x - rx, y - 1),
                    (x - rx + 3, y - ry + 1),
                    (x - 2, y - ry),
                    (x + rx - 3, y - ry + 2),
                    (x + rx, y - 1),
                    (x + rx - 2, y + ry - 1),
                    (x + 3, y + ry),
                    (x - 5, y + ry - 1),
                ],
                col,
                WOOD,
            )
            line(d, [(x - rx + 3, y - 2), (x - rx + 5, y - 4), (x - 1, y - 4)], "#ead092")
            dot(d, x + 4, y + 2, WOOD)
            dot(d, x - 3, y + 1, "#a28152")
            dot(d, x + 6, y - 2, "#af8450")
    elif key == "sunflower":
        stem([(20, 44), (23, 30), (25, 17)], LEAF)
        leaf(22, 33, 7, 22, 4, LEAF, FROND)
        leaf(24, 28, 39, 22, 4, "#538448", MOSS)
        for j in range(13):
            ang = j * 2 * pi / 13
            dx, dy = cos(ang), sin(ang)
            cx, cy = 25, 16
            poly(
                d,
                [
                    (cx + dx * 6, cy + dy * 6),
                    (cx + dx * 9 - dy * 2, cy + dy * 9 + dx * 2),
                    (cx + dx * 14, cy + dy * 13),
                    (cx + dx * 9 + dy * 2, cy + dy * 9 - dx * 2),
                ],
                LIGHT if j % 3 == 0 else CORN,
                "#b98334",
            )
        ellipse(d, 25, 16, 7, 7, "#735338", "#80552e")
        ellipse(d, 24, 15, 5, 5, "#8b6337")
        for x, y in [(22, 13), (25, 12), (27, 15), (23, 16), (25, 18), (29, 17), (21, 17)]:
            dot(d, x, y, "#c1914a")
    return im


def rock(d, x, y, r, tone=0):
    colors = [
        ("#53605a", "#78877a", "#a2ac8f", "#c6c7a7"),
        ("#656456", "#8a8a70", "#acac86", "#cfcba2"),
    ][tone % 2]
    pts = [
        (x - r, y - r * 0.22),
        (x - r * 0.94, y - r * 0.49),
        (x - r * 0.43, y - r * 0.84),
        (x + r * 0.3, y - r * 0.91),
        (x + r * 0.77, y - r * 0.69),
        (x + r, y - r * 0.2),
        (x + r * 0.59, y + r * 0.05),
        (x - r * 0.4, y + r * 0.08),
    ]
    poly(d, pts, colors[1], colors[0])
    poly(
        d,
        [pts[1], pts[2], pts[3], pts[4], (x + r * 0.36, y - r * 0.44), (x - r * 0.17, y - r * 0.38)],
        colors[2],
    )
    line(d, [pts[2], (x - r * 0.18, y - r * 0.83), pts[3]], colors[3])
    line(
        d,
        [(x + r * 0.42, y - r * 0.42), (x + r * 0.32, y - r * 0.15), (x + r * 0.16, y - r * 0.05)],
        colors[0],
    )


def meadow():
    w, h = 912, 608
    im = Image.new("RGB", (w, h), "#96b361")
    d = ImageDraw.Draw(im)
    rng = Random(871226)
    # Broad low-contrast meadow zones, made of angular plant clusters with
    # quiet ground through the middle for buildings, acreage, and working roads.
    grass = ["#8da95c", "#93af60", "#96b361", "#9ab564", "#9db868", "#a1ba6b"]
    for i in range(790):
        x, y = rng.randrange(-50, w + 25), rng.randrange(-40, h + 25)
        a, b = rng.randrange(12, 46), rng.randrange(4, 12)
        col = grass[rng.choice([0, 1, 1, 1, 2, 2, 3, 3, 4, 5])]
        curr = [
            (x - a, y - 1),
            (x - a + 4, y - b // 2),
            (x - a * 0.4, y - b // 2),
            (x - a * 0.33, y - b),
            (x + a * 0.25, y - b),
            (x + a * 0.4, y - b * 0.63),
            (x + a * 0.8, y - b * 0.55),
            (x + a, y),
            (x + a * 0.61, y + 2),
            (x + a * 0.5, y + b * 0.6),
            (x - a * 0.25, y + b * 0.75),
            (x - a * 0.35, y + b * 0.5),
            (x - a * 0.72, y + b * 0.4),
        ]
        poly(d, curr, col)
        for j in range(9):
            xx = x + rng.randrange(-a - 2, a + 3)
            yy = y + rng.randrange(-b - 2, b + 3)
            line(d, [(xx, yy), (xx + rng.randrange(2, 8), yy)], col)
    # Herb and wildflower drifts aggregate in patches, instead of white-noise specks.
    for i in range(460):
        x, y = rng.randrange(w), rng.randrange(h)
        flower = i % 10 == 0
        for j in range(rng.randrange(7, 17)):
            xx = x + rng.randrange(-22, 23)
            yy = y + rng.randrange(-9, 10)
            if rng.random() < 0.54:
                line(
                    d,
                    [(xx - 2, yy - 2), (xx, yy), (xx + 2, yy - 3)],
                    rng.choice(["#849e56", "#8ca558", "#a9bc69"]),
                )
                dot(d, xx + 3, yy - 2, "#b1c270")
            else:
                line(d, [(xx, yy), (xx + 3, yy), (xx + 4, yy - 1)], rng.choice(grass))
            if flower and j % 4 == 0:
                col = rng.choice(["#d5cb86", "#e7dca0", "#c4bcd0", "#dfb978"])
                line(d, [(xx, yy), (xx, yy - 3)], "#7b965b")
                line(d, [(xx - 1, yy - 3), (xx + 1, yy - 3)], col)
    # Clover, ox-eye daisies and poppies settle in three small drifts outside
    # the working footprint. Convert survey coordinates to the meadow plate.
    drifts = [
        (241, 82, "#e7e9c3", "#d6ae51"),
        (209, 154, "#c1acd1", "#a58ab5"),
        (322, 153, "#e59469", "#bf6855"),
        (110, 170, "#eee3ac", "#c9a44d"),
        (389, 121, "#c7afcc", "#997fa5"),
    ]
    for ix, (wx, wy, petal, core) in enumerate(drifts):
        x = (wx + 21) * w / 565
        y = (wy + 48) * h / 377
        # Cooler hollows shelter clover; the dry hummocks catch yellow light.
        # Keep the paintings broken at their edges so passing crews remain legible.
        warmth = ["#a3b868", "#a8bb70"] if ix in (0, 2, 3) else ["#8faa62", "#94af67"]
        bank = Random(450 + ix)
        for layer in range(2):
            for tuft in range(8):
                xx = x + bank.randint(-25, 25)
                yy = y + bank.randint(-8, 8)
                width = bank.randint(8, 16)
                height = bank.randint(2, 4)
                poly(
                    d,
                    [
                        (xx - width, yy),
                        (xx - width + 2, yy - 1),
                        (xx - 4, yy - 1),
                        (xx - 1, yy - height),
                        (xx + width - 2, yy - height),
                        (xx + width, yy - 1),
                        (xx + width * 0.6, yy),
                        (xx + 2, yy + height),
                        (xx - 5, yy + height),
                    ],
                    warmth[layer],
                )
        for j in range(28):
            xx = x + rng.triangular(-19, 20, 0)
            yy = y + rng.triangular(-8, 8, 0)
            length = rng.randrange(2, 5)
            line(d, [(xx, yy), (xx - 1, yy - length + 1)], "#718a4f")
            line(d, [(xx, yy), (xx + 2, yy - 2)], "#87974e")
            if j % 3:
                line(d, [(xx - 2, yy - length), (xx + 1, yy - length)], petal)
                dot(d, xx, yy - length - 1, petal)
                dot(d, xx, yy - length, core)
        for j in range(9):
            xx = x + rng.randrange(-26, 27)
            yy = y + rng.randrange(-10, 11)
            line(d, [(xx - 2, yy - 2), (xx, yy), (xx + 2, yy - 4)], "#829a54")

    def creek(y):
        return 49 + 17 * sin(y / 46) + 10 * sin(y / 23 + 1.2) - 19 * sin(y / 108), 21 + 5 * sin(
            y / 65 + 0.6
        )

    ys = list(range(-5, h + 8, 4))
    left = []
    right = []
    for y in ys:
        c, r = creek(y)
        left.append((round(c - r + rng.choice([-1, 0, 0, 1])), y))
        right.append((round(c + r + rng.choice([-1, 0, 0, 1])), y))

    def river(a, b, color):
        poly(d, [(x - a, y) for x, y in left] + [(x + b, y) for x, y in reversed(right)], color)

    river(10, 13, "#799855")
    river(4, 6, "#c1b277")
    river(3, 4, "#8d936c")
    river(0, 1, "#548b82")
    river(-3, -3, "#62a6a0")
    river(-7, -8, "#55949a")
    river(-13, -13, "#508b90")
    for i in range(910):
        yy = rng.randrange(h)
        cx, r = creek(yy)
        xx = cx + rng.uniform(-r + 2, r - 2)
        n = rng.randrange(2, 9)
        color = rng.choice(["#6da8a5", "#579899", "#77b3ab", "#88bfb1"])
        line(d, [(xx, yy), (xx + n, yy)], color)
    # Boulders bend the current; stair-stepped light ripples trace the wakes.
    for yy in [47, 112, 169, 248, 292, 374, 457, 543]:
        cx, r = creek(yy)
        for j in range(rng.randrange(2, 5)):
            xx = cx + rng.uniform(-r, r)
            y = yy + rng.randrange(-7, 8)
            rr = rng.randrange(3, 7)
            line(
                d,
                [(xx - rr - 3, y + 1), (xx - rr + 1, y + 3), (xx + rr - 1, y + 3), (xx + rr + 3, y + 1)],
                "#a7cfb7",
            )
            rock(d, xx, y, rr, j % 2)
    for side in (-1, 1):
        for j in range(98):
            y = rng.randrange(h)
            cx, r = creek(y)
            x = cx + side * (r + rng.randrange(3, 10))
            for i in range(3):
                tx = x + i * 1.7
                line(
                    d,
                    [(tx, y), (tx + rng.randrange(-2, 3), y - rng.randrange(3, 10))],
                    rng.choice(["#587856", "#718b54", "#939b5a"]),
                )
            if j % 6 == 0:
                ellipse(d, x, y - 6, 1, 2, "#94733d")

    def woodland_edge(x, y):
        return (
            x < 10
            or x > 842 + 14 * sin(y / 41)
            or y < 32 + 16 * sin(x / 40)
            or y > 563 + 15 * sin(x / 85)
        )

    # Little banks of fieldstone and fern border the wood. All structures,
    # crop rows and paths in the working clearing belong to the live renderer.
    for _ in range(850):
        x, y = rng.randrange(w), rng.randrange(h)
        if woodland_edge(x, y):
            rock(d, x, y, rng.randrange(2, 9), rng.randrange(2))
    trees = []
    for i in range(238):
        x = rng.randrange(-25, w + 32)
        y = rng.randrange(-22, h + 35)
        cx, r = creek(y)
        if abs(x - cx) < r + 5 or not woodland_edge(x, y):
            continue
        trees.append((x, y, rng.randrange(32, 64), rng.random() < 0.40, rng.randrange(2000)))
    # Offset groves at distinct edges, leaving irregular clearings around the brook.
    for i in range(105):
        x = rng.randrange(-25, w + 25)
        y = rng.choice([rng.randrange(-13, 47), rng.randrange(581, 635)])
        cx, r = creek(y)
        if abs(x - cx) > r + 6:
            trees.append((x, y, rng.randrange(32, 65), rng.random() < 0.47, rng.randrange(2000)))
    for i in range(35):
        x = rng.randrange(860, 950)
        y = rng.randrange(-15, h + 22)
        trees.append((x, y, rng.randrange(35, 66), rng.random() < 0.50, rng.randrange(2000)))
    for x, y, width, conifer, seed in sorted(trees, key=lambda t: t[1]):
        tree = pine(seed) if conifer else oak(seed, seed % 28 == 0)
        if conifer:
            width = round(width * 0.60)
        height = round(tree.height * width / tree.width)
        tree = tree.resize((width, height), Image.Resampling.NEAREST)
        poly(
            d,
            [
                (x - width * 0.31, y),
                (x - width * 0.22, y - 3),
                (x + width * 0.32, y - 4),
                (x + width * 0.53, y),
                (x + width * 0.21, y + 4),
                (x - width * 0.19, y + 3),
            ],
            "#799456",
        )
        im.paste(tree, (round(x - width * 0.5), round(y - height * 0.95)), tree)
    return im


def trimmed(im, margin=1):
    bbox = im.getbbox()
    clipped = im.crop(bbox)
    out = new((clipped.width + 2 * margin, clipped.height + 2 * margin))
    out.paste(clipped, (margin, margin))
    return out


def main():
    for key, build in [
        ("headquarters", headquarters),
        ("barn", barn),
        ("dairy", dairy),
        ("coop", coop),
        ("quarters", quarters),
        ("market", market),
        ("silo", silo),
        ("mill", mill),
        ("oak", oak),
    ]:
        save(trimmed(build()), key)
    save(meadow(), "meadow")
    for key in ["wheat", "corn", "clover", "oats", "barley", "peas", "sunflower", "potatoes"]:
        save(crop_icon(key), "crop-" + key)


if __name__ == "__main__":
    main()
