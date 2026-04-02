import base64
import io
import re

import numpy as np
from PIL import Image


def sanitize_base_name(filename: str) -> str:
    stem = re.sub(r"\.[^.]+$", "", filename)
    stem = re.sub(r"[^a-zA-Z0-9_-]+", "-", stem).strip("-")
    return stem or "sprite"


def load_rgba_image(raw_bytes: bytes) -> np.ndarray:
    with Image.open(io.BytesIO(raw_bytes)) as image:
        rgba = image.convert("RGBA")
        return np.array(rgba)


def rgba_to_png_base64(image: np.ndarray) -> str:
    output = io.BytesIO()
    Image.fromarray(image, mode="RGBA").save(output, format="PNG")
    return base64.b64encode(output.getvalue()).decode("ascii")
