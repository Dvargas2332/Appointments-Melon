"""Generate Melon's Play Store artwork from the app's own logo design.

Requires Pillow. Run from any directory:
    python apps/app/store-assets/make_store_assets.py
"""
from __future__ import annotations

import math
import os
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageOps

HERE = Path(__file__).resolve().parent
APP = HERE.parent

INK = "#12382B"
MINT = "#9DD6AD"
FLESH = "#C6E9D3"
LEAF = "#5FA874"
STEM = "#5B7A62"


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    path = r"C:\Windows\Fonts\segoeuib.ttf" if bold else r"C:\Windows\Fonts\segoeui.ttf"
    try:
        return ImageFont.truetype(path, size)
    except OSError:
        return ImageFont.truetype(r"C:\Windows\Fonts\arialbd.ttf" if bold else r"C:\Windows\Fonts\arial.ttf", size)


def vgradient(size: tuple[int, int], top: str, bottom: str) -> Image.Image:
    w, h = size
    c1 = Image.new("RGB", (1, h))
    a = tuple(int(top[i : i + 2], 16) for i in (1, 3, 5))
    b = tuple(int(bottom[i : i + 2], 16) for i in (1, 3, 5))
    for y in range(h):
        t = y / max(1, h - 1)
        c1.putpixel((0, y), tuple(round(a[k] * (1 - t) + b[k] * t) for k in range(3)))
    return c1.resize(size).convert("RGBA")


def rotated_ellipse(canvas: Image.Image, center: tuple[int, int], width: int, height: int, angle: float, fill: str) -> None:
    width, height = round(width), round(height)
    tile = Image.new("RGBA", (width + 8, height + 8), (0, 0, 0, 0))
    d = ImageDraw.Draw(tile)
    d.ellipse((4, 4, width + 3, height + 3), fill=fill)
    tile = tile.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True)
    canvas.alpha_composite(tile, (round(center[0] - tile.width / 2), round(center[1] - tile.height / 2)))


def melon_layer(size: int, center: tuple[int, int], r: int) -> Image.Image:
    """The same melon motif used by components/MelonLogo.tsx, with more detail."""
    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    cx, cy = center
    # Soft shadow behind the fruit.
    sh = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    sd.ellipse((cx - r, cy - r + r * 0.045, cx + r, cy + r + r * 0.045), fill=(23, 93, 66, 54))
    from PIL import ImageFilter

    sh = sh.filter(ImageFilter.GaussianBlur(r * 0.05))
    layer = Image.alpha_composite(layer, sh)
    d = ImageDraw.Draw(layer)
    # Stem and leaf sit behind the rind.
    sw = r * 0.095
    d.rounded_rectangle(
        (cx - sw / 2, cy - r - r * 0.24, cx + sw / 2, cy - r + r * 0.14),
        radius=sw / 2,
        fill=STEM + "FF",
    )
    rotated_ellipse(layer, (round(cx + r * 0.23), round(cy - r + r * 0.035)), r * 0.41, r * 0.205, 27, LEAF + "FF")
    d = ImageDraw.Draw(layer)
    # Rind.
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=MINT + "FF", outline="#FFFFFF", width=round(r * 0.055))
    fr = r * 0.79
    d.ellipse((cx - fr, cy - fr, cx + fr, cy + fr), fill=FLESH + "FF", outline="#7FC79A", width=round(r * 0.035))
    # White segment stripes clipped to the flesh.
    stripes = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    sdraw = ImageDraw.Draw(stripes)
    width = max(2, round(r * 0.024))
    for angle in range(0, 180, 45):
        a = math.radians(angle)
        dx, dy = math.cos(a) * fr * 1.1, math.sin(a) * fr * 1.1
        sdraw.line((cx - dx, cy - dy, cx + dx, cy + dy), fill=(255, 255, 255, 175), width=width)
    mask = Image.new("L", (size, size), 0)
    md = ImageDraw.Draw(mask)
    inset = r * 0.075
    md.ellipse((cx - fr + inset, cy - fr + inset, cx + fr - inset, cy + fr - inset), fill=255)
    stripes.putalpha(ImageChops.multiply(stripes.getchannel("A"), mask))
    layer = Image.alpha_composite(layer, stripes)
    # Seeds in a relaxed diagonal.
    for dx, dy, pw, ph, rot in [
        (-0.25, -0.24, 0.082, 0.14, 29),
        (0.23, -0.08, 0.082, 0.14, -25),
        (-0.12, 0.23, 0.082, 0.14, 21),
        (0.27, 0.25, 0.078, 0.13, -32),
    ]:
        rotated_ellipse(layer, (round(cx + r * dx), round(cy + r * dy)), round(r * pw), round(r * ph), rot, "#438E65FF")
    return layer


