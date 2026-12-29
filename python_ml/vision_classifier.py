"""
Trainable Python Vision & Apparel Attribute Classifier for D-Zone (`python_ml`).
Analyzes product photographs using foreground segmentation, HSV color clustering,
texture/sheen/edge weave features, aspect silhouette, and online-trained centroids
persisted to `data/vision_model_state.json`.
Suggests: color (+ hex swatch), clothType/subCategory, fabric/weave, pattern,
category, suggestedTitle, suggestedDescription, and sizing options.
"""
from __future__ import annotations

import base64
import io
import json
import math
import os
import re
import struct
import zlib
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

DATA_DIR = Path(__file__).resolve().parent / "data"
VISION_STATE_FILE = DATA_DIR / "vision_model_state.json"

# Standard fashion & commerce HSV color prototypes:
# (name, hex, hue_deg [0-360], sat [0-1], val [0-1], achromatic)
COLOR_PROTOTYPES: List[Tuple[str, str, float, float, float, bool]] = [
    ("Pure White", "#F8FAFC", 0.0, 0.04, 0.96, True),
    ("Ivory Cream", "#F5EFE6", 38.0, 0.14, 0.94, False),
    ("Silver Grey", "#94A3B8", 215.0, 0.10, 0.65, True),
    ("Charcoal Grey", "#475569", 215.0, 0.12, 0.36, True),
    ("Jet Black", "#171514", 20.0, 0.10, 0.11, True),
    ("Crimson Red", "#B91C1C", 0.0, 0.85, 0.73, False),
    ("Coral Red", "#EF4444", 6.0, 0.74, 0.92, False),
    ("Maroon", "#7F1D1D", 356.0, 0.78, 0.45, False),
    ("Wine Burgundy", "#6D1B3B", 336.0, 0.74, 0.42, False),
    ("Blush Pink", "#F472B6", 332.0, 0.48, 0.92, False),
    ("Magenta Rose", "#DB2777", 332.0, 0.82, 0.82, False),
    ("Peach", "#FDBA74", 27.0, 0.48, 0.95, False),
    ("Saffron Orange", "#EA580C", 22.0, 0.92, 0.88, False),
    ("Rust Terracotta", "#C2410C", 18.0, 0.86, 0.72, False),
    ("Mustard Yellow", "#CA8A04", 44.0, 0.88, 0.78, False),
    ("Turmeric Gold", "#EAB308", 48.0, 0.90, 0.90, False),
    ("Lemon Yellow", "#FACC15", 52.0, 0.78, 0.96, False),
    ("Olive Green", "#65A30D", 82.0, 0.72, 0.56, False),
    ("Sage Mint", "#6EE7B7", 152.0, 0.44, 0.85, False),
    ("Emerald Green", "#059669", 158.0, 0.84, 0.58, False),
    ("Bottle Green", "#064E3B", 162.0, 0.86, 0.31, False),
    ("Teal Turquoise", "#0D9488", 174.0, 0.82, 0.58, False),
    ("Sky Blue", "#38BDF8", 200.0, 0.68, 0.92, False),
    ("Royal Blue", "#1D4ED8", 224.0, 0.85, 0.82, False),
    ("Navy Blue", "#1E3A8A", 224.0, 0.78, 0.48, False),
    ("Indigo Denim", "#3730A3", 242.0, 0.70, 0.60, False),
    ("Lavender Lilac", "#C084FC", 272.0, 0.46, 0.94, False),
    ("Purple Plum", "#7E22CE", 276.0, 0.82, 0.72, False),
    ("Beige Sand", "#D6C5B3", 32.0, 0.22, 0.82, False),
    ("Camel Tan", "#B47B48", 30.0, 0.56, 0.68, False),
    ("Coffee Brown", "#5C3A21", 26.0, 0.64, 0.36, False),
]

COLOR_HEX_MAP: Dict[str, str] = {name: hx for name, hx, _, _, _, _ in COLOR_PROTOTYPES}

# Feature indices in 12D visual descriptor vector:
# [0] sheen (0-1): specular highlights / glossy brightness contrast
# [1] edge_energy (0-1): local high-frequency texture / weave / knit / print variation
# [2] zari_gold (0-1): metallic gold/amber accent ratio adjacent to base color
# [3] hue_spread (0-1): pattern / print / multicolor entropy
# [4] aspect_hw (0-2.5 scaled to 0-1 via /2.2): foreground bounding-box height / width
# [5] border_band (0-1): horizontal top/bottom contrasting band contrast (saree border / hem)
# [6] sat_mean (0-1): mean foreground saturation
# [7] val_mean (0-1): mean foreground brightness
# [8] indigo_ratio (0-1): denim/indigo hue occupancy
# [9] red_maroon_ratio (0-1): crimson/maroon/magenta ethnic hue occupancy
# [10] soft_gradient (0-1): smooth drape transition fraction
# [11] symmetry_lr (0-1): left-right foreground silhouette symmetry

CLOTH_TO_SUBCATEGORY: Dict[str, str] = {
    "Saree": "Sarees",
    "Kurta / Kurti Set": "Kurtas & Sets",
    "T-Shirt": "T-Shirts",
    "Shirt": "Shirts",
    "Dress / Gown": "Dresses",
    "Denim Jeans": "Jeans & Denim",
    "Jacket / Blazer": "Jackets & Winterwear",
    "Dupatta / Shawl": "Dupattas & Stoles",
    "Trousers / Palazzo": "Trousers & Pants",
    "Lehenga": "Lehengas",
    "Sweater / Knitwear": "Winterwear & Knitwear",
}

