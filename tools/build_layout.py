"""Measure where each AcroForm field's letter boxes / tick boxes really are.

The template's widget rectangles are only approximately placed, so we render each
page and look for the printed comb (baseline + vertical ticks) near every widget.

Usage: python3 tools/build_layout.py src/forms/<form>/template.pdf > src/forms/<form>/layout.json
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


for page_no, page in enumerate(PdfReader(path).pages):
    dark = np.array(images[page_no].convert("L")) < 110
    height = float(page.mediabox[3])
    for ref in page.get("/Annots") or []:
        a = ref.get_object()
        if a.get("/Subtype") != "/Widget":
            continue
        name = a["/T"]
        x0, y0, x1, y1 = (float(v) for v in a["/Rect"])
        if a["/FT"] == "/Btn":
            out[name] = {"page": page_no, "check": [round((x0 + x1) / 2, 1), round((y0 + y1) / 2, 1)]}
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