def make_icon_master() -> Image.Image:
    s = 2048
    bg = vgradient((s, s), "#F5FCF7", "#B8E8CB")
    deco = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    dd = ImageDraw.Draw(deco)
    dd.ellipse((-430, -480, 860, 800), fill=(255, 255, 255, 68))
    dd.ellipse((1560, 1570, 2440, 2420), fill=(73, 173, 119, 26))
    dd.ellipse((1600, 60, 2040, 500), fill=(255, 255, 255, 70))
    bg = Image.alpha_composite(bg, deco)
    melon = melon_layer(s, (1024, 1084), 710)
    return Image.alpha_composite(bg, melon).convert("RGB").resize((1024, 1024), Image.Resampling.LANCZOS)


def make_foreground() -> Image.Image:
    # Android adaptive foreground: transparent, with a wide safe margin.
    s = 2048
    layer = melon_layer(s, (1024, 1070), 610)
    return layer.resize((1024, 1024), Image.Resampling.LANCZOS)


def write_splash(master: Image.Image) -> None:
    # White portrait splash with a centered Melon mark, matching the in-app brand.
    w, h = 1284, 2778
    im = Image.new("RGB", (w, h), "#FAFDFB")
    icon = master.resize((390, 390), Image.Resampling.LANCZOS)
    im.paste(icon, ((w - 390) // 2, (h - 390) // 2 - 40))
    d = ImageDraw.Draw(im)
    title = font(102, True)
    bbox = d.textbbox((0, 0), "Melon", font=title)
    d.text(((w - (bbox[2] - bbox[0])) / 2, (h + 390) // 2 - 60), "Melon", font=title, fill=INK)
    sub = font(34)
    txt = "Agenda tus citas"
    b2 = d.textbbox((0, 0), txt, font=sub)
    d.text(((w - (b2[2] - b2[0])) / 2, (h + 390) // 2 + 100), txt, font=sub, fill="#4B6158")
    im.save(APP / "assets" / "splash.png", optimize=True)


def make_feature(master: Image.Image) -> None:
    w, h = 1024, 500
    hd = 2
    W, H = w * hd, h * hd
    im = vgradient((W, H), "#0E5F49", "#20936D")
    deco = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    dd = ImageDraw.Draw(deco)
    dd.ellipse((-580, -680, 850, 750), fill=(255, 255, 255, 17))
    dd.ellipse((1780, 530, 2400, 1150), fill=(255, 255, 255, 15))
    dd.ellipse((1830, -300, 2360, 230), fill=(255, 250, 208, 22))
    im = Image.alpha_composite(im, deco).convert("RGBA")
    # Brand mark.
    mark = master.resize((128, 128), Image.Resampling.LANCZOS).convert("RGBA")
    mask = Image.new("L", (128, 128), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, 127, 127), 28, fill=255)
    mark.putalpha(mask)
    im.alpha_composite(mark, (112, 70))
    d = ImageDraw.Draw(im)
    d.text((268, 76), "Melon", font=font(82 * hd, True), fill="#FFFFFF")
    d.multiline_text((112, 262), "Tu agenda,\nmás simple.", font=font(84 * hd, True), fill="#FFFFFF", spacing=4)
    d.multiline_text((120, 718), "Citas en línea para negocios\ny sus clientes.", font=font(64 * hd // 2), fill="#D6F1E1", spacing=8)
    # A real Melon screen inside a rounded phone-card on the right.
    shot_path = Path(os.environ.get("TEMP", str(HERE))) / "melon-shot-home.png"
    if shot_path.exists():
        shot = Image.open(shot_path).convert("RGB")
        shot = ImageOps.fit(shot, (342 * hd, 608 * hd), method=Image.Resampling.LANCZOS)
        corner = 36 * hd
        smask = Image.new("L", shot.size, 0)
        ImageDraw.Draw(smask).rounded_rectangle((0, 0, shot.width - 1, shot.height - 1), corner, fill=255)
        # Drop shadow.
        sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        ImageDraw.Draw(sh).rounded_rectangle((1320 + 14, 80 + 22, 1320 + shot.width + 14, 80 + shot.height + 22), corner, fill=(0, 32, 22, 130))
        from PIL import ImageFilter

        sh = sh.filter(ImageFilter.GaussianBlur(24 * hd))
        im = Image.alpha_composite(im, sh)
        im.paste(shot, (1320, 80), smask)
        # Soft border around the screenshot.
        d = ImageDraw.Draw(im)
        d.rounded_rectangle((1320, 80, 1320 + shot.width - 1, 80 + shot.height - 1), corner, outline=(255, 255, 255, 130), width=4 * hd)
    im.convert("RGB").resize((w, h), Image.Resampling.LANCZOS).save(HERE / "feature-graphic-1024x500.png", optimize=True)


def main() -> None:
    HERE.mkdir(parents=True, exist_ok=True)
    master = make_icon_master()
    master.save(HERE / "icon-master-1024.png", optimize=True)
    master.resize((512, 512), Image.Resampling.LANCZOS).save(HERE / "icon-512.png", optimize=True)
    fg = make_foreground()
    fg.save(HERE / "adaptive-foreground-1024.png", optimize=True)
    make_feature(master)
    # Optional: update the native Android launcher assets in this repo.
    if "--update-app" in os.sys.argv:
        master.save(APP / "assets" / "icon.png", optimize=True)
        fg.save(APP / "assets" / "adaptive-icon.png", optimize=True)
        write_splash(master)
        res = APP / "android" / "app" / "src" / "main" / "res"
        if res.exists():
            legacy = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
            foreground = {"mdpi": 108, "hdpi": 162, "xhdpi": 216, "xxhdpi": 324, "xxxhdpi": 432}
            for bucket, px in legacy.items():
                path = res / f"mipmap-{bucket}"
                if not path.exists():
                    continue
                icon = master.resize((px, px), Image.Resampling.LANCZOS)
                icon.save(path / "ic_launcher.webp", "WEBP", quality=92)
                # Round icons are masked by the launcher; use a centered circular crop.
                round_icon = Image.new("RGBA", (px, px), (0, 0, 0, 0))
                cmask = Image.new("L", (px, px), 0)
                ImageDraw.Draw(cmask).ellipse((0, 0, px - 1, px - 1), fill=255)
                round_icon.paste(icon, (0, 0), cmask)
                round_icon.save(path / "ic_launcher_round.webp", "WEBP", quality=92)
                fpx = foreground[bucket]
                fg.resize((fpx, fpx), Image.Resampling.LANCZOS).save(path / "ic_launcher_foreground.webp", "WEBP", lossless=True)
            colors = res / "values" / "colors.xml"
            if colors.exists():
                txt = colors.read_text(encoding="utf-8")
                txt = txt.replace('<color name="iconBackground">#ffffff</color>', '<color name="iconBackground">#EAF8EF</color>')
                colors.write_text(txt, encoding="utf-8")


if __name__ == "__main__":
    main()
