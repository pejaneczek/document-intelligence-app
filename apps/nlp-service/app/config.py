from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

SERVICE_ROOT = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=(".env", "../../.env"), extra="ignore")

    database_url: str = "postgresql://postgres:postgres@localhost:5432/docintel"
    aws_region: str = "eu-central-1"
    s3_bucket: str = "docintel-uploads"
    s3_endpoint_url: str | None = None
    internal_api_token: str | None = None

    spacy_model: str = "en_core_web_sm"
    # If this directory exists, the trained textcat model is used instead of keyword scoring
    textcat_model_path: Path = SERVICE_ROOT / "training" / "model" / "model-best"
    max_upload_mb: int = 15
    # Below this many characters per page the PDF is treated as scanned
    min_chars_per_page: int = 50
    # spaCy is run on at most this many characters (full text is still stored)
    max_nlp_chars: int = 300_000

    @property
    def sqlalchemy_url(self) -> str:
        url = self.database_url
        if url.startswith("postgresql://"):
            url = "postgresql+psycopg://" + url[len("postgresql://"):]
        return url


@lru_cache
def get_settings() -> Settings:
    return Settings()
