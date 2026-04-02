from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from app.schemas import SheetOptions
from app.utils.images import sanitize_base_name


@dataclass
class SheetFrameData:
    name: str
    source: str
    x: int
    y: int
    width: int
    height: int


def build_sprite_sheet(images: list[tuple[str, np.ndarray]], options: SheetOptions) -> tuple[np.ndarray, list[SheetFrameData]]:
    if not images:
        raise ValueError("At least one image is required.")

    max_width = max(image.shape[1] for _, image in images)
    max_height = max(image.shape[0] for _, image in images)
    cell_width = max_width + options.padding * 2
    cell_height = max_height + options.padding * 2
    columns = min(options.columns, len(images))
    rows = (len(images) + columns - 1) // columns
    sheet_width = columns * cell_width + max(0, columns - 1) * options.gap
    sheet_height = rows * cell_height + max(0, rows - 1) * options.gap

    sheet = np.zeros((sheet_height, sheet_width, 4), dtype=np.uint8)
    frames: list[SheetFrameData] = []

    for index, (filename, image) in enumerate(images):
        row = index // columns
        col = index % columns
        cell_x = col * (cell_width + options.gap)
        cell_y = row * (cell_height + options.gap)
        draw_x = cell_x + options.padding + max(0, (max_width - image.shape[1]) // 2)
        draw_y = cell_y + options.padding + max(0, (max_height - image.shape[0]) // 2)
        h, w = image.shape[:2]
        sheet[draw_y : draw_y + h, draw_x : draw_x + w] = image
        frames.append(
            SheetFrameData(
                name=sanitize_base_name(filename),
                source=filename,
                x=draw_x,
                y=draw_y,
                width=w,
                height=h,
            )
        )

    return sheet, frames
