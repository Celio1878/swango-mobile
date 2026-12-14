#!/usr/bin/env python3
"""Brand & Store Visual Assets Generator for SwanGo (com.aldeon.swango).

Generates runtime Expo app assets under ../assets/:
  - icon.png (1024x1024, opaque RGBA for iOS & fallback)
  - adaptive-icon.png (1024x1024, transparent foreground safe-zoned for Android)
  - android-icon-monochrome.png (1024x1024, white monochrome adaptive mask)
  - splash-icon.png (1024x1024, centered brand mark on transparent background)
  - favicon.png (192x192)

Generates Google Play Store graphics under ./store-assets/google-play/:
  - app-icon-512.png (512x512)
  - feature-graphic.png (1024x500)
"""

from __future__ import annotations

import os
from PIL import Image, ImageDraw, ImageFilter, ImageFont

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MOBILE_DIR = os.path.dirname(BASE_DIR)
ASSETS_DIR = os.path.join(MOBILE_DIR, "assets")
GOOGLE_PLAY_DIR = os.path.join(BASE_DIR, "google-play")
WEB_ICON_PATH = os.path.abspath(
    os.path.join(MOBILE_DIR, "..", "..", "app", "public", "swango", "icon.png")
)

os.makedirs(ASSETS_DIR, exist_ok=True)
os.makedirs(GOOGLE_PLAY_DIR, exist_ok=True)

BG_OBSIDIAN = (5, 9, 12)
BG_SLATE = (11, 18, 24)
EMERALD = (16, 185, 129)
CYAN = (6, 182, 212)
AMBER = (245, 158, 11)
TEXT_LIGHT = (248, 250, 252)
TEXT_MUTED = (148, 163, 184)

FONT_BOLD = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/TTF/DejaVuSans-Bold.ttf",
]
FONT_REG = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/TTF/DejaVuSans.ttf",
]


def _pick_font(candidates: list[str], size: int):
    for p in candidates:
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


def _draw_vector_swan(size: int = 1024, monochrome: bool = False) -> Image.Image:
    """Crisp geometric emerald-and-gold low-poly swan fallback."""
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    s = size / 1024.0

    def pt(x: float, y: float) -> tuple[float, float]:
        return (x * s, y * s)

    neck_color = (255, 255, 255, 255) if monochrome else (24, 212, 148, 255)
    wing_color = (255, 255, 255, 235) if monochrome else (16, 185, 129, 255)
    facet_color = (255, 255, 255, 215) if monochrome else (6, 150, 110, 255)
    beak_color = (255, 255, 255, 255) if monochrome else (245, 178, 36, 255)

    # Geometric swan facets
    d.polygon([pt(450, 140), pt(590, 155), pt(675, 275), pt(540, 315), pt(400, 220)], fill=neck_color)
    d.polygon([pt(400, 220), pt(540, 315), pt(380, 420), pt(280, 340)], fill=wing_color)
    d.polygon([pt(280, 340), pt(380, 420), pt(410, 560), pt(295, 510)], fill=facet_color)
    d.polygon([pt(295, 510), pt(410, 560), pt(635, 690), pt(530, 820), pt(335, 675)], fill=wing_color)
    d.polygon([pt(410, 560), pt(595, 605), pt(675, 865), pt(530, 820)], fill=neck_color)
    d.polygon([pt(625, 305), pt(790, 515), pt(680, 440), pt(580, 360)], fill=beak_color)
    return img


def _extract_foreground_from_web_icon(size: int = 1024) -> tuple[Image.Image, Image.Image, Image.Image]:
    """Load web icon.png if available; return (full_opaque, foreground_transparent, monochrome)."""
    if os.path.exists(WEB_ICON_PATH):
        base = Image.open(WEB_ICON_PATH).convert("RGBA").resize((size, size), Image.Resampling.LANCZOS)
        # Extract bright swan mark against dark obsidian background
        fg = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        mono = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        src_px = base.load()
        fg_px = fg.load()
        mono_px = mono.load()
        for y in range(size):
            for x in range(size):
                r, g, b, _ = src_px[x, y]
                lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
                chroma = max(r, g, b) - min(r, g, b)
                # Keep jewel-toned emerald/gold/cyan swan facets; fade dark background cleanly
                if lum > 78 or chroma > 52:
                    alpha = min(255, int(max(0.0, (max(lum - 62, chroma - 42)) * 6.5)))
                    fg_px[x, y] = (r, g, b, alpha)
                    mono_px[x, y] = (255, 255, 255, alpha)
        return base.convert("RGB"), fg, mono

    fg = _draw_vector_swan(size, monochrome=False)
    mono = _draw_vector_swan(size, monochrome=True)
    bg = Image.new("RGBA", (size, size), (*BG_OBSIDIAN, 255))
    full = Image.alpha_composite(bg, fg).convert("RGB")
    return full, fg, mono


