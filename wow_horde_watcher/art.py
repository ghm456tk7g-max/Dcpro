"""Gezeichnete Grafiken für das Fenster: Stadttor, Vorschaubilder und Programmsymbol.

`python art.py` erzeugt icon.ico neu.
"""

from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

GATE_SIZE = (220, 166)
SCALE = 4  # größer zeichnen und verkleinern, das glättet die Kanten

STONE = "#6b5c4f"
STONE_DARK = "#54473c"
STONE_LIGHT = "#8b7966"
JOINT = "#483c33"
IRON = "#978b80"
IRON_DARK = "#5d544c"
DARKNESS = "#0e0a08"
CRIMSON = "#a5281f"
CRIMSON_DARK = "#7a1a14"
GOLD = "#dba545"


def _s(*values):
    return [round(v * SCALE) for v in values]


def _arch_mask(size, left, right, top, bottom):
    """Rundbogen: Halbkreis oben, gerade Seiten darunter."""
    mask = Image.new("L", size, 0)
    draw = ImageDraw.Draw(mask)
    draw.ellipse(_s(left, top, right, top + right - left), fill=255)
    draw.rectangle(_s(left, top + (right - left) / 2, right, bottom), fill=255)
    return mask


def _glow(size, center, radius, color, strength):
    layer = Image.new("RGBA", size, color + "00")
    x, y = center
    ImageDraw.Draw(layer).ellipse(_s(x - radius, y - radius, x + radius, y + radius),
                                  fill=color + f"{strength:02x}")
    return layer.filter(ImageFilter.GaussianBlur(radius * SCALE * 0.45))


def _bricks(draw, left, right, top, bottom):
    row = 0
    for y in range(top, bottom, 12):
        draw.line(_s(left, y, right, y), fill=JOINT, width=3)
        for x in range(left + (6 if row % 2 else 14), right, 17):
            draw.line(_s(x, y, x, min(y + 12, bottom)), fill=JOINT, width=3)
        row += 1


def _battlements(draw, left, right, top, color, width=10, gap=6):
    x = left
    while x + width <= right + 0.1:
        draw.rectangle(_s(x, top - 9, x + width, top + 1), fill=color)
        draw.line(_s(x, top - 9, x + width, top - 9), fill=STONE_LIGHT, width=5)
        x += width + gap


