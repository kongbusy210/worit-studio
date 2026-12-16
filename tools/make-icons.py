#!/usr/bin/env python3
"""워릿 스튜디오 PWA 아이콘 생성기.

파스텔 라벤더 → 핑크 그라데이션 배경에 흰색 'W' 마크와 반짝이를 그립니다.
결과물: icons/icon-192.png, icons/icon-512.png, icons/icon-maskable-512.png,
        icons/apple-touch-icon.png, icons/icon.svg
"""
import math
import os

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "icons")
os.makedirs(OUT, exist_ok=True)

FONT_BOLD = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"

LAV = (185, 165, 251)
MID = (214, 178, 250)
PINK = (249, 168, 212)
CREAM = (255, 246, 226)


def gradient(size):
    """대각선 라벤더→핑크 그라데이션."""
    w = h = size
    img = Image.new("RGB", (w, h), LAV)
    px = img.load()
    for y in range(h):
        for x in range(w):
            t = (x / (w - 1) * 0.55 + y / (h - 1) * 0.45)
            if t < 0.5:
                k = t / 0.5
                c = tuple(round(LAV[i] + (MID[i] - LAV[i]) * k) for i in range(3))
            else:
                k = (t - 0.5) / 0.5
                c = tuple(round(MID[i] + (PINK[i] - MID[i]) * k) for i in range(3))
            px[x, y] = c
    return img


def glow(img, size):
    """좌상단 크림빛 소프트 글로우 + 우하단 라벤더 음영."""
    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    r = int(size * 0.72)
    d.ellipse([-int(size * 0.30), -int(size * 0.34), -int(size * 0.30) + r, -int(size * 0.34) + r],
              fill=CREAM + (110,))
    layer = layer.filter(ImageFilter.GaussianBlur(size * 0.10))
    img.paste(layer, (0, 0), layer)

    layer2 = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d2 = ImageDraw.Draw(layer2)
    r2 = int(size * 0.90)
    d2.ellipse([size - int(r2 * 0.72), size - int(r2 * 0.72), size + int(r2 * 0.55), size + int(r2 * 0.55)],
               fill=(139, 124, 246, 70))
    layer2 = layer2.filter(ImageFilter.GaussianBlur(size * 0.12))
    img.paste(layer2, (0, 0), layer2)
    return img


def sparkle(d, cx, cy, r, fill=(255, 255, 255, 235)):
    """네 갈래 반짝이."""
    pts = []
    for i in range(8):
        ang = math.pi / 2 * (i / 2)
        rad = r if i % 2 == 0 else r * 0.26
        pts.append((cx + math.cos(ang - math.pi / 2) * rad, cy + math.sin(ang - math.pi / 2) * rad))
    d.polygon(pts, fill=fill)


def mark(size, scale=1.0, maskable=False):
    img = gradient(size).convert("RGBA")
    img = glow(img, size)

    # 중앙 카드(살짝 밝은 원) — 마스커블에서는 안전 영역 안쪽에만
    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    pad = size * (0.20 if maskable else 0.13)
    d.rounded_rectangle([pad, pad, size - pad, size - pad],
                        radius=size * 0.26, fill=(255, 255, 255, 46))
    layer = layer.filter(ImageFilter.GaussianBlur(size * 0.012))
    img.alpha_composite(layer)

    d2 = ImageDraw.Draw(img)
    font_size = int(size * (0.50 if maskable else 0.60) * scale)
    font = ImageFont.truetype(FONT_BOLD, font_size)
    text = "W"
    bbox = d2.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    tx = (size - tw) / 2 - bbox[0]
    ty = (size - th) / 2 - bbox[1] - size * 0.01
    # 그림자
    shadow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ds = ImageDraw.Draw(shadow)
    ds.text((tx + size * 0.008, ty + size * 0.018), text, font=font, fill=(101, 83, 224, 120))
    shadow = shadow.filter(ImageFilter.GaussianBlur(size * 0.018))
    img.alpha_composite(shadow)
    d2 = ImageDraw.Draw(img)
    d2.text((tx, ty), text, font=font, fill=(255, 255, 255, 255))

    # 반짝이 두 개 (브랜드 마크와 같은 자리)
    sparkle(d2, size * 0.775, size * 0.235, size * (0.070 if maskable else 0.082))
    sparkle(d2, size * 0.845, size * 0.335, size * (0.036 if maskable else 0.042),
            fill=(255, 248, 226, 225))
    return img


def rounded(img, radius_ratio=0.22):
    size = img.size[0]
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size - 1, size - 1],
                                           radius=size * radius_ratio, fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    return out


def main():
    # 일반 아이콘 (둥근 모서리, 바깥 투명)
    for px in (192, 512):
        img = rounded(mark(px))
        img.save(os.path.join(OUT, f"icon-{px}.png"), optimize=True)
    # 마스커블 (전체 채움, 안전 영역 안쪽에 마크)
    mark(512, maskable=True).convert("RGB").save(os.path.join(OUT, "icon-maskable-512.png"), optimize=True)
    # 애플 터치 아이콘 (iOS가 직접 마스킹)
    mark(180, scale=1.02).convert("RGB").save(os.path.join(OUT, "apple-touch-icon.png"), optimize=True)
    # 파비콘용 SVG
    svg = open(os.path.join(HERE, "icon-template.svg"), encoding="utf-8").read()
    with open(os.path.join(OUT, "icon.svg"), "w", encoding="utf-8") as f:
        f.write(svg)
    print("done ->", os.path.abspath(OUT))


if __name__ == "__main__":
    main()
