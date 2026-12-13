from pathlib import Path
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    database_url: str = Field(default=...)
    secret_key: str = Field(default=...)
    platform_admin_key: str = Field(default=...)
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 720  # 12-hour shop shift

    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()

