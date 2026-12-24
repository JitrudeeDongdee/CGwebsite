"""Makes public/textures/ from Poly Haven photographs (CC0).

    pip install pillow numpy
    python scripts/make-textures.py <folder with the downloads>

The folder holds, for each id below, `<id>.jpg` and `<id>_nor.jpg` from
https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/<id>/<id>_{diff,nor_gl}_1k.jpg
and `sky.jpg`, which is
https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped%20JPG/kloofendal_48d_partly_cloudy_puresky.jpg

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
    "paint": ("beige_wall_001", 0.0, 1.0),
    "roofFlat": ("brushed_concrete", 0.2, 0.4),
    "floorWood": ("laminate_floor_02", 0.8, 1.0),
    "plaster": ("plastered_wall", 0.3, 1.0),
    "concrete": ("concrete_wall_008", 0.4, 1.0),
    "brick": ("red_brick", 0.6, 1.3),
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

        relief = Image.open(src / f"{name}_nor.jpg").convert("RGB")
        relief = relief.resize((512, 512), Image.LANCZOS)
        relief.save(OUT / f"{pattern}-normal.webp", quality=78, method=6)

    sky(Image.open(src / "sky.jpg").convert("RGB"))


# Where the scene's sun stands, as a fraction of the way round the picture:
# atan2(z, x) / 2pi + 0.5 of SUN_DIRECTION in src/scene3d/Scenery.tsx.
SUN_AT = 0.6224


def sky(image: Image.Image) -> None:
    """Turns the sky so its sun is where the light comes from."""
    image = image.resize((4096, 2048), Image.LANCZOS)
    a = np.asarray(image)
    light = np.asarray(image.convert("L").filter(ImageFilter.GaussianBlur(12)), float)
    sun = np.unravel_index(light[:1024].argmax(), (1024, 4096))[1]
    a = np.roll(a, round(SUN_AT * 4096) - sun, axis=1)
    # Exposed for its clouds, it is a dull day; lifted, a bright one.
    a = (a / 255.0) ** 0.62 * 255
    # The original mirrors the sky below the horizon, which lit the house blue
    # from underneath. Lawn and paving throw a warm light back instead.
    row = (np.arange(2048) - 1024) / 1024
    ground = np.array([128, 124, 104]) * (1 - 0.35 * np.clip(row, 0, 1))[:, None]
    mix = np.clip((row - 0.01) / 0.06, 0, 1)[:, None, None]
    a = (a * (1 - mix) + ground[:, None, :] * mix).astype("uint8")
    Image.fromarray(a).save(OUT / "sky.webp", quality=72, method=6)


Image.MAX_IMAGE_PIXELS = None
main(Path(sys.argv[1]))
