"""Render a PDF page with a coordinate grid (points, origin bottom-left, as in layout.json).

For templates without form fields, read positions off this image.
Usage: python3 packages/importer/tools/grid.py template.pdf <page, from 1> out.png [x0 y0 x1 y1]   (optional crop, in points)
"""
import sys

from pdf2image import convert_from_path
from PIL import ImageDraw

path, page, out = sys.argv[1], int(sys.argv[2]), sys.argv[3]
S = 3
im = convert_from_path(path, dpi=72 * S, first_page=page, last_page=page)[0].convert("RGB")
d = ImageDraw.Draw(im)
w, h = im.size[0] / S, im.size[1] / S
for x in range(0, int(w), 10):
    d.line([(x * S, 0), (x * S, h * S)], fill=(255, 0, 0) if x % 50 == 0 else (255, 205, 205))
for y in range(0, int(h), 10):
    d.line([(0, (h - y) * S), (w * S, (h - y) * S)], fill=(0, 0, 255) if y % 50 == 0 else (205, 205, 255))
for x in range(0, int(w), 50):
    for y in range(0, int(h), 50):
        d.text((x * S + 2, (h - y) * S + 1), f"{x},{y}", fill=(0, 110, 0))
if len(sys.argv) > 4:
    x0, y0, x1, y1 = map(float, sys.argv[4:8])
    im = im.crop((int(x0 * S), int((h - y1) * S), int(x1 * S), int((h - y0) * S)))
im.save(out)
