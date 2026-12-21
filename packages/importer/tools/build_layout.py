"""Measure where each AcroForm field's letter boxes / tick boxes really are.

The template's widget rectangles are only approximately placed, so we render each
page and look for the printed comb (baseline + vertical ticks) near every widget.

Usage: python3 packages/importer/tools/build_layout.py packages/forms/forms/<form>/template.pdf > packages/forms/forms/<form>/layout.json
Needs: pypdf, pdf2image (poppler), numpy
"""
import json
import sys

import numpy as np
from pdf2image import convert_from_path
from pypdf import PdfReader

SCALE = 4  # pixels per point
# Dotted / plain lines that detection can't measure: baseline read off the page by hand.
BASELINES = {"Text31": 741.3, "Text60": 280.3, "Text111": 691.4, "Text151": 49.8}
# Boxes whose dotted shadow still confuses detection: aligned with the rest of their column.
CENTERS = {"Check Box69": (41.4, 280.8), "Check Box70": (173.5, 280.8)}
path = sys.argv[1]
images = convert_from_path(path, dpi=72 * SCALE)
out = {}


def runs(flags):
    """[(start, end)] of consecutive truthy entries."""
    res, start = [], None
    for i, f in enumerate(list(flags) + [False]):
        if f and start is None:
            start = i
        elif not f and start is not None:
            res.append((start, i))
            start = None
    return res


def solid(black):
    """Keep only strokes at least 3px thick (drops the dotted shadows of scanned pages)."""
    def shifted(a, combine):
        p = np.pad(a, 1)
        h, w = a.shape
        return combine.reduce([p[r:r + h, c:c + w] for r in range(3) for c in range(3)])
    return shifted(shifted(black, np.logical_and), np.logical_or)


def shape_center(light, cx, cy):
    """Centre (px) and tick half-size (pt) for the inside of the box/diamond/hexagon printed around (cx, cy)."""
    limit = 14 * SCALE  # a bigger region means we leaked outside the shape
    offsets = sorted(((dx, dy) for dx in range(-20, 21, 2) for dy in range(-20, 21, 2)), key=lambda o: o[0] ** 2 + o[1] ** 2)
    for dx, dy in offsets:
        start = (int(cy) + dy, int(cx) + dx)
        if not light[start]:
            continue
        seen, todo = {start}, [start]
        while todo:
            r, c = todo.pop()
            if abs(r - start[0]) > limit * 1.5 or abs(c - start[1]) > limit * 1.5:
                break
            for q in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
                if q not in seen and light[q]:
                    seen.add(q)
                    todo.append(q)
        else:
            rows, cols = [q[0] for q in seen], [q[1] for q in seen]
            h, w = max(rows) - min(rows) + 1, max(cols) - min(cols) + 1
            if 7 * SCALE <= h <= limit * 1.5 and 7 * SCALE <= w <= limit * 1.5:
                return (min(cols) + max(cols) + 1) / 2, (min(rows) + max(rows) + 1) / 2, 2.8 if len(seen) < 0.65 * w * h else 4  # diamonds are tighter
    return None


for page_no, page in enumerate(PdfReader(path).pages):
    gray = np.array(images[page_no].convert("L"))
    dark, light = gray < 110, gray >= 50  # `light` ignores the grey drop shadows
    unhatched = ~solid(~light)
    height = float(page.mediabox[3])
    for ref in page.get("/Annots") or []:
        a = ref.get_object()
        if a.get("/Subtype") != "/Widget":
            continue
        name = a["/T"]
        x0, y0, x1, y1 = (float(v) for v in a["/Rect"])
        if a["/FT"] == "/Btn":
            cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
            at = cx * SCALE, (height - cy) * SCALE
            found = shape_center(unhatched, *at) or shape_center(light, *at)
            size = 4
            if found:
                size = found[2]
                cx, cy = found[0] / SCALE, height - found[1] / SCALE
            else:
                print(f"{name}: shape not found, using the widget centre", file=sys.stderr)
            cx, cy = CENTERS.get(name, (cx, cy))
            out[name] = {"page": page_no, "check": [round(cx, 1), round(cy, 1), size]}
            continue
        entry = {"page": page_no, "x": round(x0, 1), "y": round(y0 + 2.5, 1), "w": round(x1 - x0, 1)}
        # Baseline: the longest dark row close to the widget's bottom edge.
        left, right = int((x0 + 3) * SCALE), int((x1 - 3) * SCALE)
        mid = (height - y0) * SCALE
        rows = range(int(mid - 6 * SCALE), int(mid + 5 * SCALE))
        cover = {r: dark[r, left:right].mean() for r in rows}
        best = max(cover.values())
        if best > 0.9:
            base = min(r for r in rows if cover[r] > 0.9)  # top edge of the line
            entry["y"] = round(height - base / SCALE, 1)
            a_, b_ = int((x0 - 8) * SCALE), int((x1 + 8) * SCALE)
            strip = dark[base - int(3 * SCALE): base - 2, a_:b_].mean(axis=0) > 0.85
            ticks = [(a_ + (s + e) / 2) / SCALE for s, e in runs(strip) if e - s <= 6]
            # Keep only ticks lying on a regular ~14-15pt grid.
            chain = []
            for t in ticks:
                if not chain or 12.5 < t - chain[-1] < 17:
                    chain.append(t)
                elif len(chain) < 2:
                    chain = [t]
            if len(chain) >= 2:
                # Label text can hide the outermost ticks; extend the grid to the widget edges.
                pitch = (chain[-1] - chain[0]) / (len(chain) - 1)
                first, n = chain[0], len(chain) - 1
                while first - x0 > 0.7 * pitch:
                    first, n = first - pitch, n + 1
                while x1 - (first + n * pitch) > 0.7 * pitch:
                    n += 1
                entry.update(x=round(first, 1), w=round(n * pitch, 1), cells=n)
        entry["y"] = BASELINES.get(name, entry["y"])
        out[name] = entry

print("{\n" + ",\n".join(f"  {json.dumps(k)}: {json.dumps(v)}" for k, v in out.items()) + "\n}")
