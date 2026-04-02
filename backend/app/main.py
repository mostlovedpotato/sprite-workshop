from __future__ import annotations

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.schemas import BoundingBox, SheetFrame, SheetOptions, SheetResponse, SplitOptions, SplitResponse, SplitSprite
from app.services.sheet_builder import build_sprite_sheet
from app.services.splitter import split_sprites
from app.utils.images import load_rgba_image, rgba_to_png_base64, sanitize_base_name

app = FastAPI(title=settings.app_name, version=settings.app_version)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/split", response_model=SplitResponse)
async def split_endpoint(
    image: UploadFile = File(...),
    tolerance: int = Form(settings.default_tolerance),
    alpha_threshold: int = Form(settings.default_alpha_threshold),
    min_pixels: int = Form(settings.default_min_pixels),
    padding: int = Form(settings.default_padding),
    transparent_only: bool = Form(False),
) -> SplitResponse:
    raw = await image.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Image file is empty.")

    try:
        rgba = load_rgba_image(raw)
        options = SplitOptions(
            tolerance=tolerance,
            alpha_threshold=alpha_threshold,
            min_pixels=min_pixels,
            padding=padding,
            transparent_only=transparent_only,
        )
        sprite_pairs = split_sprites(rgba, options)
    except Exception as error:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=f"Unable to process image: {error}") from error

    base_name = sanitize_base_name(image.filename or "sprite")
    sprites: list[SplitSprite] = []
    for index, (box, crop) in enumerate(sprite_pairs, start=1):
        sprites.append(
            SplitSprite(
                index=index,
                width=box.width,
                height=box.height,
                filename=f"{base_name}-{index:02d}.png",
                box=BoundingBox(min_x=box.min_x, min_y=box.min_y, max_x=box.max_x, max_y=box.max_y),
                png_base64=rgba_to_png_base64(crop),
            )
        )

    return SplitResponse(sprite_count=len(sprites), sprites=sprites)


@app.post("/api/sprite-sheet", response_model=SheetResponse)
async def build_sheet_endpoint(
    images: list[UploadFile] = File(...),
    columns: int = Form(4),
    gap: int = Form(4),
    padding: int = Form(2),
) -> SheetResponse:
    loaded: list[tuple[str, object]] = []
    for upload in images:
        raw = await upload.read()
        if not raw:
            continue
        loaded.append((upload.filename or "frame.png", load_rgba_image(raw)))

    if not loaded:
        raise HTTPException(status_code=400, detail="At least one image is required.")

    try:
        options = SheetOptions(columns=columns, gap=gap, padding=padding)
        sheet, frames = build_sprite_sheet(loaded, options)
    except Exception as error:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=f"Unable to build sprite sheet: {error}") from error

    return SheetResponse(
        sheet_width=sheet.shape[1],
        sheet_height=sheet.shape[0],
        image_base64=rgba_to_png_base64(sheet),
        frames=[
            SheetFrame(
                name=frame.name,
                source=frame.source,
                x=frame.x,
                y=frame.y,
                width=frame.width,
                height=frame.height,
            )
            for frame in frames
        ],
    )