def _safe_zone_pad(img: Image.Image, target_size: int = 1024, ratio: float = 0.68) -> Image.Image:
    inner = int(target_size * ratio)
    resized = img.resize((inner, inner), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    offset = (target_size - inner) // 2
    canvas.paste(resized, (offset, offset), resized)
    return canvas


def build_feature_graphic(fg_icon: Image.Image) -> Image.Image:
    w, h = 1024, 500
    canvas = Image.new("RGBA", (w, h), (*BG_OBSIDIAN, 255))
    draw = ImageDraw.Draw(canvas)
    for y in range(h):
        t = y / (h - 1)
        col = tuple(int(BG_OBSIDIAN[i] + (BG_SLATE[i] - BG_OBSIDIAN[i]) * t) for i in range(3))
        draw.line([(0, y), (w, y)], fill=(*col, 255))

    # Subtle ambient glow behind the swan mark
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([50, 40, 430, 420], fill=(*EMERALD, 45))
    gd.ellipse([640, 120, 990, 470], fill=(*CYAN, 30))
    glow = glow.filter(ImageFilter.GaussianBlur(48))
    canvas = Image.alpha_composite(canvas, glow)
    draw = ImageDraw.Draw(canvas)

    # Telemetry rings accent on far right (clear of text)
    cx, cy = 890, 250
    for radius, color, width in [(115, (*EMERALD, 135), 9), (86, (*CYAN, 125), 8), (58, (*AMBER, 135), 7)]:
        draw.arc([cx - radius, cy - radius, cx + radius, cy + radius], start=-90, end=205, fill=color, width=width)

    mark = fg_icon.resize((250, 250), Image.Resampling.LANCZOS)
    canvas.paste(mark, (78, 125), mark)

    f_title = _pick_font(FONT_BOLD, 64)
    f_sub = _pick_font(FONT_BOLD, 24)
    f_tag = _pick_font(FONT_REG, 19)

    draw.text((356, 132), "SwanGo", font=f_title, fill=TEXT_LIGHT)
    draw.text((356, 218), "Personal Finance & B3 Telemetry", font=f_sub, fill=EMERALD)
    draw.text((356, 260), "Cashflow • Can I Buy? • DARF • Quant", font=f_tag, fill=TEXT_MUTED)

    # Status pill (subtle dark emerald pill, crisp border & padding)
    draw.rounded_rectangle([356, 316, 650, 360], radius=18, fill=(14, 52, 40, 220), outline=(16, 185, 129, 200), width=2)
    draw.text((378, 328), "LOCAL-FIRST • ZERO MOCK", font=_pick_font(FONT_BOLD, 16), fill=(110, 231, 183, 255))

    return canvas.convert("RGB")


def main():
    full_icon, fg_icon, mono_icon = _extract_foreground_from_web_icon(1024)

    full_icon.save(os.path.join(ASSETS_DIR, "icon.png"), "PNG")
    _safe_zone_pad(fg_icon, 1024, 0.72).save(os.path.join(ASSETS_DIR, "adaptive-icon.png"), "PNG")
    _safe_zone_pad(mono_icon, 1024, 0.72).save(os.path.join(ASSETS_DIR, "android-icon-monochrome.png"), "PNG")
    _safe_zone_pad(fg_icon, 1024, 0.65).save(os.path.join(ASSETS_DIR, "splash-icon.png"), "PNG")
    full_icon.resize((192, 192), Image.Resampling.LANCZOS).save(os.path.join(ASSETS_DIR, "favicon.png"), "PNG")

    full_icon.resize((512, 512), Image.Resampling.LANCZOS).save(
        os.path.join(GOOGLE_PLAY_DIR, "app-icon-512.png"), "PNG"
    )
    build_feature_graphic(fg_icon).save(os.path.join(GOOGLE_PLAY_DIR, "feature-graphic.png"), "PNG")
    print("Generated SwanGo mobile & store assets successfully.")


if __name__ == "__main__":
    main()