DEFAULT_FABRIC_PROTOTYPES: Dict[str, List[float]] = {
    # [sheen, edge_energy, zari_gold, hue_spread, aspect_hw, border_band, sat_mean, val_mean, indigo_ratio, red_maroon_ratio, soft_gradient, symmetry_lr]
    "Banarasi Silk":     [0.72, 0.56, 0.68, 0.34, 0.62, 0.72, 0.76, 0.52, 0.05, 0.55, 0.44, 0.72],
    "Pure Silk":         [0.80, 0.34, 0.30, 0.24, 0.60, 0.42, 0.68, 0.62, 0.06, 0.42, 0.68, 0.74],
    "Cotton":            [0.20, 0.38, 0.04, 0.22, 0.54, 0.18, 0.42, 0.70, 0.08, 0.18, 0.55, 0.78],
    "Rayon":             [0.44, 0.32, 0.06, 0.45, 0.62, 0.22, 0.55, 0.60, 0.08, 0.24, 0.70, 0.75],
    "Denim":             [0.14, 0.66, 0.02, 0.14, 0.72, 0.12, 0.52, 0.38, 0.78, 0.02, 0.28, 0.80],
    "Georgette / Chiffon": [0.36, 0.22, 0.12, 0.38, 0.66, 0.24, 0.46, 0.76, 0.05, 0.20, 0.82, 0.72],
    "Linen":             [0.16, 0.54, 0.02, 0.16, 0.55, 0.14, 0.24, 0.74, 0.06, 0.08, 0.42, 0.80],
    "Wool Knit":         [0.12, 0.74, 0.01, 0.22, 0.52, 0.20, 0.36, 0.46, 0.10, 0.12, 0.24, 0.82],
    "Velvet":            [0.58, 0.28, 0.18, 0.15, 0.60, 0.24, 0.72, 0.26, 0.05, 0.48, 0.72, 0.74],
}

DEFAULT_CLOTH_PROTOTYPES: Dict[str, List[float]] = {
    "Saree":              [0.64, 0.48, 0.62, 0.36, 0.66, 0.74, 0.70, 0.56, 0.05, 0.48, 0.52, 0.68],
    "Kurta / Kurti Set":  [0.34, 0.40, 0.16, 0.42, 0.68, 0.36, 0.54, 0.62, 0.08, 0.30, 0.60, 0.82],
    "T-Shirt":            [0.18, 0.30, 0.01, 0.18, 0.48, 0.12, 0.44, 0.58, 0.10, 0.14, 0.62, 0.86],
    "Shirt":              [0.24, 0.38, 0.01, 0.24, 0.52, 0.16, 0.36, 0.72, 0.12, 0.08, 0.56, 0.86],
    "Dress / Gown":       [0.42, 0.34, 0.12, 0.44, 0.78, 0.26, 0.52, 0.64, 0.06, 0.26, 0.68, 0.82],
    "Denim Jeans":        [0.14, 0.64, 0.02, 0.14, 0.76, 0.12, 0.54, 0.38, 0.80, 0.02, 0.28, 0.82],
    "Jacket / Blazer":    [0.28, 0.52, 0.02, 0.16, 0.50, 0.18, 0.34, 0.32, 0.18, 0.10, 0.40, 0.84],
    "Dupatta / Shawl":    [0.48, 0.44, 0.38, 0.40, 0.44, 0.58, 0.60, 0.66, 0.06, 0.34, 0.64, 0.72],
    "Sweater / Knitwear": [0.12, 0.72, 0.01, 0.24, 0.48, 0.22, 0.38, 0.48, 0.10, 0.14, 0.26, 0.84],
}


def _now_utc_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def _default_vision_state() -> Dict[str, Any]:
    color_centroids: Dict[str, Dict[str, Any]] = {}
    for name, hx, h, s, v, ach in COLOR_PROTOTYPES:
        rad = math.radians(h)
        color_centroids[name] = {
            "hex": hx,
            "achromatic": ach,
            "count": 1,
            "vec": [
                round(math.cos(rad) * s, 4),
                round(math.sin(rad) * s, 4),
                round(s, 4),
                round(v, 4),
            ],
        }
    fabric_centroids = {
        k: {"count": 8, "vec": list(v)} for k, v in DEFAULT_FABRIC_PROTOTYPES.items()
    }
    cloth_centroids = {
        k: {"count": 8, "vec": list(v)} for k, v in DEFAULT_CLOTH_PROTOTYPES.items()
    }
    return {
        "engine": "DORA Python 3 Vision HSV + Texture Prototype Classifier",
        "trained_samples": len(DEFAULT_FABRIC_PROTOTYPES) * 2 + len(DEFAULT_CLOTH_PROTOTYPES) * 2,
        "last_trained_at": _now_utc_iso(),
        "color_centroids": color_centroids,
        "fabric_centroids": fabric_centroids,
        "cloth_centroids": cloth_centroids,
        "recent_vision_events": [],
    }


def load_vision_state() -> Dict[str, Any]:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not VISION_STATE_FILE.exists():
        state = _default_vision_state()
        save_vision_state(state)
        return state
    try:
        raw = json.loads(VISION_STATE_FILE.read_text(encoding="utf-8"))
        if not isinstance(raw, dict):
            return _default_vision_state()
        defaults = _default_vision_state()
        for key in ("engine", "trained_samples", "last_trained_at", "color_centroids", "fabric_centroids", "cloth_centroids", "recent_vision_events"):
            raw.setdefault(key, defaults[key])
        return raw
    except Exception:
        return _default_vision_state()


def save_vision_state(state: Dict[str, Any]) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    tmp = VISION_STATE_FILE.with_suffix(".tmp")
    tmp.write_text(json.dumps(state, ensure_ascii=True, indent=2), encoding="utf-8")
    os.replace(tmp, VISION_STATE_FILE)


def _decode_base64_image(raw_input: str) -> bytes:
    text = (raw_input or "").strip()
    if text.startswith("data:") and "," in text:
        text = text.split(",", 1)[1]
    text = re.sub(r"\s+", "", text)
    if not text:
        raise ValueError("Empty image payload.")
    return base64.b64decode(text)


