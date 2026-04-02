import os

from pydantic import BaseModel


class Settings(BaseModel):
    app_name: str = "Sprite Workshop API"
    app_version: str = "0.1.0"
    max_upload_bytes: int = 20 * 1024 * 1024
    default_tolerance: int = 42
    default_alpha_threshold: int = 28
    default_min_pixels: int = 180
    default_padding: int = 4
    cors_origins: list[str] = [
        "https://sprite-workshop.com",
        "https://www.sprite-workshop.com",
        "https://olo-lyart.vercel.app",
    ]

def load_settings() -> Settings:
    raw_origins = os.getenv("CORS_ORIGINS", "")
    if raw_origins.strip():
        origins = [item.strip() for item in raw_origins.split(",") if item.strip()]
        return Settings(cors_origins=origins)
    return Settings()


settings = load_settings()
