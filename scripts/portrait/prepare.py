"""Prepare the two clay silhouettes and the alpha-matted studio portrait.

Run from any directory with: python scripts/portrait/prepare.py
Build dependencies: Pillow, NumPy, SciPy. Intermediate maps use a top-left origin.
"""

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps
from scipy import ndimage


ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / ".hero-work"
ASSETS = ROOT / "public" / "hero"
PROOFS = ROOT / "proofs" / "hero"
SOURCES = {
    "photo": ROOT / "Black-and-White Studio Portrait with Sunglasses.png",
    "front": ROOT / "Blank-faced clay bust with sunglasses.png",
    "side": ROOT / "Left-facing clay bust with sunglasses.png",
}
CLAY_SIZE = (1200, 896)


def largest(mask):
    labels, count = ndimage.label(mask, structure=np.ones((3, 3), bool))
    if not count:
        raise ValueError("No connected foreground")
    sizes = np.bincount(labels.ravel())
    return labels == (1 + np.argmax(sizes[1:]))


def prepare_clay(name):
    # Removing the white side margins keeps both reference cameras at the
    # same uniform pixel scale. The head and shoulders stay in frame.
    rgb = ImageOps.fit(Image.open(SOURCES[name]).convert("RGB"), CLAY_SIZE,
                       method=Image.Resampling.LANCZOS)
    gray = np.asarray(rgb.convert("L"))
    mask = largest(gray < 226)
    # The base ends in a long, sharp, dark-to-light transition. The softer
    # contact shadow below it shares some edge pixels with the bust.
    gray_i = gray.astype(np.int16)
    strong_edge = (gray_i[1:] - gray_i[:-1] > 32) & mask[:-1]
    search_y = round(len(gray) * 0.92)
    edge_row = search_y + np.argmax(strong_edge[search_y:].sum(axis=1))
    mask[edge_row + 1:] = False
    mask = ndimage.binary_fill_holes(largest(mask))
    Image.fromarray(mask.astype("uint8") * 255).save(WORK / f"{name}-mask.png")
    rgb.save(WORK / f"{name}.png")
    return rgb, Image.fromarray(mask.astype("uint8") * 255)


def prepare_portrait():
    rgb = Image.open(SOURCES["photo"]).convert("RGB")
    gray = np.asarray(rgb.convert("L")).astype(np.float32)
    # This studio backdrop measures 0–1. Keep anything measurably above
    # it, including weak hair filaments within a few pixels of the subject.
    background_ceiling = np.percentile(gray[:, : rgb.width // 8], 99.99)
    weak = gray > background_ceiling
    padded = np.pad(weak, ((6, 6), (6, 6)), mode="edge")
    joined = ndimage.binary_closing(padded, iterations=3)
    silhouette = ndimage.binary_fill_holes(largest(joined))[6:-6, 6:-6]
    # The bottom crop is open. Bridge any narrow gaps inside the junction
    # of the dark beard, neck and dark collar, including exterior-connected ones.
    for y in range(round(rgb.height * 0.62), round(rgb.height * 0.81)):
        occupied = np.flatnonzero(silhouette[y])
        if occupied.size:
            silhouette[y, occupied[0]:occupied[-1] + 1] = True

    core = ndimage.distance_transform_edt(silhouette)
    nearby = ndimage.distance_transform_edt(~silhouette) < 6
    # A local foreground estimate preserves the sub-pixel coverage of
    # dark-on-black strands. Recover their straight RGB before WebP encoding.
    local_foreground = ndimage.maximum_filter(gray, size=5)
    coverage = np.clip((gray - background_ceiling) /
                       np.maximum(local_foreground - background_ceiling, 1), 0, 1)
    alpha = np.maximum(coverage * weak * nearby, np.clip((core - 0.75) / 2.6, 0, 1))
    alpha = ndimage.gaussian_filter(alpha, 0.32)
    alpha[alpha < 1 / 255] = 0
    alpha[core > 4] = 1
    opaque = alpha >= 0.5
    enclosed = ndimage.binary_fill_holes(opaque) & ~opaque
    collar = slice(round(rgb.height * 0.62), round(rgb.height * 0.81))
    alpha[collar] = np.where(enclosed[collar], 1, alpha[collar])
    # Where the subject meets the bottom of the photograph there is no
    # background beneath it. Replicate the penultimate interior pixels.
    alpha[-1] = np.maximum(alpha[-1], np.minimum(alpha[-2], silhouette[-1]))
    alpha8 = np.rint(alpha * 255).astype("uint8")
    matte = Image.fromarray(alpha8)
    matte.save(WORK / "photo-mask.png")
    pixels = np.asarray(rgb).astype(np.float32)
    straight = pixels / np.maximum(alpha[..., None], 1 / 32)
    straight[alpha8 == 0] = 0
    portrait = Image.fromarray(np.clip(np.rint(straight), 0, 255).astype("uint8"))
    portrait.putalpha(matte)
    portrait.save(ASSETS / "portrait.webp", method=6, quality=94, alpha_quality=100)
    return portrait.convert("RGB"), matte


def font(size):
    for name in ("segoeui.ttf", "DejaVuSans.ttf", "Arial.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    return ImageFont.load_default(size=size)


def contact_sheet(items, title, filename, *, is_depth=False):
    cell_w, cell_h = 412, 332
    gap, margin = 14, 24
    sheet = Image.new("RGB", (margin * 2 + cell_w * 3 + gap * 2, 430), "#151517")
    draw = ImageDraw.Draw(sheet)
    draw.text((margin, 12), title, fill="#f0eff1", font=font(24))
    for n, (rgb, mask, label) in enumerate(items):
        x = margin + n * (cell_w + gap)
        y = 54
        # Show roughly the same subject height across the three panels.
        box = mask.getbbox()
        pad = round((box[3] - box[1]) * 0.045)
        box = (max(0, box[0] - pad), max(0, box[1] - pad),
               min(mask.width, box[2] + pad), min(mask.height, box[3] + pad))
        item = rgb.crop(box).convert("RGBA")
        if not is_depth:
            item.putalpha(mask.crop(box))
        item.thumbnail((cell_w - 14, cell_h - 4), Image.Resampling.LANCZOS)
        if is_depth:
            panel = Image.new("RGB", (cell_w, cell_h), "#252527")
        else:
            yy, xx = np.indices((cell_h, cell_w))
            checks = ((xx // 14 + yy // 14) % 2)[..., None]
            panel = Image.fromarray((checks * 5 + np.array([57, 57, 62])).astype("uint8"))
        panel.paste(item, ((cell_w - item.width) // 2, (cell_h - item.height) // 2), item)
        sheet.paste(panel, (x, y))
        draw.text((x, y + cell_h + 7), label, font=font(16), fill="#c7c5ca")
    sheet.save(PROOFS / filename, quality=93, subsampling=0)


def main():
    for directory in (WORK, ASSETS, PROOFS):
        directory.mkdir(parents=True, exist_ok=True)
    front = prepare_clay("front")
    side = prepare_clay("side")
    photo = prepare_portrait()
    contact_sheet([(*photo, "Studio portrait"), (*front, "Front silhouette"),
                   (*side, "Left profile silhouette")],
                  "Cut-outs", "01-cutouts.jpg")
    for name in SOURCES:
        mask = Image.open(WORK / f"{name}-mask.png")
        print(f"{name}: {mask.size}, foreground bounds {mask.getbbox()}")


if __name__ == "__main__":
    main()
