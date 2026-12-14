"""Shrink dish photos that are too big for phones to download quickly.

Turns phone photos the right way up (EXIF), scales them to at most 1200 px on the long side
and re-saves JPEGs at quality 82 (only photos over 1200 px or 500 KB). Small photos are left alone. Run by the menu workflow.
"""
import glob, os
from PIL import Image, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAX_SIDE, MAX_BYTES = 1200, 500_000
for path in sorted(glob.glob(os.path.join(ROOT, "www", "img", "dishes", "*"))):
    ext = os.path.splitext(path)[1].lower()
    if ext not in (".jpg", ".jpeg", ".png", ".webp"):
        continue
    size = os.path.getsize(path)
    with Image.open(path) as im:
        big = max(im.size) > MAX_SIDE
        if not big and size <= MAX_BYTES:
            continue
        im = ImageOps.exif_transpose(im)
        im.thumbnail((MAX_SIDE, MAX_SIDE))
        if ext in (".jpg", ".jpeg"):
            im.convert("RGB").save(path, "JPEG", quality=82, optimize=True, progressive=True)
        elif ext == ".webp":
            im.save(path, "WEBP", quality=82)
        else:
            im.save(path, "PNG", optimize=True)
    print(f"{os.path.basename(path)}: {size // 1024} KB -> {os.path.getsize(path) // 1024} KB")