def _pure_python_decode_png(raw: bytes) -> Optional[Tuple[int, int, List[Tuple[int, int, int]]]]:
    """Minimal stdlib PNG decoder fallback for non-PIL runtimes."""
    if not raw.startswith(b"\x89PNG\r\n\x1a\n"):
        return None
    pos = 8
    w = h = 0
    bit_depth = color_type = 0
    idat = bytearray()
    while pos + 8 <= len(raw):
        length = struct.unpack(">I", raw[pos:pos + 4])[0]
        ctype = raw[pos + 4:pos + 8]
        chunk = raw[pos + 8:pos + 8 + length]
        pos += 12 + length
        if ctype == b"IHDR" and len(chunk) >= 13:
            w, h, bit_depth, color_type = struct.unpack(">IIBB", chunk[:10])
        elif ctype == b"IDAT":
            idat.extend(chunk)
        elif ctype == b"IEND":
            break
    if w <= 0 or h <= 0 or bit_depth != 8 or color_type not in (2, 6):
        return None
    bpp = 3 if color_type == 2 else 4
    try:
        decomp = zlib.decompress(bytes(idat))
    except Exception:
        return None
    stride = w * bpp
    if len(decomp) < h * (stride + 1):
        return None
    pixels: List[Tuple[int, int, int]] = []
    prev_row = bytearray(stride)
    idx = 0
    for _ in range(h):
        ftype = decomp[idx]
        idx += 1
        row = bytearray(decomp[idx:idx + stride])
        idx += stride
        if ftype == 1:
            for i in range(bpp, stride):
                row[i] = (row[i] + row[i - bpp]) & 0xFF
        elif ftype == 2:
            for i in range(stride):
                row[i] = (row[i] + prev_row[i]) & 0xFF
        elif ftype == 3:
            for i in range(stride):
                left = row[i - bpp] if i >= bpp else 0
                row[i] = (row[i] + ((left + prev_row[i]) >> 1)) & 0xFF
        elif ftype == 4:
            for i in range(stride):
                a = row[i - bpp] if i >= bpp else 0
                b = prev_row[i]
                c = prev_row[i - bpp] if i >= bpp else 0
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                row[i] = (row[i] + pr) & 0xFF
        prev_row = row
        for x in range(w):
            off = x * bpp
            pixels.append((row[off], row[off + 1], row[off + 2]))
    return w, h, pixels


def _load_rgb_grid(raw_bytes: bytes, target: int = 64) -> Tuple[int, int, List[List[Tuple[int, int, int]]]]:
    try:
        from PIL import Image  # type: ignore
        img = Image.open(io.BytesIO(raw_bytes))
        if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
            rgba = img.convert("RGBA")
            bg = Image.new("RGBA", rgba.size, (250, 249, 247, 255))
            img = Image.alpha_composite(bg, rgba).convert("RGB")
        else:
            img = img.convert("RGB")
        orig_w, orig_h = img.size
        resized = img.resize((target, target), Image.Resampling.BILINEAR)
        flat = list(resized.getdata())
        grid = [flat[r * target:(r + 1) * target] for r in range(target)]
        return orig_w, orig_h, grid
    except ImportError:
        pass

    decoded = _pure_python_decode_png(raw_bytes)
    if decoded:
        w, h, flat = decoded
        grid: List[List[Tuple[int, int, int]]] = []
        for ty in range(target):
            sy = min(h - 1, int(ty * h / target))
            row: List[Tuple[int, int, int]] = []
            for tx in range(target):
                sx = min(w - 1, int(tx * w / target))
                row.append(flat[sy * w + sx])
            grid.append(row)
        return w, h, grid

    raise ValueError("Unable to decode product image format. Please upload JPG, PNG, or WebP.")


def _rgb_to_hsv(r: int, g: int, b: int) -> Tuple[float, float, float]:
    rf, gf, bf = r / 255.0, g / 255.0, b / 255.0
    mx = max(rf, gf, bf)
    mn = min(rf, gf, bf)
    df = mx - mn
    if df < 1e-6:
        h = 0.0
    elif mx == rf:
        h = (60.0 * ((gf - bf) / df) + 360.0) % 360.0
    elif mx == gf:
        h = (60.0 * ((bf - rf) / df) + 120.0) % 360.0
    else:
        h = (60.0 * ((rf - gf) / df) + 240.0) % 360.0
    s = 0.0 if mx < 1e-6 else df / mx
    return h, s, mx


def _hue_diff_deg(h1: float, h2: float) -> float:
    d = abs(h1 - h2) % 360.0
    return min(d, 360.0 - d)


