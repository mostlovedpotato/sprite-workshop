from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np

from app.schemas import SplitOptions


@dataclass
class Box:
    min_x: int
    min_y: int
    max_x: int
    max_y: int

    @property
    def width(self) -> int:
        return self.max_x - self.min_x + 1

    @property
    def height(self) -> int:
        return self.max_y - self.min_y + 1

    @property
    def area(self) -> int:
        return self.width * self.height


def estimate_background(rgb: np.ndarray) -> np.ndarray:
    height, width = rgb.shape[:2]
    samples = np.array(
        [
            rgb[0, 0],
            rgb[0, width - 1],
            rgb[height - 1, 0],
            rgb[height - 1, width - 1],
            rgb[0, width // 2],
            rgb[height - 1, width // 2],
            rgb[height // 2, 0],
            rgb[height // 2, width - 1],
        ],
        dtype=np.float32,
    )
    return samples.mean(axis=0)


def build_foreground_mask(image: np.ndarray, options: SplitOptions) -> np.ndarray:
    rgb = image[:, :, :3].astype(np.float32)
    alpha = image[:, :, 3]

    if options.transparent_only:
        background_candidate = alpha <= options.alpha_threshold
    else:
        background = estimate_background(rgb)
        distance = np.linalg.norm(rgb - background, axis=2)
        background_candidate = (alpha <= options.alpha_threshold) | (distance <= options.tolerance)

    # Mark background connected to the edges, then keep interior foreground.
    flood = background_candidate.astype(np.uint8) * 255
    h, w = flood.shape
    mask = np.zeros((h + 2, w + 2), dtype=np.uint8)
    flood_copy = flood.copy()
    cv2.floodFill(flood_copy, mask, (0, 0), 128)
    cv2.floodFill(flood_copy, mask, (w - 1, 0), 128)
    cv2.floodFill(flood_copy, mask, (0, h - 1), 128)
    cv2.floodFill(flood_copy, mask, (w - 1, h - 1), 128)

    connected_background = flood_copy == 128
    foreground = (~connected_background) & (alpha > options.alpha_threshold)
    foreground_u8 = foreground.astype(np.uint8) * 255

    kernel = np.ones((3, 3), np.uint8)
    foreground_u8 = cv2.morphologyEx(foreground_u8, cv2.MORPH_OPEN, kernel)
    foreground_u8 = cv2.morphologyEx(foreground_u8, cv2.MORPH_CLOSE, kernel)
    return foreground_u8


def projection_split(mask: np.ndarray, options: SplitOptions) -> list[Box]:
    height, width = mask.shape
    col_density = (mask > 0).sum(axis=0) / max(height, 1)
    row_density = (mask > 0).sum(axis=1) / max(width, 1)

    col_ranges = dense_ranges(col_density, min_ratio=0.03, min_gap=max(2, width // 100))
    row_ranges = dense_ranges(row_density, min_ratio=0.03, min_gap=max(2, height // 100))

    boxes: list[Box] = []
    for min_y, max_y in row_ranges:
        for min_x, max_x in col_ranges:
            region = mask[min_y : max_y + 1, min_x : max_x + 1]
            ys, xs = np.where(region > 0)
            if len(xs) < options.min_pixels:
                continue
            boxes.append(
                Box(
                    min_x=int(min_x + xs.min()),
                    min_y=int(min_y + ys.min()),
                    max_x=int(min_x + xs.max()),
                    max_y=int(min_y + ys.max()),
                )
            )
    return dedupe_boxes(boxes)


def dense_ranges(values: np.ndarray, min_ratio: float, min_gap: int) -> list[tuple[int, int]]:
    ranges: list[tuple[int, int]] = []
    start = -1
    gap = 0
    for index, value in enumerate(values):
        if value > min_ratio:
            if start == -1:
                start = index
            gap = 0
        elif start != -1:
            gap += 1
            if gap >= min_gap:
                ranges.append((start, index - gap))
                start = -1
                gap = 0
    if start != -1:
        ranges.append((start, len(values) - 1))
    return [(a, b) for a, b in ranges if b - a >= 2]


def connected_component_boxes(mask: np.ndarray, options: SplitOptions) -> list[Box]:
    component_count, labels, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
    boxes: list[Box] = []
    for label in range(1, component_count):
        x, y, w, h, area = stats[label]
        if area < options.min_pixels or w < 4 or h < 4:
            continue
        boxes.append(Box(min_x=int(x), min_y=int(y), max_x=int(x + w - 1), max_y=int(y + h - 1)))
    return dedupe_boxes(boxes)


def dedupe_boxes(boxes: list[Box]) -> list[Box]:
    unique: list[Box] = []
    for box in sorted(boxes, key=lambda item: (item.min_y, item.min_x)):
        if any(intersection_over_union(box, existing) > 0.92 for existing in unique):
            continue
        unique.append(box)
    return unique


def intersection_over_union(a: Box, b: Box) -> float:
    overlap_min_x = max(a.min_x, b.min_x)
    overlap_min_y = max(a.min_y, b.min_y)
    overlap_max_x = min(a.max_x, b.max_x)
    overlap_max_y = min(a.max_y, b.max_y)
    overlap_w = max(0, overlap_max_x - overlap_min_x + 1)
    overlap_h = max(0, overlap_max_y - overlap_min_y + 1)
    overlap = overlap_w * overlap_h
    union = a.area + b.area - overlap
    return 0.0 if union <= 0 else overlap / union


def apply_padding(boxes: list[Box], width: int, height: int, padding: int) -> list[Box]:
    padded: list[Box] = []
    for box in boxes:
        padded.append(
            Box(
                min_x=max(0, box.min_x - padding),
                min_y=max(0, box.min_y - padding),
                max_x=min(width - 1, box.max_x + padding),
                max_y=min(height - 1, box.max_y + padding),
            )
        )
    return padded


def split_sprites(image: np.ndarray, options: SplitOptions) -> list[tuple[Box, np.ndarray]]:
    height, width = image.shape[:2]
    mask = build_foreground_mask(image, options)
    boxes = projection_split(mask, options)
    if len(boxes) <= 1:
        boxes = connected_component_boxes(mask, options)
    boxes = apply_padding(boxes, width, height, options.padding)
    return [(box, image[box.min_y : box.max_y + 1, box.min_x : box.max_x + 1].copy()) for box in boxes]
