"""Regenerate og-image-square.png and og-image-large.png (same layout as relagrid).

Requires Pillow and a Japanese-capable TrueType font (Meiryo on Windows).
Run: python scripts/make_og_image.py"""

from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

FONT_PATH = r"C:\Windows\Fonts\meiryo.ttc"
FONT_BOLD_PATH = r"C:\Windows\Fonts\meiryob.ttc"
OUT_DIR = Path(__file__).resolve().parent.parent

TITLE = "シーケンス図メーカー"
DESC_LINES = ["誰が誰に、何をしたか。", "時系列の図にする。"]
SUB_LINE = "内容は外部に送信せず、ブラウザだけで作れます"
SQUARE_LINES = ["シーケンス", "図メーカー"]
URL = "minnanosaiban.github.io/sequence-maker"

# 灰色を基本に、色は「問題となる行為」の赤と「対応・判断」の青だけ（js/diagram.js と同じ）
GRAY = "#6b7280"
RED = "#b91c1c"
BLUE = "#1d4ed8"
HEAD = "#e8edf4"
BAR = "#d7dade"


def font(size, bold=False):
    return ImageFont.truetype(FONT_BOLD_PATH if bold else FONT_PATH, size, index=0)


def browser_frame(d):
    x0, y0, x1, y1 = 664, 146, 1144, 486
    d.rounded_rectangle([x0, y0, x1, y1], radius=18, fill="#ffffff", outline="#e5e5e5", width=1)
    d.rounded_rectangle([x0, y0, x1, y0 + 46], radius=18, fill="#f3f3f3")
    d.rectangle([x0, y0 + 28, x1, y0 + 46], fill="#f3f3f3")
    d.line([x0, y0 + 46, x1, y0 + 46], fill="#e5e5e5", width=1)
    for i, c in enumerate(("#ff5f57", "#ffbd2e", "#28c840")):
        cx = x0 + 24 + i * 20
        d.ellipse([cx - 6, y0 + 17, cx + 6, y0 + 29], fill=c)
    d.rounded_rectangle([x0 + 92, y0 + 12, x1 - 24, y0 + 34], radius=11, fill="#ffffff", outline="#e5e5e5", width=1)
    d.text((x0 + 106, y0 + 16), URL, font=font(13), fill="#71717a")
    return x0, y0, x1, y1


def draw_mock(d):
    x0, y0, x1, y1 = browser_frame(d)
    xs = [x0 + 130, x0 + 260, x0 + 390]
    # 登場者の枠と縦の点線
    for x in xs:
        d.rounded_rectangle([x - 52, y0 + 66, x + 52, y0 + 100], radius=8, fill=HEAD)
        d.rounded_rectangle([x - 28, y0 + 79, x + 28, y0 + 87], radius=4, fill=BAR)
        for y in range(y0 + 106, y1 - 18, 12):
            d.line([x, y, x, y + 6], fill=BAR, width=2)
    # (番号, 送り手, 受け手, 色)
    rows = [(1, 0, 1, GRAY), (2, 0, 1, RED), (3, 1, 2, GRAY), (4, 2, 1, BLUE)]
    for i, (number, a, b, color) in enumerate(rows):
        y = y0 + 144 + i * 52
        way = 1 if b > a else -1
        d.ellipse([x0 + 26, y - 13, x0 + 52, y + 13], fill=color)
        d.text((x0 + 39, y), str(number), font=font(13, bold=True), fill="#ffffff", anchor="mm")
        d.ellipse([xs[a] - 5, y - 5, xs[a] + 5, y + 5], fill=color)
        d.line([xs[a], y, xs[b] - 10 * way, y], fill=color, width=3)
        d.polygon([(xs[b] - 2 * way, y), (xs[b] - 16 * way, y - 7), (xs[b] - 16 * way, y + 7)], fill=color)
        mid = (xs[a] + xs[b]) / 2
        d.rounded_rectangle([mid - 34, y - 19, mid + 34, y - 11], radius=4, fill=BAR)


def make_large():
    w, h = 1200, 630
    img = Image.new("RGB", (w, h), "#fafafa")
    d = ImageDraw.Draw(img)

    title_font = font(46, bold=True)
    tb = d.textbbox((0, 0), TITLE, font=title_font)
    desc_font, sub_font = font(26), font(16)
    line_h = 42
    total = (tb[3] - tb[1]) + 28 + line_h * len(DESC_LINES) + 26
    top = (h - total) / 2
    d.text((72, top - tb[1]), TITLE, font=title_font, fill="#0a0a0a")
    ty = top + (tb[3] - tb[1]) + 28
    for t in DESC_LINES:
        d.text((72, ty), t, font=desc_font, fill="#4d4d4d")
        ty += line_h
    d.text((72, ty + 8), SUB_LINE, font=sub_font, fill="#71717a")

    draw_mock(d)
    img.save(OUT_DIR / "og-image-large.png")


def make_square():
    size = 630
    pad_x = 34
    scratch = ImageDraw.Draw(Image.new("RGB", (10, 10)))
    font_size = 260
    while font_size > 10:
        f = font(font_size)
        b1, b2 = (scratch.textbbox((0, 0), line, font=f) for line in SQUARE_LINES)
        if max(b1[2] - b1[0], b2[2] - b2[0]) <= size - 2 * pad_x:
            break
        font_size -= 2
    h1, h2 = b1[3] - b1[1], b2[3] - b2[1]
    gap = round(font_size * 0.35)
    top = (size - (h1 + h2 + gap)) / 2

    img = Image.new("RGB", (size, size), "#000000")
    d = ImageDraw.Draw(img)
    for line, box, y in ((SQUARE_LINES[0], b1, top), (SQUARE_LINES[1], b2, top + h1 + gap)):
        d.text(((size - (box[2] - box[0])) / 2 - box[0], y - box[1]), line, font=f, fill="#ffffff")
    img.save(OUT_DIR / "og-image-square.png")


if __name__ == "__main__":
    make_square()
    make_large()
    print("wrote og-image-square.png, og-image-large.png")