@lru_cache(maxsize=64)
def gate(opening=0.0, flame=0):
    """Stadttor. opening: 0 = Fallgitter unten, 1 = offen. flame: 0 oder 1 lässt die Fackeln flackern."""
    size = tuple(_s(220, 190))
    image = Image.new("RGBA", size, "#00000000")
    draw = ImageDraw.Draw(image)
    ground = 178

    # Mauer und Türme
    draw.rectangle(_s(54, 66, 166, ground), fill=STONE_DARK)
    _bricks(draw, 58, 162, 66, ground)
    _battlements(draw, 62, 160, 66, STONE_DARK, width=11, gap=6.4)
    for left in (10, 162):
        draw.rectangle(_s(left, 44, left + 48, ground), fill=STONE)
        _bricks(draw, left, left + 48, 56, ground)
        draw.rectangle(_s(left - 4, 38, left + 52, 50), fill=STONE)
        draw.line(_s(left - 4, 50, left + 52, 50), fill=JOINT, width=5)
        _battlements(draw, left - 4, left + 52, 38, STONE, width=12, gap=10)
        # Banner
        middle = left + 24
        draw.polygon(_s(middle - 11, 66, middle + 11, 66, middle + 11, 136, middle, 126, middle - 11, 136),
                     fill=CRIMSON)
        draw.polygon(_s(middle, 66, middle + 11, 66, middle + 11, 136, middle, 126), fill=CRIMSON_DARK)
        draw.rectangle(_s(middle - 14, 63, middle + 14, 67), fill=GOLD)
        draw.polygon(_s(middle, 82, middle + 6, 91, middle, 100, middle - 6, 91), fill=GOLD)

    # Torbogen mit Dunkelheit oder Licht dahinter
    image.paste(Image.new("RGBA", size, STONE_LIGHT), mask=_arch_mask(size, 77, 143, 83, ground))
    opening_mask = _arch_mask(size, 83, 137, 89, ground)
    inside = Image.new("RGBA", size, DARKNESS)
    if opening > 0:
        light = Image.new("RGBA", size, "#e58f33")
        light.alpha_composite(_glow(size, (110, 160), 44, "#fff0bd", 255))
        inside = Image.blend(inside, light, opening)
    inside_draw = ImageDraw.Draw(inside)
    bottom = ground - opening * 74
    for y in range(int(bottom) - 10, 60, -14):
        inside_draw.rectangle(_s(83, y - 1.5, 137, y + 1.5), fill=IRON_DARK)
    for x in range(88, 137, 11):
        inside_draw.rectangle(_s(x - 2, 60, x + 2, bottom - 5), fill=IRON)
        inside_draw.rectangle(_s(x + 0.6, 60, x + 2, bottom - 5), fill=IRON_DARK)
        inside_draw.polygon(_s(x - 2.6, bottom - 6, x + 2.6, bottom - 6, x, bottom), fill=IRON)
    image.paste(inside, mask=opening_mask)

    # Boden und Lichtschein davor
    draw.rounded_rectangle(_s(2, ground, 218, ground + 5), radius=8, fill=STONE_DARK)
    if opening > 0:
        spill = Image.new("RGBA", size, "#ffcf7000")
        ImageDraw.Draw(spill).polygon(_s(84, ground, 136, ground, 156, ground + 12, 64, ground + 12),
                                      fill="#ffcf70" + f"{round(opening * 170):02x}")
        image.alpha_composite(spill.filter(ImageFilter.GaussianBlur(SCALE * 1.5)))

    # Fackeln
    for x in (67.5, 152.5):
        height = 15 if flame else 12
        image.alpha_composite(_glow(size, (x, 104), 17 + flame * 3, "#ffa63d", 120))
        draw.rectangle(_s(x - 1.6, 110, x + 1.6, 126), fill="#2e241d")
        draw.polygon(_s(x - 4, 107, x + 4, 107, x + 2.4, 113, x - 2.4, 113), fill="#2e241d")
        lean = 1.4 if flame else -1.0
        draw.polygon(_s(x - 4, 107, x - 3.4, 102, x + lean, 108 - height, x + 3.4, 102, x + 4, 107), fill="#f08a24")
        draw.polygon(_s(x - 2, 107, x + lean / 2, 109 - height * 0.6, x + 2, 107), fill="#ffe08a")
    return image.crop(_s(0, 190 - GATE_SIZE[1], 220, 190))  # leerer Streifen über den Zinnen


def thumbnail(picture, side, background, border):
    """Referenzbild in einem Rahmen, oder ein leerer Rahmen mit Sucher-Ecken."""
    full = side * SCALE
    frame = Image.new("RGBA", (full, full), "#00000000")
    draw = ImageDraw.Draw(frame)
    draw.rounded_rectangle((0, 0, full - 1, full - 1), radius=6 * SCALE, fill=background, outline=border, width=SCALE)
    if picture is None:
        near, far, arm = full * 0.3, full * 0.7, full * 0.13
        for x, dx in ((near, arm), (far, -arm)):
            for y, dy in ((near, arm), (far, -arm)):
                draw.line((x, y, x + dx, y), fill=border, width=2 * SCALE)
                draw.line((x, y, x, y + dy), fill=border, width=2 * SCALE)
        return frame
    room = full - 8 * SCALE
    factor = room / max(picture.size)
    small = picture.resize([max(1, round(n * factor)) for n in picture.size], Image.LANCZOS)
    frame.paste(small, ((full - small.width) // 2, (full - small.height) // 2))
    return frame


def icon():
    """Programmsymbol: goldener Torbogen mit Fallgitter auf Karmesin."""
    image = Image.new("RGBA", (1024, 1024), "#00000000")
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((24, 24, 1000, 1000), radius=210, fill=CRIMSON_DARK)
    draw.rounded_rectangle((24, 24, 1000, 960), radius=210, fill=CRIMSON)
    for box, color in (((212, 180, 812, 780), GOLD), ((312, 280, 712, 680), "#2a0d0a")):
        left, top, right, _ = box
        draw.ellipse(box, fill=color)
        draw.rectangle((left, (top + box[3]) // 2, right, 836), fill=color)
    for x in (412, 512, 612):
        draw.rectangle((x - 24, 300, x + 24, 760), fill=GOLD)
        draw.polygon((x - 34, 756, x + 34, 756, x, 826), fill=GOLD)
    for y in (450, 620):
        draw.rectangle((312, y - 20, 712, y + 20), fill=GOLD)
    return image


if __name__ == "__main__":
    icon().save(Path(__file__).with_name("icon.ico"), sizes=[(n, n) for n in (16, 24, 32, 48, 64, 128, 256)])
