from pydantic import BaseModel, Field


class SplitOptions(BaseModel):
    tolerance: int = Field(default=42, ge=0, le=255)
    alpha_threshold: int = Field(default=28, ge=0, le=255)
    min_pixels: int = Field(default=180, ge=1)
    padding: int = Field(default=4, ge=0, le=128)
    transparent_only: bool = False


class BoundingBox(BaseModel):
    min_x: int
    min_y: int
    max_x: int
    max_y: int


class SplitSprite(BaseModel):
    index: int
    width: int
    height: int
    filename: str
    box: BoundingBox
    png_base64: str


class SplitResponse(BaseModel):
    sprite_count: int
    sprites: list[SplitSprite]


class SheetOptions(BaseModel):
    columns: int = Field(default=4, ge=1, le=32)
    gap: int = Field(default=4, ge=0, le=256)
    padding: int = Field(default=2, ge=0, le=256)


class SheetFrame(BaseModel):
    name: str
    source: str
    x: int
    y: int
    width: int
    height: int


class SheetResponse(BaseModel):
    sheet_width: int
    sheet_height: int
    image_base64: str
    frames: list[SheetFrame]