def _extract_image_signals(raw_bytes: bytes) -> Dict[str, Any]:
    orig_w, orig_h, grid = _load_rgb_grid(raw_bytes, target=64)
    size = len(grid)

    # 1. Estimate backdrop color from perimeter ring (outer 4 pixels)
    border_hsv: List[Tuple[float, float, float]] = []
    border_rgb: List[Tuple[int, int, int]] = []
    for y in range(size):
        for x in range(size):
            if y < 4 or y >= size - 4 or x < 4 or x >= size - 4:
                rgb = grid[y][x]
                border_rgb.append(rgb)
                border_hsv.append(_rgb_to_hsv(*rgb))

    bg_r = sum(c[0] for c in border_rgb) / max(1, len(border_rgb))
    bg_g = sum(c[1] for c in border_rgb) / max(1, len(border_rgb))
    bg_b = sum(c[2] for c in border_rgb) / max(1, len(border_rgb))
    _, bg_s, bg_v = _rgb_to_hsv(int(bg_r), int(bg_g), int(bg_b))
    backdrop_neutral_light = bg_v > 0.78 and bg_s < 0.22
    backdrop_neutral_dark = bg_v < 0.16 and bg_s < 0.22

    fg_mask = [[False] * size for _ in range(size)]
    fg_pixels: List[Tuple[int, int, int, float, float, float]] = []
    center_pixels: List[Tuple[int, int, int, float, float, float]] = []

    for y in range(size):
        for x in range(size):
            r, g, b = grid[y][x]
            h, s, v = _rgb_to_hsv(r, g, b)
            in_center = 10 <= y < size - 10 and 10 <= x < size - 10
            if in_center:
                center_pixels.append((r, g, b, h, s, v))
            dist_bg = math.sqrt((r - bg_r) ** 2 + (g - bg_g) ** 2 + (b - bg_b) ** 2)
            is_bg = False
            if backdrop_neutral_light and v > 0.85 and s < 0.14 and dist_bg < 48:
                is_bg = True
            elif backdrop_neutral_dark and v < 0.14 and s < 0.18 and dist_bg < 42:
                is_bg = True
            elif dist_bg < 24 and not in_center:
                is_bg = True

            if not is_bg:
                fg_mask[y][x] = True
                fg_pixels.append((r, g, b, h, s, v))

    # Fallback to center region if full frame looks uniform (e.g. solid white shirt swatch)
    if len(fg_pixels) < 180:
        fg_pixels = center_pixels
        for y in range(10, size - 10):
            for x in range(10, size - 10):
                fg_mask[y][x] = True

    # 2. Foreground bounding box aspect & symmetry
    ys = [y for y in range(size) for x in range(size) if fg_mask[y][x]]
    xs = [x for y in range(size) for x in range(size) if fg_mask[y][x]]
    min_y, max_y = (min(ys), max(ys)) if ys else (8, size - 8)
    min_x, max_x = (min(xs), max(xs)) if xs else (8, size - 8)
    fg_h = max(1, max_y - min_y + 1)
    fg_w = max(1, max_x - min_x + 1)
    aspect_hw = min(1.0, (fg_h / fg_w) / 2.2)

    sym_matches = 0
    sym_total = 0
    for y in range(min_y, max_y + 1):
        for x in range(size // 2):
            m_left = fg_mask[y][x]
            m_right = fg_mask[y][size - 1 - x]
            if m_left or m_right:
                sym_total += 1
                if m_left == m_right:
                    sym_matches += 1
    symmetry_lr = (sym_matches / sym_total) if sym_total > 0 else 0.75

    # 3. Texture, edge energy, specular sheen, border bands & zari gold accent
    diffs: List[float] = []
    sheen_hits = 0
    soft_hits = 0
    zari_gold_hits = 0
    indigo_hits = 0
    red_maroon_hits = 0

    hue_bins = [0] * 36
    sat_vals: List[float] = []
    val_vals: List[float] = []

    fg_set_coords = [(y, x) for y in range(1, size - 1) for x in range(1, size - 1) if fg_mask[y][x]]
    for y, x in fg_set_coords:
        r, g, b = grid[y][x]
        h, s, v = _rgb_to_hsv(r, g, b)
        sat_vals.append(s)
        val_vals.append(v)

        r2, g2, b2 = grid[y][x + 1]
        r3, g3, b3 = grid[y + 1][x]
        d = (abs(r - r2) + abs(g - g2) + abs(b - b2) + abs(r - r3) + abs(g - g3) + abs(b - b3)) / (6.0 * 255.0)
        diffs.append(d)
        if d < 0.045:
            soft_hits += 1
        if v > 0.80 and s > 0.18 and d > 0.03:
            sheen_hits += 1
        if 32.0 <= h <= 56.0 and s >= 0.36 and v >= 0.52:
            zari_gold_hits += 1
        if 208.0 <= h <= 258.0 and s >= 0.25 and 0.14 <= v <= 0.68:
            indigo_hits += 1
        if (h >= 322.0 or h <= 14.0) and s >= 0.32:
            red_maroon_hits += 1
        if s >= 0.16 and 0.10 <= v <= 0.95:
            hue_bins[int(h // 10.0) % 36] += 1

    n_fg = max(1, len(fg_set_coords))
    edge_energy = min(1.0, (sum(diffs) / len(diffs)) * 5.2) if diffs else 0.35
    soft_gradient = soft_hits / n_fg
    sheen = min(1.0, (sheen_hits / n_fg) * 3.8)
    zari_gold = min(1.0, (zari_gold_hits / n_fg) * 5.0)
    indigo_ratio = indigo_hits / n_fg
    red_maroon_ratio = red_maroon_hits / n_fg
    sat_mean = sum(sat_vals) / max(1, len(sat_vals))
    val_mean = sum(val_vals) / max(1, len(val_vals))

    hue_bins_coarse = [sum(hue_bins[i * 3:(i + 1) * 3]) for i in range(12)]
    total_chrom = max(1, sum(hue_bins_coarse))
    entropy = 0.0
    for c in hue_bins_coarse:
        if c > 0:
            p = c / total_chrom
            entropy -= p * math.log2(p)
    hue_spread = min(1.0, entropy / math.log2(12))

    # Bottom / top 20% horizontal contrast band (classic saree pallu/border or skirt hem)
    band_top_h = max(1, fg_h // 5)
    top_fg = [grid[y][x] for y in range(min_y, min(max_y + 1, min_y + band_top_h)) for x in range(min_x, max_x + 1) if fg_mask[y][x]]
    bot_fg = [grid[y][x] for y in range(max(min_y, max_y - band_top_h + 1), max_y + 1) for x in range(min_x, max_x + 1) if fg_mask[y][x]]
    mid_fg = [grid[y][x] for y in range(min_y + band_top_h, max(min_y + band_top_h + 1, max_y - band_top_h + 1)) for x in range(min_x, max_x + 1) if fg_mask[y][x]]
    border_band = 0.20
    if bot_fg and mid_fg:
        br = sum(c[0] for c in bot_fg) / len(bot_fg)
        bgc = sum(c[1] for c in bot_fg) / len(bot_fg)
        bb = sum(c[2] for c in bot_fg) / len(bot_fg)
        mr = sum(c[0] for c in mid_fg) / len(mid_fg)
        mg = sum(c[1] for c in mid_fg) / len(mid_fg)
        mb = sum(c[2] for c in mid_fg) / len(mid_fg)
        band_dist = math.sqrt((br - mr) ** 2 + (bgc - mg) ** 2 + (bb - mb) ** 2) / 255.0
        border_band = min(1.0, band_dist * 2.1)

    # 4. Dominant + Secondary Color clustering across foreground pixels
    fg_vecs = []
    chrom_pixels = [(r, g, b, h, s, v) for (r, g, b, h, s, v) in fg_pixels if s >= 0.16 and 0.10 <= v <= 0.96]
    # Use chromatic pixels if at least 22% of foreground is chromatic; else achromatic (white/cream/grey/black)
    color_sample = chrom_pixels if len(chrom_pixels) >= max(24, int(0.22 * len(fg_pixels))) else fg_pixels

    # Weight dominant chromatic hue cluster around the 10-deg modal hue bin so zari/accents don't shift primary hue
    if color_sample is chrom_pixels and chrom_pixels:
        best_bin = max(range(36), key=lambda i: hue_bins[i])
        best_center_deg = best_bin * 10.0 + 5.0
        modal_cluster = [px for px in chrom_pixels if _hue_diff_deg(px[3], best_center_deg) <= 22.0]
        if len(modal_cluster) >= 12:
            color_sample = modal_cluster

    dom_cos = sum(math.cos(math.radians(px[3])) * px[4] for px in color_sample) / max(1, len(color_sample))
    dom_sin = sum(math.sin(math.radians(px[3])) * px[4] for px in color_sample) / max(1, len(color_sample))
    dom_s = sum(px[4] for px in color_sample) / max(1, len(color_sample))
    dom_v = sum(px[5] for px in color_sample) / max(1, len(color_sample))
    dom_h = (math.degrees(math.atan2(dom_sin, dom_cos)) + 360.0) % 360.0

    secondary_hue_name: Optional[str] = None
    if zari_gold >= 0.24 and not (32.0 <= dom_h <= 58.0):
        secondary_hue_name = "Gold"

    feature_vec = [
        round(sheen, 4),
        round(edge_energy, 4),
        round(zari_gold, 4),
        round(hue_spread, 4),
        round(aspect_hw, 4),
        round(border_band, 4),
        round(sat_mean, 4),
        round(val_mean, 4),
        round(indigo_ratio, 4),
        round(red_maroon_ratio, 4),
        round(soft_gradient, 4),
        round(symmetry_lr, 4),
    ]

    return {
        "origWidth": orig_w,
        "origHeight": orig_h,
        "domColorVec": [round(dom_cos, 4), round(dom_sin, 4), round(dom_s, 4), round(dom_v, 4)],
        "domHsv": (dom_h, dom_s, dom_v),
        "secondaryAccent": secondary_hue_name,
        "featureVec": feature_vec,
        "signals": {
            "sheen": round(sheen, 3),
            "edgeEnergy": round(edge_energy, 3),
            "zariGold": round(zari_gold, 3),
            "hueSpread": round(hue_spread, 3),
            "aspectHW": round(fg_h / max(1, fg_w), 2),
            "borderBand": round(border_band, 3),
            "indigoRatio": round(indigo_ratio, 3),
        },
    }


def _score_color_centroids(
    state: Dict[str, Any],
    dom_vec: List[float],
    dom_hsv: Tuple[float, float, float],
) -> List[Tuple[str, float, str]]:
    centroids = state.get("color_centroids") or {}
    _, s_in, v_in = dom_hsv
    is_input_achromatic = s_in < 0.16 or v_in < 0.13
    ranked: List[Tuple[str, float, str]] = []
    for name, info in centroids.items():
        vec = info.get("vec") or [0, 0, 0, 0.5]
        ach = bool(info.get("achromatic"))
        # Weighted Euclidean in (cosH*S, sinH*S, S, V)
        dx = dom_vec[0] - float(vec[0])
        dy = dom_vec[1] - float(vec[1])
        ds = dom_vec[2] - float(vec[2])
        dv = dom_vec[3] - float(vec[3])
        dist = math.sqrt(dx * dx * 1.6 + dy * dy * 1.6 + ds * ds * 0.9 + dv * dv * 1.1)
        if is_input_achromatic != ach:
            dist += 0.35
        score = max(0.05, round(math.exp(-dist * 2.1), 4))
        ranked.append((name, score, str(info.get("hex") or COLOR_HEX_MAP.get(name, "#64748B"))))
    ranked.sort(key=lambda x: x[1], reverse=True)
    return ranked


def _score_prototype_map(
    centroids: Dict[str, Dict[str, Any]],
    feat_vec: List[float],
) -> List[Tuple[str, float]]:
    # Weighted distance matching 12D visual texture/shape vector
    weights = [1.25, 1.35, 1.45, 0.95, 1.10, 1.30, 0.85, 0.85, 1.55, 1.05, 0.95, 0.70]
    ranked: List[Tuple[str, float]] = []
    for label, info in centroids.items():
        vec = info.get("vec") or []
        if len(vec) != len(feat_vec):
            continue
        sq = 0.0
        for i, w in enumerate(weights):
            d = feat_vec[i] - float(vec[i])
            sq += w * d * d
        dist = math.sqrt(sq / sum(weights))
        prob = max(0.05, round(math.exp(-dist * 3.6), 4))
        ranked.append((label, prob))
    ranked.sort(key=lambda x: x[1], reverse=True)
    return ranked


def _has_word(text: str, kw: str) -> bool:
    return bool(re.search(rf"\b{re.escape(kw)}\b", text))


def _apply_filename_soft_prior(
    cloth_scores: List[Tuple[str, float]],
    fabric_scores: List[Tuple[str, float]],
    file_name: str,
) -> Tuple[List[Tuple[str, float]], List[Tuple[str, float]], Optional[str], Optional[str], Optional[str], bool]:
    fn = re.sub(r"[-_./]+", " ", (file_name or "").lower())
    cloth_map = {k: v for k, v in cloth_scores}
    fabric_map = {k: v for k, v in fabric_scores}
    cat_hint: Optional[str] = None
    sub_hint: Optional[str] = None
    type_hint: Optional[str] = None

    cloth_hints = {
        "Saree": ["saree", "sari", "banarasi", "kanjeevaram", "kanchipuram", "patola"],
        "Kurta / Kurti Set": ["kurta", "kurti", "anarkali", "churidar", "salwar", "kameez"],
        "T-Shirt": ["tshirt", "t shirt", "tee", "polo"],
        "Shirt": ["shirt", "formal shirt", "oxford"],
        "Dress / Gown": ["dress", "gown", "maxi", "frock", "onepiece"],
        "Denim Jeans": ["jeans", "denim", "jeggings"],
        "Jacket / Blazer": ["jacket", "hoodie", "blazer", "coat", "shrug"],
        "Dupatta / Shawl": ["dupatta", "shawl", "stole", "scarf"],
        "Lehenga": ["lehenga", "chaniya", "ghagra"],
        "Sweater / Knitwear": ["sweater", "cardigan", "knit", "pullover"],
    }
    cloth_matched = False
    for label, kws in cloth_hints.items():
        if any(_has_word(fn, kw) for kw in kws) and label in cloth_map:
            cloth_map[label] = min(0.99, cloth_map[label] + 0.35)
            cloth_matched = True

    fabric_hints = {
        "Banarasi Silk": ["banarasi", "zari"],
        "Pure Silk": ["silk", "kanjeevaram", "tussar", "mulberry"],
        "Cotton": ["cotton", "khadi", "handloom", "cambric"],
        "Rayon": ["rayon", "viscose"],
        "Denim": ["denim", "jeans"],
        "Georgette / Chiffon": ["georgette", "chiffon", "crepe"],
        "Linen": ["linen"],
        "Wool Knit": ["wool", "fleece", "knit", "sweater"],
        "Velvet": ["velvet"],
    }
    fabric_matched = False
    for label, kws in fabric_hints.items():
        if any(_has_word(fn, kw) for kw in kws) and label in fabric_map:
            fabric_map[label] = min(0.99, fabric_map[label] + 0.35)
            fabric_matched = True

    # Non-apparel keyword matching (checked before falling back so appliances/etc. are never labeled Shirt)
    non_apparel_rules: List[Tuple[str, str, str, List[str]]] = [
        ("TVs & Appliances", "Water Purifiers", "Water Purifier", ["water purifier", "ro purifier", "uv purifier", "purifier", "aquaguard", "kent", "pureit", "livpure", "eureka forbes", "ao smith", "water filter", "ro"]),
        ("TVs & Appliances", "Geysers & Heaters", "Water Heater / Geyser", ["geyser", "water heater", "room heater", "heater"]),
        ("TVs & Appliances", "Air Conditioners & Coolers", "AC / Air Cooler", ["air conditioner", "split ac", "window ac", "air cooler", "cooler", "ac"]),
        ("TVs & Appliances", "Refrigerators", "Refrigerator", ["refrigerator", "fridge"]),
        ("TVs & Appliances", "Washing Machines", "Washing Machine", ["washing machine", "washer", "dryer"]),
        ("TVs & Appliances", "Televisions", "Smart TV", ["television", "smart tv", "led tv", "tv"]),
        ("TVs & Appliances", "Kitchen Appliances", "Kitchen Appliance", ["microwave", "oven", "otg", "mixer", "grinder", "juicer", "blender", "kettle", "toaster", "induction", "chimney"]),
        ("TVs & Appliances", "Home Appliances", "Home Appliance", ["vacuum", "iron", "steamer", "ceiling fan", "fan", "inverter", "stabilizer", "ups", "dispenser", "appliance"]),
        ("Mobiles & Tablets", "Smartphones", "Smartphone", ["smartphone", "iphone", "mobile", "phone", "redmi", "oneplus", "vivo", "oppo", "realme", "tablet", "ipad"]),
        ("Electronics & Audio", "Laptops", "Laptop", ["laptop", "macbook", "notebook pc"]),
        ("Electronics & Audio", "Audio & Wearables", "Audio / Wearable Device", ["headphone", "headphones", "earbud", "earbuds", "speaker", "smartwatch", "bluetooth", "camera", "router", "charger", "powerbank", "keyboard", "mouse", "monitor", "printer"]),
        ("Home & Kitchen", "Home & Kitchen", "Home & Kitchen Item", ["bottle", "flask", "thermos", "tiffin", "cooker", "pressure cooker", "kadai", "tawa", "utensil", "container", "plate", "bowl", "bedsheet", "pillow", "towel", "curtain", "mop"]),
        ("Furniture & Decor", "Furniture & Decor", "Furniture / Decor", ["sofa", "chair", "table", "desk", "bed", "wardrobe", "shelf", "lamp", "decor", "clock", "mirror", "carpet", "rug"]),
        ("Beauty & Personal Care", "Personal Care", "Personal Care Product", ["serum", "cream", "lotion", "shampoo", "conditioner", "soap", "facewash", "lipstick", "makeup", "perfume", "deodorant", "trimmer", "hairdryer", "razor", "skincare", "sunscreen"]),
        ("Sports & Mobility", "Sports & Fitness", "Sports & Fitness Gear", ["cycle", "bicycle", "cricket", "dumbbell", "yoga", "football", "badminton", "racket", "helmet", "treadmill"]),
        ("Toys & Baby Care", "Toys & Baby Care", "Toy / Baby Care Item", ["toy", "doll", "lego", "diaper", "stroller", "baby"]),
        ("Books, Stationery & Auto", "Books & Auto", "Book / Auto Accessory", ["book", "notebook", "diary", "pen", "tyre", "wiper", "dashcam"]),
        ("Food & Restaurants", "Food & Dining", "Food Dish", ["biryani", "dosa", "paneer", "pizza", "burger", "food", "thali", "idli", "momos", "noodles"]),
        ("Health & Wellness", "Health & Pharmacy", "Health / Medicine Product", ["medicine", "tablet", "syrup", "capsule", "pharma", "vitamin", "protein", "oximeter", "thermometer", "glucometer"]),
        ("Groceries & Essentials", "Daily Staples", "Grocery Item", ["rice", "atta", "dal", "grocery", "oil", "milk", "ghee", "sugar", "tea", "coffee", "flour", "masala", "spice"]),
    ]

    non_apparel_matched = False
    for r_cat, r_sub, r_type, kws in non_apparel_rules:
        if any(_has_word(fn, kw) for kw in kws):
            cat_hint = r_cat
            sub_hint = r_sub
            type_hint = r_type
            non_apparel_matched = True
            break

    # If a specific non-apparel keyword matched, do not treat generic words like "ro" or color as apparel.
    if non_apparel_matched:
        cloth_matched = False
    elif fabric_matched and not cloth_matched:
        # Fabric keywords alone (e.g. "cotton") imply apparel only if no non-apparel rule fired
        cat_hint = "Apparel & Fashion"
        cloth_matched = True

    cloth_out = sorted(cloth_map.items(), key=lambda x: x[1], reverse=True)
    fabric_out = sorted(fabric_map.items(), key=lambda x: x[1], reverse=True)
    return cloth_out, fabric_out, cat_hint, sub_hint, type_hint, cloth_matched


def _infer_pattern(signals: Dict[str, Any]) -> str:
    zari = float(signals.get("zariGold") or 0)
    band = float(signals.get("borderBand") or 0)
    spread = float(signals.get("hueSpread") or 0)
    edge = float(signals.get("edgeEnergy") or 0)
    if zari >= 0.24 and band >= 0.32:
        return "Zari Border"
    if spread >= 0.48 and edge >= 0.36:
        return "Printed / Floral"
    if edge >= 0.62 and spread < 0.34:
        return "Textured Weave"
    if spread >= 0.34 and band >= 0.35:
        return "Striped / Contrast Border"
    return "Solid"


def analyze_product_image(
    state: Dict[str, Any],
    image_data: str = "",
    image_bytes: Optional[bytes] = None,
    file_name: str = "",
    hint_text: str = "",
    category_hint: str = "",
) -> Dict[str, Any]:
    raw_bytes = image_bytes if image_bytes is not None else _decode_base64_image(image_data)
    extracted = _extract_image_signals(raw_bytes)
    dom_vec = extracted["domColorVec"]
    dom_hsv = extracted["domHsv"]
    feat_vec = extracted["featureVec"]
    signals = extracted["signals"]

    color_ranked = _score_color_centroids(state, dom_vec, dom_hsv)
    fabric_ranked = _score_prototype_map(state.get("fabric_centroids") or {}, feat_vec)
    cloth_ranked = _score_prototype_map(state.get("cloth_centroids") or {}, feat_vec)

    combined_hint = f"{file_name} {hint_text}".strip()
    cloth_ranked, fabric_ranked, cat_hint, sub_hint, type_hint, cloth_matched = _apply_filename_soft_prior(
        cloth_ranked, fabric_ranked, combined_hint
    )

    primary_color, color_score, color_hex = color_ranked[0] if color_ranked else ("Standard", 0.7, "#64748B")
    accent = extracted.get("secondaryAccent")
    display_color = f"{primary_color} & {accent}" if accent and accent.lower() not in primary_color.lower() else primary_color

    explicit_cat_hint = (category_hint or "").strip()
    is_apparel = cloth_matched or (not cat_hint and explicit_cat_hint == "Apparel & Fashion")

    if cat_hint and not is_apparel:
        # Matched a specific non-apparel product (e.g. Water Purifier -> TVs & Appliances)
        category = cat_hint
        sub_category = sub_hint or cat_hint
        best_cloth = type_hint or sub_category
        best_fabric = ""
        pattern = ""
        suggested_sizes = ["Standard"]
        default_option = "Standard"
        confidence = min(0.92, max(0.68, round(0.62 + color_score * 0.28, 2)))
        suggested_title = f"{primary_color} {best_cloth}".strip()[:110]
        suggested_description = (
            f"{primary_color} {best_cloth} listed under {category}. "
            "Please verify model, capacity/specs, and warranty details before publishing."
        )
        return {
            "ok": True,
            "engine": state.get("engine"),
            "isApparel": False,
            "needsProductDetails": False,
            "color": display_color,
            "primaryColor": primary_color,
            "colorHex": color_hex,
            "secondaryColor": accent or "",
            "fabric": "",
            "clothType": best_cloth,
            "subCategory": sub_category,
            "category": category,
            "pattern": "",
            "suggestedTitle": suggested_title,
            "suggestedDescription": suggested_description,
            "suggestedSizes": suggested_sizes,
            "defaultOption": default_option,
            "confidence": confidence,
            "message": f"Detected {display_color} {best_cloth} ({category}). Please verify specs & price.",
            "topColors": [{"color": c, "hex": hx, "confidence": round(sc, 2)} for c, sc, hx in color_ranked[:3]],
            "topClothTypes": [],
            "topFabrics": [],
            "signals": signals,
            "trainedSamples": int(state.get("trained_samples", 0)),
        }

    if not is_apparel:
        # Honest fallback: lightweight HSV vision can detect dominant color, NOT arbitrary objects like water purifiers vs shirts.
        confidence = min(0.49, max(0.28, round(0.24 + color_score * 0.24, 2)))
        return {
            "ok": True,
            "engine": state.get("engine"),
            "isApparel": False,
            "needsProductDetails": True,
            "color": display_color,
            "primaryColor": primary_color,
            "colorHex": color_hex,
            "secondaryColor": accent or "",
            "fabric": "",
            "clothType": "",
            "subCategory": "",
            "category": explicit_cat_hint if explicit_cat_hint and explicit_cat_hint != "Apparel & Fashion" else "",
            "pattern": "",
            "suggestedTitle": "",
            "suggestedDescription": "",
            "suggestedSizes": ["Standard"],
            "defaultOption": "Standard",
            "confidence": confidence,
            "message": (
                f"Detected dominant color: {display_color}. "
                "I couldn't confirm the exact product type from the photo alone, so I left the title & category blank instead of guessing apparel. "
                "Please type the product name (e.g. 'RO Water Purifier') and select the category."
            ),
            "topColors": [{"color": c, "hex": hx, "confidence": round(sc, 2)} for c, sc, hx in color_ranked[:3]],
            "topClothTypes": [],
            "topFabrics": [],
            "signals": signals,
            "trainedSamples": int(state.get("trained_samples", 0)),
        }

    best_cloth, cloth_score = cloth_ranked[0] if cloth_ranked else ("Kurta / Kurti Set", 0.7)
    best_fabric, fabric_score = fabric_ranked[0] if fabric_ranked else ("Cotton", 0.7)
    pattern = _infer_pattern(signals)
    sub_category = CLOTH_TO_SUBCATEGORY.get(best_cloth, best_cloth)
    category = cat_hint or "Apparel & Fashion"

    if best_cloth in ("Saree", "Dupatta / Shawl", "Lehenga"):
        suggested_sizes = ["Free Size"]
        default_option = "Free Size"
    elif category != "Apparel & Fashion":
        suggested_sizes = ["Standard"]
        default_option = "Standard"
    else:
        suggested_sizes = ["S", "M", "L", "XL"]
        default_option = "M"

    conf_raw = (color_score * 0.40 + cloth_score * 0.35 + fabric_score * 0.25)
    confidence = min(0.97, max(0.62, round(0.54 + conf_raw * 0.42, 2)))

    suggested_title = f"{display_color} {best_fabric} {best_cloth}".strip()[:110]
    suggested_description = (
        f"{display_color} {best_cloth} crafted in breathable {best_fabric} "
        f"with {pattern.lower()} finish. Auto-detected from product photo by DORA Python Vision."
    )

    return {
        "ok": True,
        "engine": state.get("engine"),
        "isApparel": True,
        "needsProductDetails": False,
        "color": display_color,
        "primaryColor": primary_color,
        "colorHex": color_hex,
        "secondaryColor": accent or "",
        "fabric": best_fabric,
        "clothType": best_cloth,
        "subCategory": sub_category,
        "category": category,
        "pattern": pattern,
        "suggestedTitle": suggested_title,
        "suggestedDescription": suggested_description,
        "suggestedSizes": suggested_sizes,
        "defaultOption": default_option,
        "confidence": confidence,
        "message": f"Detected {display_color} · {best_fabric} · {best_cloth}.",
        "topColors": [{"color": c, "hex": hx, "confidence": round(sc, 2)} for c, sc, hx in color_ranked[:3]],
        "topClothTypes": [{"clothType": cl, "subCategory": CLOTH_TO_SUBCATEGORY.get(cl, cl), "confidence": round(sc, 2)} for cl, sc in cloth_ranked[:3]],
        "topFabrics": [{"fabric": fb, "confidence": round(sc, 2)} for fb, sc in fabric_ranked[:3]],
        "signals": signals,
        "trainedSamples": int(state.get("trained_samples", 0)),
    }


def _update_running_centroid(
    centroids: Dict[str, Dict[str, Any]],
    label: str,
    new_vec: List[float],
    extra: Optional[Dict[str, Any]] = None,
) -> None:
    clean = (label or "").strip()[:60]
    if not clean or clean.lower() in ("standard", "other", "na", "n/a", "none", "multicolor"):
        return
    entry = centroids.get(clean)
    if entry and isinstance(entry.get("vec"), list) and len(entry["vec"]) == len(new_vec):
        n = int(entry.get("count") or 8)
        alpha = min(0.08, max(0.03, 1.0 / (n + 6)))
        entry["vec"] = [
            round((1.0 - alpha) * float(old) + alpha * float(new_v), 4)
            for old, new_v in zip(entry["vec"], new_vec)
        ]
        entry["count"] = n + 1
    else:
        centroids[clean] = {
            "count": 1,
            "vec": [round(float(v), 4) for v in new_vec],
            **(extra or {}),
        }


def train_vision_sample(
    state: Dict[str, Any],
    image_data: str = "",
    image_bytes: Optional[bytes] = None,
    color_label: str = "",
    fabric_label: str = "",
    cloth_type_label: str = "",
    sub_category: str = "",
    title_hint: str = "",
) -> Dict[str, Any]:
    raw_bytes = image_bytes if image_bytes is not None else _decode_base64_image(image_data)
    extracted = _extract_image_signals(raw_bytes)
    dom_vec = extracted["domColorVec"]
    feat_vec = extracted["featureVec"]

    # Map subCategory/title into canonical cloth type if cloth_type_label not explicitly passed
    resolved_cloth = (cloth_type_label or "").strip()
    if not resolved_cloth:
        text_probe = f"{sub_category} {title_hint}".lower()
        for cloth_name, sub_name in CLOTH_TO_SUBCATEGORY.items():
            if sub_name.lower() in text_probe or cloth_name.split("/")[0].strip().lower() in text_probe:
                resolved_cloth = cloth_name
                break
        if not resolved_cloth and sub_category:
            resolved_cloth = sub_category.strip()[:50]

    clean_color = re.split(r"\s*[&/+,]\s*", (color_label or "").strip())[0].strip()
    if clean_color:
        _update_running_centroid(
            state.setdefault("color_centroids", {}),
            clean_color,
            dom_vec,
            extra={"hex": COLOR_HEX_MAP.get(clean_color, "#64748B"), "achromatic": clean_color in ("Pure White", "Silver Grey", "Charcoal Grey", "Jet Black")},
        )
    if fabric_label:
        _update_running_centroid(state.setdefault("fabric_centroids", {}), fabric_label, feat_vec)
    if resolved_cloth:
        _update_running_centroid(state.setdefault("cloth_centroids", {}), resolved_cloth, feat_vec)

    state["trained_samples"] = int(state.get("trained_samples", 0)) + 1
    state["last_trained_at"] = _now_utc_iso()
    events = state.setdefault("recent_vision_events", [])
    events.append({
        "color": clean_color or "Auto",
        "fabric": fabric_label or "Auto",
        "clothType": resolved_cloth or "Auto",
        "at": state["last_trained_at"],
    })
    if len(events) > 40:
        del events[:-40]

    save_vision_state(state)
    return {
        "ok": True,
        "trainedSamples": int(state["trained_samples"]),
        "colorsCount": len(state.get("color_centroids") or {}),
        "fabricsCount": len(state.get("fabric_centroids") or {}),
        "clothTypesCount": len(state.get("cloth_centroids") or {}),
        "lastTrainedAt": state["last_trained_at"],
    }


def train_vision_batch(state: Dict[str, Any], samples: List[Dict[str, Any]]) -> Dict[str, Any]:
    trained_now = 0
    for item in samples or []:
        if not isinstance(item, dict):
            continue
        img_data = str(item.get("imageData") or item.get("dataUrl") or "")
        if not img_data:
            continue
        try:
            train_vision_sample(
                state,
                image_data=img_data,
                color_label=str(item.get("color") or ""),
                fabric_label=str(item.get("fabric") or ""),
                cloth_type_label=str(item.get("clothType") or ""),
                sub_category=str(item.get("subCategory") or ""),
                title_hint=str(item.get("title") or ""),
            )
            trained_now += 1
        except Exception:
            continue
    return {
        "ok": True,
        "trainedBatchCount": trained_now,
        "trainedSamples": int(state.get("trained_samples", 0)),
        "colorsCount": len(state.get("color_centroids") or {}),
        "fabricsCount": len(state.get("fabric_centroids") or {}),
        "clothTypesCount": len(state.get("cloth_centroids") or {}),
    }


def get_vision_status_summary(state: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "visionEngine": state.get("engine"),
        "visionTrainedSamples": int(state.get("trained_samples", 0)),
        "visionColorsCount": len(state.get("color_centroids") or {}),
        "visionFabricsCount": len(state.get("fabric_centroids") or {}),
        "visionClothTypesCount": len(state.get("cloth_centroids") or {}),
        "lastVisionTrainedAt": state.get("last_trained_at") or _now_utc_iso(),
        "recentVisionEvents": list(reversed(state.get("recent_vision_events") or []))[:8],
    }
