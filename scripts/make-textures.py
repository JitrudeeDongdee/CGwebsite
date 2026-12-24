"""Makes public/textures/ from Poly Haven photographs (CC0).

    pip install pillow numpy
    python scripts/make-textures.py <folder with the downloads>

The folder holds, for each id below, `<id>.jpg` and `<id>_disp.jpg` from
https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/<id>/<id>_{diff,disp}_1k.jpg

Each photo is divided by its own average colour, so it lightens or darkens the
colour a customer picks instead of replacing it, and large soft blotches are
flattened, since those are what give a repeat away.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

# pattern: (Poly Haven id, how much of its own colour to keep, contrast)
SOURCES = {
    "plaster": ("plastered_wall", 0.3, 1.0),
    "concrete": ("concrete_wall_008", 0.4, 1.0),
    "brick": ("red_brick", 0.9, 1.25),
    "woodLap": ("wooden_planks", 0.6, 1.0),
    "stone": ("stone_wall", 0.4, 0.9),
    "roofTile": ("clay_roof_tiles_03", 0.3, 0.8),
    "roofShingle": ("grey_roof_tiles_02", 0.3, 0.9),
    "grass": ("leafy_grass", 0.1, 0.8),
    "gravel": ("gravel_floor", 0.5, 0.8),
    "cobble": ("herringbone_pavement", 0.5, 0.9),
    "paving": ("concrete_pavement", 0.4, 1.0),
}
MEAN = 0.92
OUT = Path(__file__).resolve().parent.parent / "public" / "textures"


def flatten(a: np.ndarray, radius: int) -> np.ndarray:
    """Takes out what varies slower than `radius`, wrapping at the edges."""
    n = a.shape[0]
    tiled = np.tile(a, (3, 3))
    img = Image.fromarray((np.clip(tiled, 0, 1) * 255).astype("uint8"))
    low = np.asarray(img.filter(ImageFilter.GaussianBlur(radius)), float) / 255
    low = low[n : 2 * n, n : 2 * n]
    return a / np.maximum(low, 0.02) * low.mean()


def main(src: Path) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for pattern, (name, chroma, contrast) in SOURCES.items():
        a = np.asarray(Image.open(src / f"{name}.jpg").convert("RGB"), float) / 255
        grey = a.mean(axis=2)
        even = flatten(grey, 160)
        a = a * (even / np.maximum(grey, 0.02))[..., None]
        a = a / a.mean(axis=(0, 1))
        light = a.mean(axis=2, keepdims=True)
        a = light + (a - light) * chroma
        a = (1 + (a - 1) * contrast) * MEAN
        rgb = Image.fromarray((np.clip(a, 0, 1) * 255).astype("uint8"))
        rgb.save(OUT / f"{pattern}.webp", quality=68, method=6)

        d = np.asarray(Image.open(src / f"{name}_disp.jpg").convert("L"), float)
        lo, hi = np.percentile(d, (0.5, 99.5))
        d = np.clip((d - lo) / max(hi - lo, 1), 0, 1)
        bump = Image.fromarray((d * 255).astype("uint8")).resize((512, 512), Image.LANCZOS)
        bump.save(OUT / f"{pattern}-bump.webp", quality=70, method=6)


main(Path(sys.argv[1]))
